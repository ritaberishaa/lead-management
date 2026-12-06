import { TestBed } from '@angular/core/testing';
import { Observable, firstValueFrom } from 'rxjs';
import { MAX_INT32 } from '../../business/lead-validation';
import { DEFAULT_LEAD_QUERY, LeadInput, LeadQuery } from '../../models/lead.model';
import { ApiError } from '../api-error';
import { CLOCK } from '../clock';
import { MOCK_LEADS } from './mock-data';
import { MOCK_INITIAL_LEADS, MockLeadManagementApi } from './mock-lead-management-api';

/**
 * The mock data source must behave like the real API, so these expectations are the same ones
 * the backend integration tests use for the assignment dataset on 4 December 2026.
 */
describe('MockLeadManagementApi', () => {
  let api: MockLeadManagementApi;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MockLeadManagementApi, { provide: CLOCK, useValue: () => new Date('2026-12-04T12:00:00Z') },
        { provide: MOCK_INITIAL_LEADS, useValue: MOCK_LEADS }],
    });
    api = TestBed.inject(MockLeadManagementApi);
  });

  const ids = async (query: Partial<LeadQuery>) =>
    (await firstValueFrom(api.getLeads({ ...DEFAULT_LEAD_QUERY, ...query }))).items.map((lead) => lead.id);

  const newLead: LeadInput = {
    fullName: '  Arta M. ',
    email: 'ARTA@email.com',
    phone: '048 777 888',
    source: 'referral',
    status: 'new',
    advisorId: null,
    nextFollowUpAt: null,
    value: 6000,
  };

  it('computes priority, overdue and duplicate flags per lead', async () => {
    const { items } = await firstValueFrom(api.getLeads({ ...DEFAULT_LEAD_QUERY, sortBy: 'createdAt', sortDirection: 'asc' }));
    const byId = new Map(items.map((lead) => [lead.id, lead]));

    expect([1, 2, 3, 4, 5].map((id) => byId.get(id)!.priority)).toEqual(['medium', 'high', 'medium', 'low', 'medium']);
    expect(items.filter((lead) => lead.isOverdue).map((lead) => lead.id).sort()).toEqual([1, 2, 5]);
    expect(items.filter((lead) => lead.isPossibleDuplicate).map((lead) => lead.id).sort()).toEqual([1, 2]);
    expect(byId.get(5)!.advisorName).toBeNull();
    expect(byId.get(1)!.advisorName).toBe('Arben Krasniqi');
  });

  it('sorts by created date, newest first, by default', async () => {
    expect(await ids({})).toEqual([5, 2, 1, 4, 3]);
  });

  it.each([
    [{ sortBy: 'value', sortDirection: 'desc' }, [3, 2, 1, 5, 4]],
    [{ sortBy: 'value', sortDirection: 'asc' }, [4, 5, 1, 2, 3]],
    [{ sortBy: 'nextFollowUpAt', sortDirection: 'asc' }, [5, 1, 2, 3, 4]],
    [{ sortBy: 'nextFollowUpAt', sortDirection: 'desc' }, [2, 1, 5, 4, 3]],
  ] as const)('sorts by %o (leads without a follow-up last)', async (sort, expected) => {
    expect(await ids(sort)).toEqual(expected);
  });

  it.each([
    [{ status: 'in_progress' }, [5, 2]],
    [{ source: 'website' }, [5, 1]],
    [{ advisorId: 1 }, [2, 1]],
    [{ unassigned: true }, [5]],
    [{ overdue: true }, [5, 2, 1]],
    [{ duplicates: true }, [2, 1]],
    [{ search: 'LUAN' }, [2, 1]],
    [{ search: 'elira@' }, [3]],
    [{ search: '044 123' }, [2, 1]],
    [{ search: 'nobody' }, []],
  ] as const)('filters by %o', async (filter, expected) => {
    expect(await ids(filter)).toEqual(expected);
  });

  it('pages results and reports the totals', async () => {
    const page = await firstValueFrom(api.getLeads({ ...DEFAULT_LEAD_QUERY, page: 2, pageSize: 2 } as LeadQuery));

    expect(page.items.map((lead) => lead.id)).toEqual([1, 4]);
    expect(page).toMatchObject({ page: 2, pageSize: 2, totalCount: 5, totalPages: 3 });
  });

  it('matches the expected dashboard statistics', async () => {
    expect(await firstValueFrom(api.getDashboardStats())).toEqual({
      totalLeads: 5,
      newLeads: 1,
      inProgressLeads: 2,
      wonLeads: 1,
      lostLeads: 1,
      overdueFollowUps: 3,
      conversionRate: 50,
      possibleDuplicates: 2,
      unassignedLeads: 1,
    });
  });

  it('creates a lead with server-set id and creation date, and flags duplicates immediately', async () => {
    const created = await firstValueFrom(api.createLead(newLead));

    expect(created.id).toBe(6);
    expect(created.fullName).toBe('Arta M.');
    expect(created.createdAt).toBe('2026-12-04T12:00:00.000Z');
    expect(created.priority).toBe('high');
    expect(created.isPossibleDuplicate).toBe(true); // same email and phone as lead 5

    const stats = await firstValueFrom(api.getDashboardStats());
    expect(stats.totalLeads).toBe(6);
    expect(stats.possibleDuplicates).toBe(4);
  });

  it('updates a lead and keeps its id and creation date', async () => {
    const original = await firstValueFrom(api.getLead(4));
    const updated = await firstValueFrom(api.updateLead(4, { ...newLead, status: 'won', value: 1200 }, original.version));

    expect(updated.id).toBe(4);
    expect(updated.createdAt).toBe(original.createdAt);
    expect(updated.status).toBe('won');
    expect(updated.priority).toBe('medium');
  });

  it('closing a lead clears its overdue flag', async () => {
    const lead = await firstValueFrom(api.getLead(2));
    expect(lead.isOverdue).toBe(true);

    const closed = await firstValueFrom(api.updateLead(2, { ...lead, status: 'lost' }, lead.version));
    expect(closed.isOverdue).toBe(false);
  });

  it('returns 404 for an unknown lead', async () => {
    const error = await firstValueFrom(api.getLead(99)).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).isNotFound).toBe(true);
  });

  it('rejects an advisor that does not exist, like the API (400 on advisorId)', async () => {
    const error = (await firstValueFrom(api.createLead({ ...newLead, advisorId: 42 })).catch((caught: unknown) => caught)) as ApiError;

    expect(error.isValidationError).toBe(true);
    expect(error.fieldErrors['advisorId']).toEqual(['Advisor 42 does not exist.']);
  });

  // ---- Parity with the backend: same requests, same status codes and messages -----------------

  const failure = async (request: Observable<unknown>) => (await firstValueFrom(request).catch((caught: unknown) => caught)) as ApiError;

  it.each([3, 4])('rejects resetting closed lead %i to new without changing any data', async (id) => {
    const before = await firstValueFrom(api.getLead(id));
    const statsBefore = await firstValueFrom(api.getDashboardStats());
    const error = await failure(api.updateLead(id, { ...before, status: 'new', fullName: 'Must not be saved', value: 1234 }, before.version));

    expect(error.status).toBe(400);
    expect(error.fieldErrors).toEqual({ status: ['A closed lead cannot be moved back to New. Choose In progress to reopen it.'] });
    expect(await firstValueFrom(api.getLead(id))).toEqual(before);
    expect(await firstValueFrom(api.getDashboardStats())).toEqual(statsBefore);
  });

  it.each([3, 4])('allows editing closed lead %i and reopening it as in progress', async (id) => {
    const before = await firstValueFrom(api.getLead(id));
    const edited = await firstValueFrom(api.updateLead(id, { ...before, fullName: before.fullName + ' edited' }, before.version));
    const reopened = await firstValueFrom(api.updateLead(id, { ...edited, status: 'in_progress' }, edited.version));

    expect(edited.status).toBe(before.status);
    expect(reopened.status).toBe('in_progress');
    expect(reopened.version).toBe(before.version + 2);
  });

  it('rejects an invalid body with one message per field, like the API (LeadWriteTests)', async () => {
    const invalid = { fullName: 'Al', email: 'not-an-email', phone: '12-34', advisorId: 99, value: -5 } as unknown as LeadInput;

    const error = await failure(api.createLead(invalid));

    expect(error.status).toBe(400);
    expect(Object.keys(error.fieldErrors).sort()).toEqual(['advisorId', 'email', 'fullName', 'phone', 'source', 'status', 'value']);
    expect(error.fieldErrors['fullName']).toEqual(['Full name must be at least 3 characters.']);
    expect(error.fieldErrors['phone']).toEqual(['Phone must contain at least 6 digits.']);
    expect(error.fieldErrors['advisorId']).toEqual(['Advisor 99 does not exist.']);
    expect(error.fieldErrors['value']).toEqual(['Value must be 0 or greater.']);
  });

  it.each([
    [{ value: 10.555 }, 'value', 'Value can have at most 2 decimal places.'],
    [{ value: 1_000_000_000 }, 'value', 'Value must be at most 999,999,999.99.'],
    [{ email: 'a@b' }, 'email', 'Email must be a valid email address.'],
    [{ fullName: '   ' }, 'fullName', 'Full name is required.'],
    [{ nextFollowUpAt: '2026-12-05T10:00:00' }, 'nextFollowUpAt', "The value of 'nextFollowUpAt' is invalid or has the wrong format."],
    [{ nextFollowUpAt: '2026-02-30T10:00:00Z' }, 'nextFollowUpAt', "The value of 'nextFollowUpAt' is invalid or has the wrong format."],
  ])('rejects %o on %s', async (change, field, message) => {
    const error = await failure(api.createLead({ ...newLead, ...change }));

    expect(error.fieldErrors).toEqual({ [field]: [message] });
  });

  it('increments the version on every update and rejects a stale version with 409, changing nothing', async () => {
    const lead = await firstValueFrom(api.getLead(4));
    expect(lead.version).toBe(1);

    const saved = await firstValueFrom(api.updateLead(4, { ...lead, fullName: 'Saved first' }, 1));
    expect(saved.version).toBe(2);

    const conflict = await failure(api.updateLead(4, { ...lead, fullName: 'Saved second' }, 1));
    expect(conflict.isConflict).toBe(true);
    expect(conflict.title).toBe('The lead was changed by someone else.');
    expect(conflict.detail).toContain('current version 2');
    expect((await firstValueFrom(api.getLead(4))).fullName).toBe('Saved first');
  });

  it('checks the body before the id and the id before the version (400, then 404, then 409)', async () => {
    expect((await failure(api.updateLead(99, { ...newLead, fullName: '' }, 1))).status).toBe(400);
    expect((await failure(api.updateLead(99, newLead, 1))).status).toBe(404);
    expect((await failure(api.updateLead(4, newLead, 7))).status).toBe(409);
    expect((await failure(api.updateLead(4, newLead, null as unknown as number))).fieldErrors).toEqual({
      version: ['Version is required when updating a lead.'],
    });
  });

  it.each([
    [{ pageSize: 500 }, 'pageSize'],
    [{ page: 0 }, 'page'],
    [{ search: 'a'.repeat(101) }, 'search'],
    [{ advisorId: 1, unassigned: true }, 'advisorId'],
    [{ advisorId: 0 }, 'advisorId'],
    [{ sortBy: 'fullName' as never }, 'sortBy'],
  ])('rejects the query %o with 400 on %s, like the API', async (query, field) => {
    const error = await failure(api.getLeads({ ...DEFAULT_LEAD_QUERY, ...query }));

    expect(error.status).toBe(400);
    expect(Object.keys(error.fieldErrors)).toEqual([field]);
  });

  it('returns an empty page with totals for a page far past the end', async () => {
    const result = await firstValueFrom(api.getLeads({ ...DEFAULT_LEAD_QUERY, page: MAX_INT32, pageSize: 100 }));

    expect(result).toEqual({ items: [], page: MAX_INT32, pageSize: 100, totalCount: 5, totalPages: 1 });
  });

  it('searches case-insensitively with Unicode rules, like the API (UnicodeSearchTests)', async () => {
    await firstValueFrom(api.createLead({ ...newLead, fullName: 'ËLIRA ÇEKU', email: 'e.ceku@email.com', phone: '+383 44 700 001' }));

    expect(await ids({ search: 'çeku' })).toEqual([6]);
    expect(await ids({ search: 'ëlira' })).toEqual([6]);
    expect(await ids({ search: 'e\u0308lira' })).toEqual([6]); // decomposed "ë"
    expect(await ids({ search: 'elira' })).toEqual([3]); // accents are not ignored: only "Elira Berisha"
  });

  it('stores the follow-up in UTC, like the API', async () => {
    const created = await firstValueFrom(api.createLead({ ...newLead, nextFollowUpAt: '2026-12-10T10:00:00+01:00' }));

    expect(created.nextFollowUpAt).toBe('2026-12-10T09:00:00.000Z');
  });

  it('reports advisor performance without the unassigned lead', async () => {
    const rows = await firstValueFrom(api.getAdvisorPerformance());

    expect(rows.map((row) => [row.advisorName, row.totalLeads, row.wonLeads, row.lostLeads, row.conversionRate, row.wonValue])).toEqual([
      ['Arben Krasniqi', 2, 0, 0, 0, 0],
      ['Blerta Gashi', 1, 1, 0, 100, 7200],
      ['Dardan Berisha', 1, 0, 1, 0, 0],
    ]);
  });
});

describe('MockLeadManagementApi with default demo data', () => {
  let api: MockLeadManagementApi;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MockLeadManagementApi, { provide: CLOCK, useValue: () => new Date('2026-12-04T12:00:00Z') }],
    });
    api = TestBed.inject(MockLeadManagementApi);
  });

  it('starts with 25 leads, two default pages and the original five on the second page', async () => {
    const first = await firstValueFrom(api.getLeads(DEFAULT_LEAD_QUERY));
    const second = await firstValueFrom(api.getLeads({ ...DEFAULT_LEAD_QUERY, page: 2 }));
    expect(first.items).toHaveLength(20);
    expect(first.totalCount).toBe(25);
    expect(first.totalPages).toBe(2);
    expect(second.items.map((lead) => lead.id)).toEqual([5, 2, 1, 4, 3]);
    expect((await firstValueFrom(api.getLead(6))).priority).toBe('high');
    expect((await firstValueFrom(api.getLead(16))).isOverdue).toBe(false);
  });

  it('matches the expanded API dashboard and advisor aggregates', async () => {
    expect(await firstValueFrom(api.getDashboardStats())).toEqual({
      totalLeads: 25, newLeads: 6, inProgressLeads: 7, wonLeads: 6, lostLeads: 6,
      overdueFollowUps: 5, conversionRate: 50, possibleDuplicates: 2, unassignedLeads: 5,
    });
    expect(await firstValueFrom(api.getAdvisorPerformance())).toEqual([
      { advisorId: 1, advisorName: 'Arben Krasniqi', totalLeads: 9, wonLeads: 2, lostLeads: 2, conversionRate: 50, wonValue: 12000 },
      { advisorId: 2, advisorName: 'Blerta Gashi', totalLeads: 4, wonLeads: 2, lostLeads: 0, conversionRate: 100, wonValue: 12200 },
      { advisorId: 3, advisorName: 'Dardan Berisha', totalLeads: 7, wonLeads: 1, lostLeads: 3, conversionRate: 25, wonValue: 1000 },
    ]);
  });
});

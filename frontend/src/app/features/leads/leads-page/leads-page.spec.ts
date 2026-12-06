import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, Subject } from 'rxjs';
import { ApiError } from '../../../core/data/api-error';
import { CLOCK } from '../../../core/data/clock';
import { LeadChanges } from '../../../core/data/lead-changes';
import { LeadManagementApi } from '../../../core/data/lead-management-api';
import { Advisor } from '../../../core/models/advisor.model';
import { LeadQuery, LeadView, PagedResult } from '../../../core/models/lead.model';
import { LeadsPage } from './leads-page';

/** A fake API where the test decides when (and in which order) each response arrives. */
class ControllableApi implements Pick<LeadManagementApi, 'getLeads' | 'getAdvisors'> {
  readonly requests: { query: LeadQuery; response: Subject<PagedResult<LeadView>> }[] = [];
  advisors = new Subject<Advisor[]>();
  advisorRequests = 0;

  getLeads(query: LeadQuery): Observable<PagedResult<LeadView>> {
    const response = new Subject<PagedResult<LeadView>>();
    this.requests.push({ query, response });
    return response;
  }

  getAdvisors(): Observable<Advisor[]> {
    this.advisorRequests++;
    return this.advisors;
  }

  respond(index: number, items: LeadView[]): void {
    const response = this.requests[index].response;
    response.next({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: items.length > 0 ? 1 : 0 });
    response.complete();
  }
}

function lead(id: number, fullName: string): LeadView {
  return {
    id,
    fullName,
    email: `lead${id}@email.com`,
    phone: '+383 44 000 000',
    source: 'website',
    status: 'new',
    advisorId: null,
    advisorName: null,
    createdAt: '2026-05-01T10:30:00Z',
    nextFollowUpAt: null,
    value: 1000,
    version: 1,
    priority: 'medium',
    isOverdue: false,
    isPossibleDuplicate: false,
  };
}

describe('LeadsPage', () => {
  let api: ControllableApi;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    api = new ControllableApi();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'leads', component: LeadsPage }]),
        { provide: LeadManagementApi, useValue: api },
        { provide: CLOCK, useValue: () => new Date('2026-12-04T12:00:00Z') },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  const render = async () => {
    harness.detectChanges();
    await harness.fixture.whenStable();
  };
  const rowNames = () =>
    [...harness.routeNativeElement!.querySelectorAll('tbody tr td:first-child a')].map((link) => link.textContent!.trim());
  const pageText = () => harness.routeNativeElement!.textContent!.replace(/\s+/g, ' ');
  const advisorFilter = () => harness.routeNativeElement!.querySelector('[role="combobox"][aria-label="Filter by advisor"]')!;

  it('loads the leads described by the URL', async () => {
    await harness.navigateByUrl('/leads?status=won&sortBy=value&sortDirection=asc&pageSize=50', LeadsPage);

    expect(api.requests).toHaveLength(1);
    expect(api.requests[0].query).toMatchObject({ status: 'won', sortBy: 'value', sortDirection: 'asc', pageSize: 50, page: 1 });
  });

  it('never lets an older, slower response overwrite newer results', async () => {
    await harness.navigateByUrl('/leads', LeadsPage);
    await harness.navigateByUrl('/leads?status=won');
    expect(api.requests).toHaveLength(2);

    // The newer request answers first, then the stale one arrives late.
    api.respond(1, [lead(3, 'Elira Berisha')]);
    api.respond(0, [lead(1, 'Luan Gashi'), lead(2, 'Luan G.')]);
    await render();

    expect(rowNames()).toEqual(['Elira Berisha']);
    expect(api.requests[0].response.observed).toBe(false); // the old request was cancelled
  });

  it('reloads the same page of results when the lead dialog saves a lead', async () => {
    await harness.navigateByUrl('/leads?status=new', LeadsPage);
    api.respond(0, [lead(1, 'Luan Gashi')]);
    await render();

    TestBed.inject(LeadChanges).notifySaved({ ...lead(1, 'Luan G.'), version: 2 });
    expect(api.requests).toHaveLength(2);
    expect(api.requests[1].query).toEqual(api.requests[0].query);
    api.respond(1, [lead(1, 'Luan G.')]);
    await render();

    expect(rowNames()).toEqual(['Luan G.']);
  });

  it('shows an error with a retry button, and retries the same query', async () => {
    await harness.navigateByUrl('/leads?status=new', LeadsPage);
    api.requests[0].response.error(new ApiError(0, 'Cannot reach the server'));
    await render();

    expect(pageText()).toContain('Can’t reach the Lead Management API');

    const retry = [...harness.routeNativeElement!.querySelectorAll('button')].find((button) => button.textContent!.includes('Try again'))!;
    retry.click();
    expect(api.requests).toHaveLength(2);
    expect(api.requests[1].query.status).toBe('new');

    api.respond(1, [lead(1, 'Luan Gashi')]);
    await render();
    expect(rowNames()).toEqual(['Luan Gashi']);
  });

  it('shows a reset action when filters match nothing', async () => {
    await harness.navigateByUrl('/leads?search=nobody', LeadsPage);
    api.respond(0, []);
    await render();

    expect(pageText()).toContain('No leads match your filters');
  });

  it('selects the advisor from the URL even when the advisor list arrives later', async () => {
    await harness.navigateByUrl('/leads?advisorId=2', LeadsPage);
    api.advisors.next([
      { id: 1, fullName: 'Arben Krasniqi' },
      { id: 2, fullName: 'Blerta Gashi' },
    ]);
    await render();

    expect(advisorFilter().textContent!.trim()).toBe('Blerta Gashi');
  });

  it('says when the advisor list cannot be loaded, keeps the URL advisor selectable, and retries', async () => {
    await harness.navigateByUrl('/leads?advisorId=2', LeadsPage);
    api.advisors.error(new ApiError(0, 'Cannot reach the server'));
    await render();

    expect(advisorFilter().textContent!.trim()).toBe('Advisor 2'); // the active filter is still visible
    expect(pageText()).toContain('The advisor list could not be loaded');

    api.advisors = new Subject<Advisor[]>();
    const retry = [...harness.routeNativeElement!.querySelectorAll('button')].find((button) => button.textContent!.includes('Try again'))!;
    retry.click();
    api.advisors.next([{ id: 2, fullName: 'Blerta Gashi' }]);
    await render();

    expect(api.advisorRequests).toBe(2);
    expect(pageText()).not.toContain('The advisor list could not be loaded');
    expect(advisorFilter().textContent!.trim()).toBe('Blerta Gashi');
  });

  it('waits through short typing pauses and searches only after the user pauses longer', async () => {
    await harness.navigateByUrl('/leads', LeadsPage);
    const input = harness.routeNativeElement!.querySelector<HTMLInputElement>('input[type="search"]')!;

    for (const text of ['l', 'lu', 'lua', 'luan']) {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await render();
      await new Promise((resolve) => setTimeout(resolve, 400));

      expect(api.requests.map((request) => request.query.search)).toEqual(['']);
    }
    await new Promise((resolve) => setTimeout(resolve, 450));
    await render();

    expect(api.requests.map((request) => request.query.search)).toEqual(['', 'luan']);
  });
});

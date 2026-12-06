import { MOCK_ADVISORS, MOCK_LEADS } from '../data/mock/mock-data';
import { Lead } from '../models/lead.model';
import {
  calculateAdvisorPerformance,
  calculateConversionRate,
  calculateDashboardStats,
  calculatePriority,
  canTransitionLeadStatus,
  findPossibleDuplicateIds,
  isOverdue,
  normalizeEmail,
  normalizePhone,
} from './lead-rules';

/** The assignment's reference date. */
const NOW = new Date('2026-12-04T12:00:00Z');

describe('canTransitionLeadStatus', () => {
  it.each([
    ['new', 'new', true], ['new', 'in_progress', true], ['new', 'won', true], ['new', 'lost', true],
    ['in_progress', 'new', true], ['in_progress', 'in_progress', true], ['in_progress', 'won', true], ['in_progress', 'lost', true],
    ['won', 'new', false], ['won', 'in_progress', true], ['won', 'won', true], ['won', 'lost', true],
    ['lost', 'new', false], ['lost', 'in_progress', true], ['lost', 'won', true], ['lost', 'lost', true],
  ] as const)('%s to %s is allowed: %s', (current, requested, allowed) => {
    expect(canTransitionLeadStatus(current, requested)).toBe(allowed);
  });
});

function lead(overrides: Partial<Lead>): Lead {
  return {
    id: 1,
    fullName: 'Test Lead',
    email: 'test@example.com',
    phone: '+383 44 000 000',
    source: 'website',
    status: 'new',
    advisorId: null,
    createdAt: '2026-01-01T00:00:00Z',
    nextFollowUpAt: null,
    value: 0,
    ...overrides,
  };
}

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  LUAN.GASHI@Email.com ')).toBe('luan.gashi@email.com');
  });

  it('treats null and undefined as empty', () => {
    expect(normalizeEmail(null)).toBe('');
    expect(normalizeEmail(undefined)).toBe('');
  });
});

describe('normalizePhone', () => {
  it.each([
    ['+383 44 123 456', '38344123456'],
    ['00383 44 123 456', '38344123456'],
    ['044-123-456', '38344123456'],
    ['044/123/456', '38344123456'],
    ['(044) 123 456', '38344123456'],
    ['38344123456', '38344123456'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it('keeps foreign international numbers as they are', () => {
    expect(normalizePhone('+49 30 1234567')).toBe('49301234567');
    expect(normalizePhone('0049 30 1234567')).toBe('49301234567');
  });

  it('returns an empty string when there are no digits', () => {
    expect(normalizePhone('n/a')).toBe('');
    expect(normalizePhone(null)).toBe('');
  });
});

describe('isOverdue', () => {
  it('is overdue when the follow-up is in the past and the lead is open', () => {
    expect(isOverdue({ status: 'new', nextFollowUpAt: '2026-12-04T11:59:59Z' }, NOW)).toBe(true);
    expect(isOverdue({ status: 'in_progress', nextFollowUpAt: '2026-05-10T09:00:00Z' }, NOW)).toBe(true);
  });

  it('is not overdue exactly at, or after, the follow-up time', () => {
    expect(isOverdue({ status: 'new', nextFollowUpAt: '2026-12-04T12:00:00Z' }, NOW)).toBe(false);
    expect(isOverdue({ status: 'new', nextFollowUpAt: '2026-12-05T09:00:00Z' }, NOW)).toBe(false);
  });

  it('is never overdue without a follow-up date', () => {
    expect(isOverdue({ status: 'new', nextFollowUpAt: null }, NOW)).toBe(false);
  });

  it('is never overdue for won or lost leads', () => {
    expect(isOverdue({ status: 'won', nextFollowUpAt: '2026-01-01T00:00:00Z' }, NOW)).toBe(false);
    expect(isOverdue({ status: 'lost', nextFollowUpAt: '2026-01-01T00:00:00Z' }, NOW)).toBe(false);
  });
});

describe('calculatePriority', () => {
  it.each([
    [5000, 'new', 'high'],
    [5000, 'in_progress', 'high'],
    [4999.99, 'new', 'medium'],
    [1000, 'new', 'medium'],
    [999.99, 'new', 'low'],
    [0, 'new', 'low'],
  ] as const)('value %d with status %s is %s', (value, status, expected) => {
    expect(calculatePriority({ value, status })).toBe(expected);
  });

  it('applies the rules in order: a closed high-value lead falls through to medium', () => {
    expect(calculatePriority({ value: 7200, status: 'won' })).toBe('medium');
    expect(calculatePriority({ value: 5000, status: 'lost' })).toBe('medium');
  });

  it('keeps closed low-value leads low', () => {
    expect(calculatePriority({ value: 900, status: 'lost' })).toBe('low');
  });
});

describe('calculateConversionRate', () => {
  it('is won / (won + lost) as a percentage', () => {
    expect(calculateConversionRate(1, 1)).toBe(50);
    expect(calculateConversionRate(3, 1)).toBe(75);
    expect(calculateConversionRate(0, 4)).toBe(0);
  });

  it('is 0 (not NaN) when no lead is closed', () => {
    expect(calculateConversionRate(0, 0)).toBe(0);
  });

  it('rounds to two decimals', () => {
    expect(calculateConversionRate(1, 2)).toBe(33.33);
    expect(calculateConversionRate(2, 1)).toBe(66.67);
    expect(calculateConversionRate(1, 799)).toBe(0.13);
  });
});

describe('findPossibleDuplicateIds', () => {
  it('matches the same email regardless of case and spaces', () => {
    const leads = [
      lead({ id: 1, email: 'luan.gashi@email.com', phone: '111111' }),
      lead({ id: 2, email: ' LUAN.GASHI@email.com', phone: '222222' }),
      lead({ id: 3, email: 'other@email.com', phone: '333333' }),
    ];
    expect([...findPossibleDuplicateIds(leads)].sort()).toEqual([1, 2]);
  });

  it('matches the same phone in local and international format', () => {
    const leads = [
      lead({ id: 1, email: 'a@email.com', phone: '+383 44 123 456' }),
      lead({ id: 2, email: 'b@email.com', phone: '044-123-456' }),
    ];
    expect([...findPossibleDuplicateIds(leads)].sort()).toEqual([1, 2]);
  });

  it('never matches a lead with itself', () => {
    expect(findPossibleDuplicateIds([lead({ id: 1 })]).size).toBe(0);
  });

  it('does not treat empty values as a match', () => {
    const leads = [lead({ id: 1, email: '', phone: 'n/a' }), lead({ id: 2, email: '', phone: 'unknown' })];
    expect(findPossibleDuplicateIds(leads).size).toBe(0);
  });

  it('flags leads 1 and 2 of the assignment dataset', () => {
    expect([...findPossibleDuplicateIds(MOCK_LEADS)].sort()).toEqual([1, 2]);
  });
});

describe('calculateDashboardStats', () => {
  it('matches the expected results for the assignment dataset', () => {
    expect(calculateDashboardStats(MOCK_LEADS, NOW)).toEqual({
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

  it('returns zeros for an empty list', () => {
    expect(calculateDashboardStats([], NOW)).toEqual({
      totalLeads: 0,
      newLeads: 0,
      inProgressLeads: 0,
      wonLeads: 0,
      lostLeads: 0,
      overdueFollowUps: 0,
      conversionRate: 0,
      possibleDuplicates: 0,
      unassignedLeads: 0,
    });
  });
});

describe('calculateAdvisorPerformance', () => {
  it('matches the expected results for the assignment dataset', () => {
    expect(calculateAdvisorPerformance(MOCK_ADVISORS, MOCK_LEADS)).toEqual([
      { advisorId: 1, advisorName: 'Arben Krasniqi', totalLeads: 2, wonLeads: 0, lostLeads: 0, conversionRate: 0, wonValue: 0 },
      { advisorId: 2, advisorName: 'Blerta Gashi', totalLeads: 1, wonLeads: 1, lostLeads: 0, conversionRate: 100, wonValue: 7200 },
      { advisorId: 3, advisorName: 'Dardan Berisha', totalLeads: 1, wonLeads: 0, lostLeads: 1, conversionRate: 0, wonValue: 0 },
    ]);
  });

  it('includes advisors without leads and excludes unassigned leads', () => {
    const advisors = [{ id: 7, fullName: 'New Advisor' }];
    const leads = [lead({ id: 1, advisorId: null, status: 'won', value: 1000 })];

    expect(calculateAdvisorPerformance(advisors, leads)).toEqual([
      { advisorId: 7, advisorName: 'New Advisor', totalLeads: 0, wonLeads: 0, lostLeads: 0, conversionRate: 0, wonValue: 0 },
    ]);
  });

  it('sums the value of won leads only', () => {
    const advisors = [{ id: 1, fullName: 'A' }];
    const leads = [
      lead({ id: 1, advisorId: 1, status: 'won', value: 1000.5 }),
      lead({ id: 2, advisorId: 1, status: 'won', value: 250.25 }),
      lead({ id: 3, advisorId: 1, status: 'lost', value: 9000 }),
      lead({ id: 4, advisorId: 1, status: 'in_progress', value: 9000 }),
    ];
    const [row] = calculateAdvisorPerformance(advisors, leads);

    expect(row.wonValue).toBe(1250.75);
    expect(row.conversionRate).toBe(66.67);
    expect(row.totalLeads).toBe(4);
  });
});

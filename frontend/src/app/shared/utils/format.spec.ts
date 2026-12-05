import { formatRelativeTime, fromDateTimeLocalValue, initials, percentage, toDateTimeLocalValue } from './format';

describe('formatRelativeTime', () => {
  const now = new Date('2026-12-04T12:00:00Z');

  it.each([
    ['2026-12-04T11:59:30Z', 'now'],
    ['2026-12-04T11:15:00Z', '45 minutes ago'],
    ['2026-12-03T12:00:00Z', 'yesterday'],
    ['2026-12-07T12:00:00Z', 'in 3 days'],
    ['2026-11-20T12:00:00Z', '2 weeks ago'],
    ['2026-05-10T09:00:00Z', '7 months ago'], // 208 days: rounded, not truncated to 6
    ['2025-12-01T12:00:00Z', 'last year'],
  ])('%s is "%s"', (iso, expected) => {
    expect(formatRelativeTime(iso, now)).toBe(expected);
  });
});

describe('datetime-local conversion', () => {
  it('round-trips an ISO timestamp through the input value (minute precision)', () => {
    const iso = '2026-05-10T09:00:00.000Z';

    expect(fromDateTimeLocalValue(toDateTimeLocalValue(iso))).toBe(iso);
  });

  it('formats the input value in local time', () => {
    const local = new Date(2026, 4, 10, 11, 5); // 10 May 2026, 11:05 local

    expect(toDateTimeLocalValue(local.toISOString())).toBe('2026-05-10T11:05');
  });

  it('maps empty and invalid values to null', () => {
    expect(toDateTimeLocalValue(null)).toBe('');
    expect(fromDateTimeLocalValue('')).toBeNull();
    expect(fromDateTimeLocalValue('not a date')).toBeNull();
  });
});

/**
 * Daylight saving time in a real zone: Europe/Belgrade (Kosovo's time zone) switches to UTC+2 on
 * 29 March 2026 at 02:00 and back to UTC+1 on 25 October 2026 at 03:00. The process time zone is
 * switched for this block only, so the result does not depend on the machine running the tests.
 */
describe('datetime-local conversion across daylight saving time changes', () => {
  const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
  let originalTimeZone: string | undefined;

  beforeAll(() => {
    originalTimeZone = env['TZ'];
    env['TZ'] = 'Europe/Belgrade';
  });

  afterAll(() => {
    if (originalTimeZone === undefined) {
      delete env['TZ'];
    } else {
      env['TZ'] = originalTimeZone;
    }
  });

  it('runs in the Belgrade time zone', () => {
    expect(new Date('2026-01-15T12:00:00Z').getTimezoneOffset()).toBe(-60);
    expect(new Date('2026-07-15T12:00:00Z').getTimezoneOffset()).toBe(-120);
  });

  it('uses the offset that applies on that date (winter UTC+1, summer UTC+2)', () => {
    expect(fromDateTimeLocalValue('2026-03-29T01:30')).toBe('2026-03-29T00:30:00.000Z');
    expect(fromDateTimeLocalValue('2026-03-29T03:30')).toBe('2026-03-29T01:30:00.000Z');
    expect(toDateTimeLocalValue('2026-10-25T00:59:00.000Z')).toBe('2026-10-25T02:59');
    expect(toDateTimeLocalValue('2026-10-25T02:00:00.000Z')).toBe('2026-10-25T03:00');
  });

  it('moves a time that does not exist (spring gap) to a real instant instead of failing', () => {
    // 02:30 on 29 March is skipped by the clock change; the browser reads it with the winter offset.
    expect(fromDateTimeLocalValue('2026-03-29T02:30')).toBe('2026-03-29T01:30:00.000Z');
    expect(toDateTimeLocalValue('2026-03-29T01:30:00.000Z')).toBe('2026-03-29T03:30');
  });

  it('reads a time that exists twice (autumn overlap) as the first occurrence', () => {
    // 02:30 on 25 October happens at 00:30Z (summer time) and again at 01:30Z (winter time).
    expect(fromDateTimeLocalValue('2026-10-25T02:30')).toBe('2026-10-25T00:30:00.000Z');
    // So the second occurrence cannot survive a trip through the input: the form sends the saved
    // value unchanged unless the user edits the field (see toLeadInput).
    expect(fromDateTimeLocalValue(toDateTimeLocalValue('2026-10-25T01:30:00.000Z'))).toBe('2026-10-25T00:30:00.000Z');
  });
});

describe('initials', () => {
  it('uses the first letters of the first two names', () => {
    expect(initials('Arben Krasniqi')).toBe('AK');
    expect(initials('  blerta   gashi berisha ')).toBe('BG');
    expect(initials('Dardan')).toBe('D');
  });
});

describe('percentage', () => {
  it('returns 0 for an empty total instead of NaN', () => {
    expect(percentage(1, 0)).toBe(0);
    expect(percentage(1, 4)).toBe(25);
  });
});

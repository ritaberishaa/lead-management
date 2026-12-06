const relativeTime = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

const UNITS: ReadonlyArray<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['week', 7 * 24 * 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
];

/** "in 3 days", "7 months ago", "now". */
export function formatRelativeTime(iso: string, now: Date): string {
  const diff = new Date(iso).getTime() - now.getTime();
  for (const [unit, milliseconds] of UNITS) {
    if (Math.abs(diff) >= milliseconds) {
      return relativeTime.format(Math.round(diff / milliseconds), unit);
    }
  }
  return 'now';
}

/** ISO timestamp -> value for <input type="datetime-local"> in the user's time zone ("2026-05-10T11:00"). */
export function toDateTimeLocalValue(iso: string | null): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  const pad = (part: number) => String(part).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** <input type="datetime-local"> value (local time) -> UTC ISO timestamp, or null when empty/invalid. */
export function fromDateTimeLocalValue(value: string): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value); // a date-time string without offset is parsed as local time
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** "Arben Krasniqi" -> "AK". */
export function initials(fullName: string): string {
  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

export function percentage(part: number, total: number): number {
  return total === 0 ? 0 : (part / total) * 100;
}

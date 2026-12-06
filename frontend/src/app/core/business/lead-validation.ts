import { LEAD_SORT_FIELDS, LEAD_SOURCES, LEAD_STATUSES, LeadInput, LeadQuery } from '../models/lead.model';
import { normalizePhone } from './lead-rules';

/**
 * The backend's input rules (SaveLeadRequestValidator, LeadQueryParametersValidator) with the same
 * limits and messages. The lead form uses the constants; the mock API runs the full checks, so mock
 * mode rejects the same requests the real API rejects (a mock must not trust its caller either).
 */
export const LEAD_CONSTRAINTS = {
  fullNameMinLength: 3,
  fullNameMaxLength: 200,
  emailMaxLength: 254,
  phoneMaxLength: 50,
  phoneMinDigits: 6,
  minValue: 0,
  maxValue: 999_999_999.99,
  valueDecimals: 2,
  searchMaxLength: 100,
  maxPageSize: 100,
} as const;

/** Largest value of a .NET int: ids, page numbers and versions above it cannot be sent to the API. */
export const MAX_INT32 = 2_147_483_647;

/** Pragmatic email format check, identical to the backend: one "@", a dot in the domain, no spaces. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** ISO 8601 date and time WITH an offset ("Z" or "+01:00"); the API rejects dates without one. */
const ISO_DATE_TIME_WITH_OFFSET = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/i;

/** Field name -> messages, like the "errors" object of a 400 ProblemDetails response. */
export type FieldErrors = Record<string, string[]>;

const sentence = (values: readonly string[]) => values.join(', ');

/**
 * Validates a create (version === undefined) or update body. Reports the first failing rule per
 * field, like the backend (CascadeMode.Stop).
 */
export function validateLeadInput(input: LeadInput, advisorIds: readonly number[], version?: number | null): FieldErrors {
  const c = LEAD_CONSTRAINTS;
  const errors: FieldErrors = {};
  const fail = (field: string, message: string) => (errors[field] ??= [message]);
  const text = (value: unknown) => (typeof value === 'string' ? value : '');

  const fullName = text(input.fullName);
  if (fullName.trim() === '') fail('fullName', 'Full name is required.');
  else if (fullName.trim().length < c.fullNameMinLength) fail('fullName', `Full name must be at least ${c.fullNameMinLength} characters.`);
  else if (fullName.length > c.fullNameMaxLength) fail('fullName', `Full name must be at most ${c.fullNameMaxLength} characters.`);

  const email = text(input.email);
  if (email.trim() === '') fail('email', 'Email is required.');
  else if (email.length > c.emailMaxLength) fail('email', `Email must be at most ${c.emailMaxLength} characters.`);
  else if (!EMAIL_PATTERN.test(email.trim())) fail('email', 'Email must be a valid email address.');

  const phone = text(input.phone);
  if (phone.trim() === '') fail('phone', 'Phone is required.');
  else if (phone.length > c.phoneMaxLength) fail('phone', `Phone must be at most ${c.phoneMaxLength} characters.`);
  else if (normalizePhone(phone).length < c.phoneMinDigits) fail('phone', `Phone must contain at least ${c.phoneMinDigits} digits.`);

  if (input.source == null) fail('source', 'Source is required.');
  else if (!LEAD_SOURCES.includes(input.source)) fail('source', `Source must be one of: ${sentence(LEAD_SOURCES)}.`);

  if (input.status == null) fail('status', 'Status is required.');
  else if (!LEAD_STATUSES.includes(input.status)) fail('status', `Status must be one of: ${sentence(LEAD_STATUSES)}.`);

  if (input.advisorId != null) {
    if (!Number.isInteger(input.advisorId) || input.advisorId <= 0) fail('advisorId', 'Advisor id must be a positive number.');
    else if (!advisorIds.includes(input.advisorId)) fail('advisorId', `Advisor ${input.advisorId} does not exist.`);
  }

  if (input.nextFollowUpAt != null && !isIsoDateTimeWithOffset(input.nextFollowUpAt)) {
    fail('nextFollowUpAt', "The value of 'nextFollowUpAt' is invalid or has the wrong format.");
  }

  // unknown: a caller outside TypeScript may send null, a string or NaN; each case is checked below.
  const value: unknown = input.value;
  if (value == null) fail('value', 'Value is required.');
  else if (typeof value !== 'number' || !Number.isFinite(value)) fail('value', "The value of 'value' is invalid or has the wrong format.");
  else if (value < c.minValue) fail('value', 'Value must be 0 or greater.');
  else if (value > c.maxValue) fail('value', 'Value must be at most 999,999,999.99.');
  else if (Math.round(value * 10 ** c.valueDecimals) / 10 ** c.valueDecimals !== value) {
    fail('value', `Value can have at most ${c.valueDecimals} decimal places.`);
  }

  if (version !== undefined) {
    if (version === null) fail('version', 'Version is required when updating a lead.');
    else if (!Number.isInteger(version) || version <= 0) fail('version', 'Version must be a positive number.');
  }

  return errors;
}

/** Validates GET /api/leads parameters. The UI never builds an invalid query; a hand-written call might. */
export function validateLeadQuery(query: LeadQuery): FieldErrors {
  const c = LEAD_CONSTRAINTS;
  const errors: FieldErrors = {};
  const fail = (field: string, message: string) => (errors[field] ??= [message]);

  if (!Number.isInteger(query.page) || query.page < 1 || query.page > MAX_INT32) fail('page', 'Page must be 1 or greater.');
  if (!Number.isInteger(query.pageSize) || query.pageSize < 1 || query.pageSize > c.maxPageSize) {
    fail('pageSize', `Page size must be between 1 and ${c.maxPageSize}.`);
  }
  if (query.search.length > c.searchMaxLength) fail('search', `Search must be at most ${c.searchMaxLength} characters.`);
  if (query.status !== null && !LEAD_STATUSES.includes(query.status)) fail('status', `Status must be one of: ${sentence(LEAD_STATUSES)}.`);
  if (query.source !== null && !LEAD_SOURCES.includes(query.source)) fail('source', `Source must be one of: ${sentence(LEAD_SOURCES)}.`);
  if (!LEAD_SORT_FIELDS.includes(query.sortBy)) fail('sortBy', `Sort by must be one of: ${sentence(LEAD_SORT_FIELDS)}.`);
  if (query.sortDirection !== 'asc' && query.sortDirection !== 'desc') fail('sortDirection', 'Sort direction must be one of: asc, desc.');
  if (query.advisorId !== null) {
    if (!Number.isInteger(query.advisorId) || query.advisorId <= 0) fail('advisorId', 'Advisor id must be a positive number.');
    else if (query.unassigned) fail('advisorId', 'Use either advisorId or unassigned=true, not both.');
  }

  return errors;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** "2026-12-05T09:00:00Z" or "2026-12-05T10:00:00+01:00", and a real calendar date (no 30 February). */
export function isIsoDateTimeWithOffset(value: string): boolean {
  const match = ISO_DATE_TIME_WITH_OFFSET.exec(value);
  if (!match || Number.isNaN(Date.parse(value))) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  return calendarDate.getUTCMonth() === month - 1 && calendarDate.getUTCDate() === day;
}

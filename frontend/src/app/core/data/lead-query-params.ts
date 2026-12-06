import { HttpParams } from '@angular/common/http';
import { ParamMap, Params } from '@angular/router';
import { MAX_INT32 } from '../business/lead-validation';
import {
  DEFAULT_LEAD_QUERY,
  LEAD_SORT_FIELDS,
  LEAD_SOURCES,
  LEAD_STATUSES,
  LeadQuery,
  PAGE_SIZE_OPTIONS,
} from '../models/lead.model';

/**
 * Converts a LeadQuery to and from URL query parameters. The leads page keeps its filters in
 * the URL, so they survive reloads, can be shared, and are restored by the back button.
 * Parameter names are identical to the API's (search, status, sortBy, page, ...).
 */

/** Only non-default values, so the URL stays short: /leads?status=won&page=2. */
export function toQueryParams(query: LeadQuery): Params {
  const params: Params = {};
  const defaults = DEFAULT_LEAD_QUERY;

  if (query.search.trim()) params['search'] = query.search.trim();
  if (query.status) params['status'] = query.status;
  if (query.source) params['source'] = query.source;
  if (query.advisorId !== null) params['advisorId'] = query.advisorId;
  if (query.unassigned) params['unassigned'] = true;
  if (query.overdue) params['overdue'] = true;
  if (query.duplicates) params['duplicates'] = true;
  if (query.sortBy !== defaults.sortBy) params['sortBy'] = query.sortBy;
  if (query.sortDirection !== defaults.sortDirection) params['sortDirection'] = query.sortDirection;
  if (query.page !== defaults.page) params['page'] = query.page;
  if (query.pageSize !== defaults.pageSize) params['pageSize'] = query.pageSize;

  return params;
}

/** Tolerant parsing: unknown or malformed values (e.g. from a hand-edited URL) fall back to defaults. */
export function fromQueryParams(params: ParamMap): LeadQuery {
  const unassigned = params.get('unassigned') === 'true';

  return {
    search: params.get('search') ?? '',
    status: oneOf(params.get('status'), LEAD_STATUSES),
    source: oneOf(params.get('source'), LEAD_SOURCES),
    advisorId: unassigned ? null : positiveInt(params.get('advisorId')),
    unassigned,
    overdue: params.get('overdue') === 'true',
    duplicates: params.get('duplicates') === 'true',
    sortBy: oneOf(params.get('sortBy'), LEAD_SORT_FIELDS) ?? DEFAULT_LEAD_QUERY.sortBy,
    sortDirection: oneOf(params.get('sortDirection'), ['asc', 'desc'] as const) ?? DEFAULT_LEAD_QUERY.sortDirection,
    page: positiveInt(params.get('page')) ?? DEFAULT_LEAD_QUERY.page,
    pageSize: oneOf(Number(params.get('pageSize')), PAGE_SIZE_OPTIONS) ?? DEFAULT_LEAD_QUERY.pageSize,
  };
}

/** HTTP parameters for GET /api/leads (same names and values as the URL). */
export function toHttpParams(query: LeadQuery): HttpParams {
  // The API needs explicit paging values even when they equal the UI defaults.
  return new HttpParams({
    fromObject: { ...toQueryParams(query), page: query.page, pageSize: query.pageSize },
  });
}

export function hasActiveFilters(query: LeadQuery): boolean {
  return (
    query.search.trim() !== '' ||
    query.status !== null ||
    query.source !== null ||
    query.advisorId !== null ||
    query.unassigned ||
    query.overdue ||
    query.duplicates
  );
}

/** The allowed value equal to `value`, or null. Returns the item from `allowed`, so no cast is needed. */
export function oneOf<T extends string | number>(value: unknown, allowed: readonly T[]): T | null {
  return allowed.find((item) => item === value) ?? null;
}

/** A whole number from 1 to MAX_INT32 (larger numbers cannot be sent to the API), otherwise null. */
function positiveInt(value: string | null): number | null {
  const parsed = Number(value);
  return value !== null && Number.isInteger(parsed) && parsed > 0 && parsed <= MAX_INT32 ? parsed : null;
}

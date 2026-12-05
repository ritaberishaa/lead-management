import { convertToParamMap } from '@angular/router';
import { DEFAULT_LEAD_QUERY, LeadQuery } from '../models/lead.model';
import { fromQueryParams, hasActiveFilters, toHttpParams, toQueryParams } from './lead-query-params';

describe('lead query <-> URL parameters', () => {
  const custom: LeadQuery = {
    ...DEFAULT_LEAD_QUERY,
    search: 'luan',
    status: 'in_progress',
    source: 'facebook',
    advisorId: 2,
    overdue: true,
    sortBy: 'value',
    sortDirection: 'asc',
    page: 3,
    pageSize: 50,
  };

  it('writes nothing for the default query, so /leads stays clean', () => {
    expect(toQueryParams(DEFAULT_LEAD_QUERY)).toEqual({});
  });

  it('round-trips a query through the URL', () => {
    const params = toQueryParams(custom);
    const asStrings = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, String(value)]));

    expect(fromQueryParams(convertToParamMap(asStrings))).toEqual(custom);
  });

  it('trims the search term and drops it when blank', () => {
    expect(toQueryParams({ ...DEFAULT_LEAD_QUERY, search: '  luan ' })).toEqual({ search: 'luan' });
    expect(toQueryParams({ ...DEFAULT_LEAD_QUERY, search: '   ' })).toEqual({});
  });

  it('falls back to defaults for unknown or malformed values', () => {
    const query = fromQueryParams(
      convertToParamMap({
        status: 'pending',
        source: 'tiktok',
        advisorId: '-1',
        sortBy: 'fullName',
        sortDirection: 'sideways',
        page: '0',
        pageSize: '7',
        overdue: 'yes',
      }),
    );

    expect(query).toEqual(DEFAULT_LEAD_QUERY);
  });

  it('ignores advisorId when unassigned is set (the API rejects both together)', () => {
    const query = fromQueryParams(convertToParamMap({ unassigned: 'true', advisorId: '2' }));

    expect(query.unassigned).toBe(true);
    expect(query.advisorId).toBeNull();
  });

  it('always sends page and pageSize to the API', () => {
    const params = toHttpParams(DEFAULT_LEAD_QUERY);

    expect(params.toString()).toBe('page=1&pageSize=20');
  });

  it('sends filters with the same names the API expects', () => {
    const params = toHttpParams({ ...DEFAULT_LEAD_QUERY, status: 'won', unassigned: true, duplicates: true });

    expect(params.get('status')).toBe('won');
    expect(params.get('unassigned')).toBe('true');
    expect(params.get('duplicates')).toBe('true');
  });

  it('knows when filters are active (sorting and paging are not filters)', () => {
    expect(hasActiveFilters(DEFAULT_LEAD_QUERY)).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_LEAD_QUERY, sortBy: 'value', page: 4 })).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_LEAD_QUERY, unassigned: true })).toBe(true);
    expect(hasActiveFilters({ ...DEFAULT_LEAD_QUERY, search: 'x' })).toBe(true);
  });
});

import { normalizeEmail, normalizeForSearch, normalizePhone } from '../../business/lead-rules';
import { LeadQuery, LeadView, PagedResult } from '../../models/lead.model';

/**
 * In-memory equivalent of the backend's GET /api/leads query (same filters, same sort
 * order including the id tie-breaker, same paging envelope), so mock mode behaves like API mode.
 */
export function queryLeads(leads: readonly LeadView[], query: LeadQuery): PagedResult<LeadView> {
  const filtered = leads.filter((lead) => matches(lead, query));
  const sorted = [...filtered].sort(comparator(query));
  const start = (query.page - 1) * query.pageSize;

  return {
    items: sorted.slice(start, start + query.pageSize),
    page: query.page,
    pageSize: query.pageSize,
    totalCount: filtered.length,
    totalPages: Math.ceil(filtered.length / query.pageSize),
  };
}

function matches(lead: LeadView, query: LeadQuery): boolean {
  if (query.search.trim() && !matchesSearch(lead, query.search.trim())) return false;
  if (query.status && lead.status !== query.status) return false;
  if (query.source && lead.source !== query.source) return false;
  if (query.unassigned && lead.advisorId !== null) return false;
  if (!query.unassigned && query.advisorId !== null && lead.advisorId !== query.advisorId) return false;
  if (query.overdue && !lead.isOverdue) return false;
  if (query.duplicates && !lead.isPossibleDuplicate) return false;
  return true;
}

/**
 * Case-insensitive match on name, email or phone, compared like the backend does: the normalized
 * name and email against the normalized term ("ÇEKU" finds "Çeku"). 3+ digits also match the
 * normalized phone.
 */
function matchesSearch(lead: LeadView, term: string): boolean {
  const needle = normalizeForSearch(term);
  const textMatch = [normalizeForSearch(lead.fullName), normalizeEmail(lead.email), lead.phone.toLowerCase()].some((field) =>
    field.includes(needle),
  );
  if (textMatch) {
    return true;
  }
  const digitCount = term.replace(/\D/g, '').length;
  return digitCount >= 3 && normalizePhone(lead.phone).includes(normalizePhone(term));
}

function comparator(query: LeadQuery): (a: LeadView, b: LeadView) => number {
  const direction = query.sortDirection === 'asc' ? 1 : -1;

  return (a, b) => {
    if (query.sortBy === 'nextFollowUpAt') {
      // Leads without a follow-up always come last, in both directions.
      if (a.nextFollowUpAt === null || b.nextFollowUpAt === null) {
        return a.nextFollowUpAt === b.nextFollowUpAt ? direction * (a.id - b.id) : a.nextFollowUpAt === null ? 1 : -1;
      }
    }
    const primary = sortValue(a, query) - sortValue(b, query);
    return direction * (primary !== 0 ? primary : a.id - b.id);
  };
}

function sortValue(lead: LeadView, query: LeadQuery): number {
  switch (query.sortBy) {
    case 'value':
      return lead.value;
    case 'nextFollowUpAt':
      return Date.parse(lead.nextFollowUpAt ?? '');
    case 'createdAt':
      return Date.parse(lead.createdAt);
  }
}

export const LEAD_SOURCES = ['website', 'facebook', 'google', 'referral'] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_STATUSES = ['new', 'in_progress', 'won', 'lost'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export type LeadPriority = 'high' | 'medium' | 'low';

/** The lead contract from the assignment. */
export interface Lead {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  source: LeadSource;
  status: LeadStatus;
  advisorId: number | null;
  createdAt: string;
  nextFollowUpAt: string | null;
  value: number;
}

/** A lead as the API returns it: the stored fields plus the fields computed from business rules. */
export interface LeadView extends Lead {
  /** Concurrency version: sent back with an update; a stale one is rejected with 409. */
  version: number;
  advisorName: string | null;
  priority: LeadPriority;
  isOverdue: boolean;
  isPossibleDuplicate: boolean;
}

/** Fields a client may send when creating or updating a lead. The server owns id and createdAt. */
export type LeadInput = Omit<Lead, 'id' | 'createdAt'>;

export const LEAD_SORT_FIELDS = ['createdAt', 'value', 'nextFollowUpAt'] as const;
export type LeadSortField = (typeof LEAD_SORT_FIELDS)[number];
export type SortDirection = 'asc' | 'desc';

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 20;

export interface LeadQuery {
  search: string;
  status: LeadStatus | null;
  source: LeadSource | null;
  advisorId: number | null;
  unassigned: boolean;
  overdue: boolean;
  duplicates: boolean;
  sortBy: LeadSortField;
  sortDirection: SortDirection;
  page: number;
  pageSize: number;
}

export const DEFAULT_LEAD_QUERY: Readonly<LeadQuery> = {
  search: '',
  status: null,
  source: null,
  advisorId: null,
  unassigned: false,
  overdue: false,
  duplicates: false,
  sortBy: 'createdAt',
  sortDirection: 'desc',
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
};

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export const LEAD_STATUS_LABELS: Readonly<Record<LeadStatus, string>> = {
  new: 'New',
  in_progress: 'In progress',
  won: 'Won',
  lost: 'Lost',
};

export const LEAD_SOURCE_LABELS: Readonly<Record<LeadSource, string>> = {
  website: 'Website',
  facebook: 'Facebook',
  google: 'Google',
  referral: 'Referral',
};

export const LEAD_PRIORITY_LABELS: Readonly<Record<LeadPriority, string>> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

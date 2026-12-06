import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import {
  Subject,
  catchError,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map,
  merge,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  LucideAngularModule,
  RotateCcw,
  Search,
  SearchX,
  SlidersHorizontal,
  X,
} from 'lucide-angular';
import { ApiError } from '../../../core/data/api-error';
import { CLOCK } from '../../../core/data/clock';
import { LeadChanges } from '../../../core/data/lead-changes';
import { AdvisorDirectory } from '../../../core/data/advisor-directory';
import { LeadManagementApi } from '../../../core/data/lead-management-api';
import { LOADING, toLoadState } from '../../../core/data/load-state';
import { Advisor } from '../../../core/models/advisor.model';
import { fromQueryParams, hasActiveFilters, oneOf, toQueryParams } from '../../../core/data/lead-query-params';
import {
  DEFAULT_LEAD_QUERY,
  LEAD_SOURCES,
  LEAD_SOURCE_LABELS,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  LeadQuery,
  LeadSortField,
  LeadView,
  PagedResult,
  SortDirection,
} from '../../../core/models/lead.model';
import { EmptyState } from '../../../shared/ui/empty-state';
import { ErrorState } from '../../../shared/ui/error-state';
import { FlagBadge } from '../../../shared/ui/flag-badge';
import { PageHeader } from '../../../shared/ui/page-header';
import { Pagination } from '../../../shared/ui/pagination';
import { PriorityIndicator } from '../../../shared/ui/priority-indicator';
import { Select, SelectOption } from '../../../shared/ui/select';
import { StatusBadge } from '../../../shared/ui/status-badge';
import { formatRelativeTime } from '../../../shared/utils/format';
import { FROM_LEADS_LIST } from '../lead-dialog-navigation';

const SEARCH_DEBOUNCE_MS = 300;

interface SortOption {
  /** The dropdown value, e.g. "value:desc". */
  readonly value: `${LeadSortField}:${SortDirection}`;
  readonly sortBy: LeadSortField;
  readonly sortDirection: SortDirection;
  readonly label: string;
}

function sortOption(sortBy: LeadSortField, sortDirection: SortDirection, label: string): SortOption {
  return { value: `${sortBy}:${sortDirection}`, sortBy, sortDirection, label };
}

@Component({
  selector: 'app-leads-page',
  imports: [
    CurrencyPipe,
    DatePipe,
    EmptyState,
    ErrorState,
    FlagBadge,
    LucideAngularModule,
    NgTemplateOutlet,
    PageHeader,
    Pagination,
    PriorityIndicator,
    RouterLink,
    RouterOutlet,
    Select,
    StatusBadge,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './leads-page.html',
})
export class LeadsPage {
  private readonly api = inject(LeadManagementApi);
  private readonly advisorDirectory = inject(AdvisorDirectory);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly now = inject(CLOCK);
  private readonly leadChanges = inject(LeadChanges);

  /** Navigation state for links that open the lead dialog: closing it steps back to this list. */
  protected readonly fromList = FROM_LEADS_LIST;
  protected readonly icons = {
    search: Search, clear: X, filters: SlidersHorizontal, reset: RotateCcw,
    sort: ArrowUpDown, asc: ArrowUp, desc: ArrowDown, noResults: SearchX,
  };
  protected readonly sourceLabels = LEAD_SOURCE_LABELS;
  protected readonly statusFilterOptions: readonly SelectOption<string>[] = [
    { value: '', label: 'All statuses' },
    ...LEAD_STATUSES.map((status) => ({ value: status, label: LEAD_STATUS_LABELS[status] })),
  ];
  protected readonly sourceFilterOptions: readonly SelectOption<string>[] = [
    { value: '', label: 'All sources' },
    ...LEAD_SOURCES.map((source) => ({ value: source, label: LEAD_SOURCE_LABELS[source] })),
  ];
  protected readonly sortOptions: readonly SortOption[] = [
    sortOption('createdAt', 'desc', 'Newest first'),
    sortOption('createdAt', 'asc', 'Oldest first'),
    sortOption('value', 'desc', 'Highest value'),
    sortOption('value', 'asc', 'Lowest value'),
    sortOption('nextFollowUpAt', 'asc', 'Follow-up: soonest'),
    sortOption('nextFollowUpAt', 'desc', 'Follow-up: latest'),
  ];

  /** The URL is the single source of truth for search, filters, sorting and paging. */
  private readonly query$ = this.route.queryParamMap.pipe(
    map(fromQueryParams),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
  );
  protected readonly query = toSignal(this.query$, { requireSync: true });

  protected readonly result = signal<PagedResult<LeadView> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<ApiError | null>(null);

  private readonly reloadAdvisors$ = new Subject<void>();
  protected readonly advisorsState = toSignal(
    this.reloadAdvisors$.pipe(
      startWith(undefined),
      switchMap(() => toLoadState(this.advisorDirectory.advisors())),
    ),
    { initialValue: LOADING },
  );
  /** Advisor filter options; an advisor id from the URL stays selectable even if the list failed to load. */
  protected readonly advisorOptions = computed<Advisor[]>(() => {
    const state = this.advisorsState();
    const advisors = state.status === 'loaded' ? state.data : [];
    const selectedId = this.query().advisorId;
    if (selectedId !== null && !advisors.some((advisor) => advisor.id === selectedId)) {
      return [...advisors, { id: selectedId, fullName: `Advisor ${selectedId}` }];
    }
    return advisors;
  });
  protected readonly advisorFilterOptions = computed<SelectOption<string>[]>(() => [
    { value: '', label: 'All advisors' },
    { value: 'unassigned', label: 'Unassigned' },
    ...this.advisorOptions().map((advisor) => ({ value: advisor.id.toString(), label: advisor.fullName })),
  ]);

  /** What is typed in the search box; it reaches the URL (and the API) after a short pause. */
  protected readonly searchText = signal('');
  /** Mobile only: whether the filter panel is expanded. */
  protected readonly filtersOpen = signal(false);

  protected readonly filtersActive = computed(() => hasActiveFilters(this.query()));
  protected readonly activeFilterCount = computed(() => {
    const query = this.query();
    return [query.status, query.source, query.advisorId ?? (query.unassigned || null), query.overdue || null, query.duplicates || null]
      .filter((value) => value !== null).length;
  });
  protected readonly advisorFilterValue = computed(() => {
    const query = this.query();
    return query.unassigned ? 'unassigned' : (query.advisorId?.toString() ?? '');
  });
  protected readonly description = computed(() => {
    const result = this.result();
    if (!result) {
      return 'All sales leads';
    }
    const leads = result.totalCount === 1 ? 'lead' : 'leads';
    return this.filtersActive() ? `${result.totalCount} matching ${leads}` : `${result.totalCount} ${leads} in total`;
  });
  protected readonly sortValue = computed(() => `${this.query().sortBy}:${this.query().sortDirection}`);
  protected readonly sortLabel = computed(() => this.sortOptions.find((option) => option.value === this.sortValue())?.label ?? '');

  private readonly retry$ = new Subject<void>();
  /** Last search term this page wrote to the URL, to tell our own URL updates from outside ones. */
  private lastSubmittedSearch: string | null = null;

  constructor() {
    // Load leads whenever the query changes, on retry, and after the lead dialog saved a lead.
    // switchMap unsubscribes from the previous request, so a slow older response can never
    // overwrite newer results.
    combineLatest([this.query$, merge(this.retry$, this.leadChanges.saved$).pipe(startWith(undefined))])
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap(([query]) =>
          this.api.getLeads(query).pipe(
            map((result) => ({ result, error: null })),
            catchError((error: unknown) => of({ result: null, error: ApiError.from(error) })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ result, error }) => {
        this.loading.set(false);
        this.error.set(error);
        if (result) {
          this.result.set(result);
          this.correctPageIfOutOfRange(result);
        }
      });

    // Debounced search: wait until typing pauses, then update the URL (and go back to page 1).
    toObservable(this.searchText)
      .pipe(
        map((text) => text.trim()),
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((search) => {
        if (search !== this.query().search.trim()) {
          this.lastSubmittedSearch = search;
          this.updateQuery({ search });
        }
      });

    // Show the URL's search term in the box when it changes from outside (reset, links, navigation),
    // but not when it is our own debounced update arriving while the user keeps typing.
    this.query$.pipe(takeUntilDestroyed()).subscribe((query) => {
      if (query.search !== this.lastSubmittedSearch) {
        this.searchText.set(query.search);
      }
    });
  }

  /** Applies filter changes. Any change of filters, search, sorting or page size starts again at page 1. */
  protected updateQuery(changes: Partial<LeadQuery>): void {
    const next: LeadQuery = { ...this.query(), page: 1, ...changes };
    void this.router.navigate([], { relativeTo: this.route, queryParams: toQueryParams(next), replaceUrl: true });
  }

  protected goToPage(page: number): void {
    this.updateQuery({ page });
  }

  /** "" (All statuses) or an unknown value becomes null, i.e. no filter. */
  protected onStatusChange(value: string): void {
    this.updateQuery({ status: oneOf(value, LEAD_STATUSES) });
  }

  protected onSourceChange(value: string): void {
    this.updateQuery({ source: oneOf(value, LEAD_SOURCES) });
  }

  protected onAdvisorChange(value: string): void {
    if (value === 'unassigned') {
      this.updateQuery({ advisorId: null, unassigned: true });
    } else {
      this.updateQuery({ advisorId: value ? Number(value) : null, unassigned: false });
    }
  }

  protected onSortChange(value: string): void {
    const option = this.sortOptions.find((candidate) => candidate.value === value);
    if (option) {
      this.updateQuery({ sortBy: option.sortBy, sortDirection: option.sortDirection });
    }
  }

  /** Column header click: toggle the direction, or switch to this column with its natural direction. */
  protected toggleSort(field: LeadSortField): void {
    const query = this.query();
    const naturalDirection: SortDirection = field === 'nextFollowUpAt' ? 'asc' : 'desc';
    const sortDirection: SortDirection =
      query.sortBy === field ? (query.sortDirection === 'asc' ? 'desc' : 'asc') : naturalDirection;
    this.updateQuery({ sortBy: field, sortDirection });
  }

  protected ariaSort(field: LeadSortField): 'ascending' | 'descending' | null {
    const query = this.query();
    return query.sortBy === field ? (query.sortDirection === 'asc' ? 'ascending' : 'descending') : null;
  }

  protected clearSearch(): void {
    this.searchText.set('');
  }

  /** Clears search and filters; keeps the chosen sorting and page size. */
  protected resetFilters(): void {
    const { sortBy, sortDirection, pageSize } = this.query();
    this.lastSubmittedSearch = '';
    this.searchText.set('');
    this.updateQuery({ ...DEFAULT_LEAD_QUERY, sortBy, sortDirection, pageSize });
  }

  protected retry(): void {
    this.retry$.next();
  }

  protected retryAdvisors(): void {
    this.reloadAdvisors$.next();
  }

  /** Whole-row click for mouse users; keyboard users use the link in the first cell. */
  protected openFromRow(event: MouseEvent, lead: LeadView): void {
    if (event.target instanceof Element && event.target.closest('a, button')) {
      return;
    }
    void this.router.navigate(['/leads', lead.id], { queryParamsHandling: 'preserve', state: FROM_LEADS_LIST });
  }

  protected relative(iso: string): string {
    return formatRelativeTime(iso, this.now());
  }

  /** A hand-edited URL can point past the last page: jump to the last page that exists. */
  private correctPageIfOutOfRange(result: PagedResult<LeadView>): void {
    if (result.items.length === 0 && result.totalCount > 0 && result.page > result.totalPages) {
      this.goToPage(result.totalPages);
    }
  }
}

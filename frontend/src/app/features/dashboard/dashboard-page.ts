import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BehaviorSubject, forkJoin, map, switchMap } from 'rxjs';
import { CircleCheck, LucideAngularModule } from 'lucide-angular';
import { CLOCK } from '../../core/data/clock';
import { LeadManagementApi } from '../../core/data/lead-management-api';
import { LOADING, toLoadState } from '../../core/data/load-state';
import { DEFAULT_LEAD_QUERY, LeadStatus } from '../../core/models/lead.model';
import { ErrorState } from '../../shared/ui/error-state';
import { PageHeader } from '../../shared/ui/page-header';
import { STATUS_COLORS } from '../../shared/ui/status-badge';
import { formatRelativeTime, percentage } from '../../shared/utils/format';
import { AdvisorPerformanceTable } from '../advisors/advisor-performance-table';

interface Kpi {
  readonly label: string;
  readonly value: string;
  readonly caption: string;
  /** The status colour, for the four status counts. */
  readonly dotClass: string | null;
  readonly queryParams: Record<string, string | boolean>;
  readonly alert: boolean;
}

interface PipelineSegment {
  readonly status: LeadStatus;
  readonly label: string;
  readonly count: number;
  readonly percent: number;
  readonly barClass: string;
}

const OVERDUE_PREVIEW_SIZE = 5;

@Component({
  selector: 'app-dashboard-page',
  imports: [
    AdvisorPerformanceTable,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    ErrorState,
    LucideAngularModule,
    PageHeader,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard-page.html',
})
export class DashboardPage {
  private readonly api = inject(LeadManagementApi);
  private readonly now = inject(CLOCK);
  private readonly reload$ = new BehaviorSubject<void>(undefined);

  protected readonly icons = { done: CircleCheck };
  protected readonly today = this.now();

  /** Every statistic comes from the API (or the mock): nothing is hard-coded. Reloaded on each visit. */
  protected readonly state = toSignal(
    this.reload$.pipe(
      switchMap(() =>
        toLoadState(
          forkJoin({
            stats: this.api.getDashboardStats(),
            performance: this.api.getAdvisorPerformance(),
            overdueLeads: this.api
              .getLeads({
                ...DEFAULT_LEAD_QUERY,
                overdue: true,
                sortBy: 'nextFollowUpAt',
                sortDirection: 'asc',
                pageSize: OVERDUE_PREVIEW_SIZE,
              })
              .pipe(map((page) => page.items)),
          }),
        ),
      ),
    ),
    { initialValue: LOADING },
  );

  protected readonly stats = computed(() => {
    const state = this.state();
    return state.status === 'loaded' ? state.data.stats : null;
  });

  protected readonly kpis = computed<Kpi[]>(() => {
    const stats = this.stats();
    if (!stats) return [];
    const share = (count: number) => `${Math.round(percentage(count, stats.totalLeads))}% of all leads`;
    const overdue = stats.overdueFollowUps > 0;

    const kpis: Kpi[] = [
      { label: 'Total leads', value: `${stats.totalLeads}`, caption: `${stats.unassignedLeads} unassigned`, dotClass: null, queryParams: {}, alert: false },
      { label: 'New', value: `${stats.newLeads}`, caption: share(stats.newLeads), dotClass: STATUS_COLORS.new, queryParams: { status: 'new' }, alert: false },
      { label: 'In progress', value: `${stats.inProgressLeads}`, caption: share(stats.inProgressLeads), dotClass: STATUS_COLORS.in_progress, queryParams: { status: 'in_progress' }, alert: false },
      { label: 'Won', value: `${stats.wonLeads}`, caption: share(stats.wonLeads), dotClass: STATUS_COLORS.won, queryParams: { status: 'won' }, alert: false },
      { label: 'Lost', value: `${stats.lostLeads}`, caption: share(stats.lostLeads), dotClass: STATUS_COLORS.lost, queryParams: { status: 'lost' }, alert: false },
      {
        label: 'Overdue follow-ups',
        value: `${stats.overdueFollowUps}`,
        caption: overdue ? 'Past follow-up date' : 'All follow-ups on time',
        dotClass: null,
        queryParams: { overdue: true },
        alert: overdue,
      },
    ];
    return kpis;
  });

  /** "6 won of 12 closed" */
  protected readonly conversionCaption = computed(() => {
    const stats = this.stats();
    if (!stats) return '';
    const closed = stats.wonLeads + stats.lostLeads;
    return closed === 0 ? 'No closed leads yet' : `${stats.wonLeads} won of ${closed} closed`;
  });

  protected readonly pipeline = computed<PipelineSegment[]>(() => {
    const stats = this.stats();
    if (!stats) return [];
    const segment = (status: LeadStatus, label: string, count: number, barClass: string): PipelineSegment => ({
      status,
      label,
      count,
      percent: percentage(count, stats.totalLeads),
      barClass,
    });
    return [
      segment('new', 'New', stats.newLeads, STATUS_COLORS.new),
      segment('in_progress', 'In progress', stats.inProgressLeads, STATUS_COLORS.in_progress),
      segment('won', 'Won', stats.wonLeads, STATUS_COLORS.won),
      segment('lost', 'Lost', stats.lostLeads, STATUS_COLORS.lost),
    ];
  });

  protected pipelineLabel(segments: readonly PipelineSegment[]): string {
    return segments.map((segment) => `${segment.label} ${segment.count}`).join(', ');
  }

  protected relative(iso: string): string {
    return formatRelativeTime(iso, this.now());
  }

  protected retry(): void {
    this.reload$.next();
  }
}

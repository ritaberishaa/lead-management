import { CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BehaviorSubject, forkJoin, map, switchMap } from 'rxjs';
import { AlarmClock, ChevronRight, CircleCheck, Copy, LucideAngularModule, Plus, UserRoundX } from 'lucide-angular';
import { CLOCK } from '../../core/data/clock';
import { LeadManagementApi } from '../../core/data/lead-management-api';
import { LoadState, toLoadState } from '../../core/data/load-state';
import { AdvisorPerformance } from '../../core/models/advisor.model';
import { DashboardStats } from '../../core/models/dashboard.model';
import { DEFAULT_LEAD_QUERY, LeadStatus, LeadView } from '../../core/models/lead.model';
import { ConversionRing } from '../../shared/ui/conversion-ring';
import { ErrorState } from '../../shared/ui/error-state';
import { PageHeader } from '../../shared/ui/page-header';
import { statusDotClass } from '../../shared/ui/status-badge';
import { formatRelativeTime, percentage } from '../../shared/utils/format';
import { AdvisorPerformanceTable } from '../advisors/advisor-performance-table';

interface DashboardData {
  readonly stats: DashboardStats;
  readonly performance: AdvisorPerformance[];
  /** The most overdue follow-ups (oldest follow-up date first). */
  readonly overdueLeads: LeadView[];
}

interface Kpi {
  readonly label: string;
  readonly value: string;
  readonly caption: string;
  readonly dotClass: string | null;
  readonly queryParams: Record<string, string | boolean> | null;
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
    ConversionRing,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    ErrorState,
    LucideAngularModule,
    NgTemplateOutlet,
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

  protected readonly icons = { plus: Plus, chevron: ChevronRight, overdue: AlarmClock, duplicate: Copy, unassigned: UserRoundX, done: CircleCheck };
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
    { initialValue: { status: 'loading' } as LoadState<DashboardData> },
  );

  protected readonly stats = computed(() => {
    const state = this.state();
    return state.status === 'loaded' ? state.data.stats : null;
  });

  protected readonly kpis = computed<Kpi[]>(() => {
    const stats = this.stats();
    if (!stats) return [];
    const share = (count: number) => `${Math.round(percentage(count, stats.totalLeads))}% of all leads`;
    const closed = stats.wonLeads + stats.lostLeads;

    const kpis: Kpi[] = [
      { label: 'Total leads', value: `${stats.totalLeads}`, caption: `${stats.unassignedLeads} unassigned`, dotClass: null, queryParams: {}, alert: false },
      { label: 'New', value: `${stats.newLeads}`, caption: share(stats.newLeads), dotClass: statusDotClass('new'), queryParams: { status: 'new' }, alert: false },
      { label: 'In progress', value: `${stats.inProgressLeads}`, caption: share(stats.inProgressLeads), dotClass: statusDotClass('in_progress'), queryParams: { status: 'in_progress' }, alert: false },
      { label: 'Won', value: `${stats.wonLeads}`, caption: share(stats.wonLeads), dotClass: statusDotClass('won'), queryParams: { status: 'won' }, alert: false },
      { label: 'Lost', value: `${stats.lostLeads}`, caption: share(stats.lostLeads), dotClass: statusDotClass('lost'), queryParams: { status: 'lost' }, alert: false },
      {
        label: 'Overdue follow-ups',
        value: `${stats.overdueFollowUps}`,
        caption: stats.overdueFollowUps > 0 ? 'Past follow-up date' : 'All follow-ups on time',
        dotClass: null,
        queryParams: { overdue: true },
        alert: stats.overdueFollowUps > 0,
      },
      {
        label: 'Conversion rate',
        value: `${formatPercent(stats.conversionRate)}%`,
        caption: closed === 0 ? 'No closed leads yet' : `${stats.wonLeads} won of ${closed} closed`,
        dotClass: null,
        queryParams: null,
        alert: false,
      },
    ];
    return kpis;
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
      segment('new', 'New', stats.newLeads, 'bg-blue-500'),
      segment('in_progress', 'In progress', stats.inProgressLeads, 'bg-amber-400'),
      segment('won', 'Won', stats.wonLeads, 'bg-emerald-500'),
      segment('lost', 'Lost', stats.lostLeads, 'bg-rose-300'),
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

function formatPercent(value: number): string {
  return Number.isInteger(value) ? `${value}` : value.toFixed(2);
}

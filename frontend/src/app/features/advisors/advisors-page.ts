import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BehaviorSubject, forkJoin, switchMap } from 'rxjs';
import { Info, LucideAngularModule } from 'lucide-angular';
import { LeadManagementApi } from '../../core/data/lead-management-api';
import { LOADING, toLoadState } from '../../core/data/load-state';
import { ErrorState } from '../../shared/ui/error-state';
import { PageHeader } from '../../shared/ui/page-header';
import { AdvisorPerformanceTable } from './advisor-performance-table';

@Component({
  selector: 'app-advisors-page',
  imports: [AdvisorPerformanceTable, ErrorState, LucideAngularModule, PageHeader, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header title="Advisors" description="Results per advisor across their assigned leads." />

    @let s = state();
    @if (s.status === 'error') {
      <div class="card"><app-error-state [error]="s.error" context="advisor performance" (retry)="reload$.next()" /></div>
    } @else {
      <section class="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-stone-200 bg-stone-200 sm:grid-cols-4" aria-label="Team totals">
        @for (total of totals(); track total.label) {
          <div class="bg-white px-4 py-3">
            <p class="text-[12px] text-stone-500">{{ total.label }}</p>
            @if (s.status === 'loading') {
              <div class="skeleton mt-1.5 h-6 w-16"></div>
            } @else {
              <p class="tabular mt-0.5 text-[22px] leading-tight font-semibold text-stone-900">{{ total.value }}</p>
            }
          </div>
        }
      </section>

      <section class="card mt-3" aria-labelledby="performance-title">
        <div class="card-header">
          <h2 id="performance-title" class="card-title">Performance</h2>
          <span class="hidden text-[12px] text-stone-500 sm:inline">Select an advisor to see their leads</span>
        </div>
        @if (s.status === 'loaded') {
          <app-advisor-performance-table [rows]="s.data.performance" />
        } @else {
          <div class="space-y-2.5 px-4 py-3">
            @for (row of [1, 2, 3]; track row) {
              <div class="skeleton h-5 w-full"></div>
            }
          </div>
        }
      </section>

      @if (s.status === 'loaded') {
        <p class="mt-3 flex items-start gap-2 text-[12.5px] leading-relaxed text-stone-500">
          <lucide-icon [img]="infoIcon" [size]="14" class="mt-0.5 text-stone-400" />
          <span>
            Unassigned leads are not attributed to any advisor, so they are excluded from these figures
            ({{ s.data.stats.unassignedLeads }} right now<!---->@if (s.data.stats.unassignedLeads > 0) {: <a routerLink="/leads" [queryParams]="{ unassigned: true }" class="link">assign them</a>}).
            Conversion rate is won ÷ (won + lost).
          </span>
        </p>
      }
    }
  `,
})
export class AdvisorsPage {
  private readonly api = inject(LeadManagementApi);
  private readonly currency = new CurrencyPipe('en-US');

  protected readonly reload$ = new BehaviorSubject<void>(undefined);
  protected readonly infoIcon = Info;

  protected readonly state = toSignal(
    this.reload$.pipe(
      switchMap(() => toLoadState(forkJoin({ performance: this.api.getAdvisorPerformance(), stats: this.api.getDashboardStats() }))),
    ),
    { initialValue: LOADING },
  );

  protected readonly totals = computed<{ label: string; value: string }[]>(() => {
    const state = this.state();
    const rows = state.status === 'loaded' ? state.data.performance : [];
    const assigned = rows.reduce((sum, row) => sum + row.totalLeads, 0);
    const wonValue = rows.reduce((sum, row) => sum + row.wonValue, 0);
    return [
      { label: 'Advisors', value: `${rows.length}` },
      { label: 'Assigned leads', value: `${assigned}` },
      { label: 'Unassigned leads', value: state.status === 'loaded' ? `${state.data.stats.unassignedLeads}` : '' },
      { label: 'Won value', value: this.currency.transform(wonValue, 'EUR', 'symbol', '1.0-2') ?? '' },
    ];
  });
}

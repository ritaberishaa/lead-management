import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdvisorPerformance } from '../../core/models/advisor.model';
import { Avatar } from '../../shared/ui/avatar';

/** Advisor performance: a table on larger screens, a stacked list on phones. */
@Component({
  selector: 'app-advisor-performance-table',
  imports: [Avatar, CurrencyPipe, DecimalPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hidden overflow-x-auto sm:block">
      <table class="w-full text-[13px]">
        <caption class="sr-only">Advisor performance</caption>
        <thead>
          <tr>
            <th scope="col" class="table-th">Advisor</th>
            <th scope="col" class="table-th text-right">Leads</th>
            <th scope="col" class="table-th text-right">Won</th>
            <th scope="col" class="table-th text-right">Lost</th>
            <th scope="col" class="table-th w-[34%]">Conversion</th>
            <th scope="col" class="table-th text-right">Won value</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.advisorId) {
            <tr class="transition-colors hover:bg-zinc-50/70">
              <td class="table-td">
                <a
                  [routerLink]="['/leads']"
                  [queryParams]="{ advisorId: row.advisorId }"
                  class="inline-flex items-center gap-2 font-medium text-zinc-900 hover:text-brand-700"
                  [attr.title]="'View leads of ' + row.advisorName"
                >
                  <app-avatar [name]="row.advisorName" />
                  {{ row.advisorName }}
                </a>
              </td>
              <td class="table-td tabular text-right">{{ row.totalLeads }}</td>
              <td class="table-td tabular text-right text-emerald-700">{{ row.wonLeads }}</td>
              <td class="table-td tabular text-right text-rose-700/90">{{ row.lostLeads }}</td>
              <td class="table-td">
                <div class="flex items-center gap-3">
                  <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100" aria-hidden="true">
                    <div class="h-full rounded-full bg-brand-600" [style.width.%]="row.conversionRate"></div>
                  </div>
                  <span class="tabular w-14 text-right font-medium" [class.text-zinc-500]="row.wonLeads + row.lostLeads === 0">
                    {{ row.conversionRate | number: '1.0-2' }}%
                  </span>
                </div>
              </td>
              <td class="table-td tabular text-right font-medium">{{ row.wonValue | currency: 'EUR' : 'symbol' : '1.0-2' }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    <ul class="divide-y divide-zinc-100 sm:hidden">
      @for (row of rows(); track row.advisorId) {
        <li>
          <a [routerLink]="['/leads']" [queryParams]="{ advisorId: row.advisorId }" class="block px-4 py-3 active:bg-zinc-50">
            <div class="flex items-center justify-between gap-3">
              <span class="flex items-center gap-2 font-medium text-zinc-900">
                <app-avatar [name]="row.advisorName" />
                {{ row.advisorName }}
              </span>
              <span class="tabular font-medium">{{ row.wonValue | currency: 'EUR' : 'symbol' : '1.0-2' }}</span>
            </div>
            <div class="mt-2 flex items-center gap-3 text-[12px] text-zinc-500">
              <span class="tabular">{{ row.totalLeads }} {{ row.totalLeads === 1 ? 'lead' : 'leads' }} · {{ row.wonLeads }} won · {{ row.lostLeads }} lost</span>
              <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100" aria-hidden="true">
                <div class="h-full rounded-full bg-brand-600" [style.width.%]="row.conversionRate"></div>
              </div>
              <span class="tabular font-medium text-zinc-900">{{ row.conversionRate | number: '1.0-2' }}%</span>
            </div>
          </a>
        </li>
      }
    </ul>

    @if (rows().length === 0) {
      <p class="px-4 py-8 text-center text-[13px] text-zinc-500">No advisors yet.</p>
    }
  `,
})
export class AdvisorPerformanceTable {
  readonly rows = input.required<readonly AdvisorPerformance[]>();
}

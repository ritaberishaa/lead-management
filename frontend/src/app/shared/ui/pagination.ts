import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ChevronLeft, ChevronRight, LucideAngularModule } from 'lucide-angular';
import { PAGE_SIZE_OPTIONS } from '../../core/models/lead.model';

@Component({
  selector: 'app-pagination',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px] text-zinc-600' },
  template: `
    <p class="tabular" aria-live="polite">
      @if (totalCount() === 0) {
        No results
      } @else {
        Showing <span class="font-medium text-zinc-900">{{ firstItem() }}–{{ lastItem() }}</span> of
        <span class="font-medium text-zinc-900">{{ totalCount() }}</span>
      }
    </p>

    <div class="flex items-center gap-3">
      <label class="hidden items-center gap-2 sm:flex">
        <span>Rows</span>
        <select
          #rows
          class="input input-sm w-[72px]"
          (change)="pageSizeChange.emit(+rows.value)"
          aria-label="Rows per page"
        >
          @for (size of pageSizes; track size) {
            <option [value]="size" [selected]="size === pageSize()">{{ size }}</option>
          }
        </select>
      </label>

      <span class="tabular whitespace-nowrap">Page {{ displayPage() }} of {{ totalPages() }}</span>

      <div class="flex gap-1">
        <button
          type="button"
          class="btn btn-secondary btn-icon"
          [disabled]="page() <= 1"
          (click)="pageChange.emit(page() - 1)"
          aria-label="Previous page"
        >
          <lucide-icon [img]="icons.previous" [size]="16" />
        </button>
        <button
          type="button"
          class="btn btn-secondary btn-icon"
          [disabled]="page() >= totalPages()"
          (click)="pageChange.emit(page() + 1)"
          aria-label="Next page"
        >
          <lucide-icon [img]="icons.next" [size]="16" />
        </button>
      </div>
    </div>
  `,
})
export class Pagination {
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly totalCount = input.required<number>();
  readonly totalPages = input.required<number>();

  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();

  protected readonly icons = { previous: ChevronLeft, next: ChevronRight };
  protected readonly pageSizes = PAGE_SIZE_OPTIONS;

  protected readonly firstItem = computed(() => Math.min((this.page() - 1) * this.pageSize() + 1, this.totalCount()));
  protected readonly lastItem = computed(() => Math.min(this.page() * this.pageSize(), this.totalCount()));
  protected readonly displayPage = computed(() => (this.totalPages() === 0 ? 0 : this.page()));
}

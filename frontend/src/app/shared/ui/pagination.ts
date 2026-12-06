import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ChevronLeft, ChevronRight, LucideAngularModule } from 'lucide-angular';
import { PAGE_SIZE_OPTIONS } from '../../core/models/lead.model';
import { Select, SelectOption } from './select';

@Component({
  selector: 'app-pagination',
  imports: [LucideAngularModule, Select],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-[12.5px] text-stone-500 sm:px-4' },
  template: `
    <p class="tabular" aria-live="polite">
      @if (totalCount() === 0) {
        No results
      } @else {
        Showing <span class="font-medium text-stone-900">{{ firstItem() }}–{{ lastItem() }}</span> of
        <span class="font-medium text-stone-900">{{ totalCount() }}</span>
      }
    </p>

    <div class="flex items-center gap-3">
      <div class="hidden items-center gap-2 sm:flex">
        <span aria-hidden="true">Rows</span>
        <app-select size="xs" label="Rows per page" class="w-16" [options]="pageSizes" [value]="pageSize()" (valueChange)="onPageSize($event)" />
      </div>

      <span class="tabular whitespace-nowrap">Page {{ displayPage() }} of {{ totalPages() }}</span>

      <div class="flex gap-1">
        <button
          type="button"
          class="btn btn-secondary btn-icon size-7"
          [disabled]="page() <= 1"
          (click)="pageChange.emit(page() - 1)"
          aria-label="Previous page"
        >
          <lucide-icon [img]="icons.previous" [size]="16" />
        </button>
        <button
          type="button"
          class="btn btn-secondary btn-icon size-7"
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
  protected readonly pageSizes: readonly SelectOption<number>[] = PAGE_SIZE_OPTIONS.map((size) => ({ value: size, label: `${size}` }));

  protected readonly firstItem = computed(() => Math.min((this.page() - 1) * this.pageSize() + 1, this.totalCount()));
  protected readonly lastItem = computed(() => Math.min(this.page() * this.pageSize(), this.totalCount()));
  protected readonly displayPage = computed(() => (this.totalPages() === 0 ? 0 : this.page()));

  protected onPageSize(size: number | null): void {
    if (size !== null) {
      this.pageSizeChange.emit(size);
    }
  }
}

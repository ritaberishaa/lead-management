import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2' },
  template: `
    <div class="min-w-0">
      <h1 class="truncate text-[18px] font-semibold tracking-tight text-stone-900">{{ title() }}</h1>
      @if (description()) {
        <p class="mt-0.5 text-[13px] text-stone-500">{{ description() }}</p>
      }
    </div>
    <div class="flex shrink-0 items-center gap-2 empty:hidden">
      <ng-content />
    </div>
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
}

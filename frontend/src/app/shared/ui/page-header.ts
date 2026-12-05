import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between' },
  template: `
    <div class="min-w-0">
      <ng-content select="[breadcrumb]" />
      <h1 class="truncate text-xl font-semibold tracking-tight text-zinc-900">{{ title() }}</h1>
      @if (description()) {
        <p class="mt-1 text-[13px] text-zinc-500">{{ description() }}</p>
      }
    </div>
    <div class="flex shrink-0 items-center gap-2">
      <ng-content />
    </div>
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
}

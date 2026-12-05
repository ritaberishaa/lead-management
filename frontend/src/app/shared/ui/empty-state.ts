import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Inbox, LucideAngularModule, LucideIconData } from 'lucide-angular';

@Component({
  selector: 'app-empty-state',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col items-center justify-center px-6 py-14 text-center' },
  template: `
    <span class="mb-3 inline-flex size-10 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500">
      <lucide-icon [img]="icon()" [size]="20" />
    </span>
    <p class="text-[14px] font-medium text-zinc-900">{{ title() }}</p>
    @if (description()) {
      <p class="mt-1 max-w-sm text-[13px] text-zinc-500">{{ description() }}</p>
    }
    <div class="mt-4 flex gap-2 empty:hidden"><ng-content /></div>
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  readonly icon = input<LucideIconData>(Inbox);
}

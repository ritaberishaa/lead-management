import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Inbox, LucideAngularModule, LucideIconData } from 'lucide-angular';

@Component({
  selector: 'app-empty-state',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col items-center justify-center px-6 py-10 text-center' },
  template: `
    <lucide-icon [img]="icon()" [size]="22" class="mb-2 text-stone-400" />
    <p class="text-[14px] font-medium text-stone-900">{{ title() }}</p>
    @if (description()) {
      <p class="mt-1 max-w-sm text-[13px] text-stone-500">{{ description() }}</p>
    }
    <div class="mt-3 flex gap-2 empty:hidden"><ng-content /></div>
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
  readonly icon = input<LucideIconData>(Inbox);
}

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { initials } from '../utils/format';

@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="inline-flex shrink-0 items-center justify-center rounded-full bg-zinc-100 font-semibold text-zinc-600 ring-1 ring-zinc-200/70"
      [class]="size() === 'sm' ? 'size-6 text-[10px]' : 'size-8 text-[11.5px]'"
      aria-hidden="true"
      >{{ letters() }}</span
    >
  `,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input<'sm' | 'md'>('sm');

  protected readonly letters = computed(() => initials(this.name()));
}

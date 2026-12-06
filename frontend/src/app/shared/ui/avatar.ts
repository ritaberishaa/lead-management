import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { initials } from '../utils/format';

@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-stone-100 text-[10px] font-semibold text-stone-600"
      aria-hidden="true"
      >{{ letters() }}</span
    >
  `,
})
export class Avatar {
  readonly name = input.required<string>();

  protected readonly letters = computed(() => initials(this.name()));
}

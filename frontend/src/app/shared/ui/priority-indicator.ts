import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LEAD_PRIORITY_LABELS, LeadPriority } from '../../core/models/lead.model';

const FILLED_BARS: Readonly<Record<LeadPriority, number>> = { low: 1, medium: 2, high: 3 };

/** Signal-bars glyph + label. Distinguished by bar count first, colour second (high is orange). */
@Component({
  selector: 'app-priority-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="inline-flex items-center gap-1.5 text-[13px]" [class]="textClass()">
      <span class="flex h-3 items-end gap-[2px]" aria-hidden="true">
        @for (bar of bars; track bar) {
          <span
            class="w-[3px] rounded-[1px]"
            [style.height.px]="4 + bar * 3"
            [class]="bar < filled() ? filledBarClass() : 'bg-zinc-200'"
          ></span>
        }
      </span>
      {{ label() }}
    </span>
  `,
})
export class PriorityIndicator {
  readonly priority = input.required<LeadPriority>();

  protected readonly bars = [0, 1, 2];
  protected readonly filled = computed(() => FILLED_BARS[this.priority()]);
  protected readonly label = computed(() => LEAD_PRIORITY_LABELS[this.priority()]);
  protected readonly filledBarClass = computed(() => (this.priority() === 'high' ? 'bg-orange-600' : 'bg-zinc-600'));
  protected readonly textClass = computed(() =>
    this.priority() === 'high' ? 'font-medium text-orange-700' : this.priority() === 'medium' ? 'text-zinc-700' : 'text-zinc-500',
  );
}

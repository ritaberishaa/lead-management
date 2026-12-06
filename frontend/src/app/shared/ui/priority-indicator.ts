import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LEAD_PRIORITY_LABELS, LeadPriority } from '../../core/models/lead.model';

/** The priority as plain text; only High stands out (clay, medium weight). */
@Component({
  selector: 'app-priority-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="textClass()">{{ label() }}</span>`,
})
export class PriorityIndicator {
  readonly priority = input.required<LeadPriority>();

  protected readonly label = computed(() => LEAD_PRIORITY_LABELS[this.priority()]);
  protected readonly textClass = computed(() =>
    this.priority() === 'high' ? 'font-medium text-clay-700' : this.priority() === 'medium' ? 'text-stone-700' : 'text-stone-500',
  );
}

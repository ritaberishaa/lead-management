import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LEAD_STATUS_LABELS, LeadStatus } from '../../core/models/lead.model';

/** Background classes of the status colours (earth tones), also used by the dashboard's bars. */
export const STATUS_COLORS: Readonly<Record<LeadStatus, string>> = {
  new: 'bg-status-new',
  in_progress: 'bg-status-progress',
  won: 'bg-status-won',
  lost: 'bg-status-lost',
};

/** A coloured dot and the status name: quiet enough for every row of a table. */
@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="inline-flex items-center gap-1.5 whitespace-nowrap text-stone-700">
      <span class="size-2 rounded-full" [class]="dotClass()" aria-hidden="true"></span>
      {{ label() }}
    </span>
  `,
})
export class StatusBadge {
  readonly status = input.required<LeadStatus>();

  protected readonly dotClass = computed(() => STATUS_COLORS[this.status()]);
  protected readonly label = computed(() => LEAD_STATUS_LABELS[this.status()]);
}

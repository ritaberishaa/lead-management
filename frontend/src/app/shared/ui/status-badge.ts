import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LEAD_STATUS_LABELS, LeadStatus } from '../../core/models/lead.model';

const STATUS_STYLES: Readonly<Record<LeadStatus, { badge: string; dot: string }>> = {
  new: { badge: 'bg-blue-50 text-blue-700 ring-blue-600/15', dot: 'bg-blue-500' },
  in_progress: { badge: 'bg-amber-50 text-amber-800 ring-amber-600/20', dot: 'bg-amber-500' },
  won: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500' },
  lost: { badge: 'bg-rose-50/70 text-rose-700/90 ring-rose-600/15', dot: 'bg-rose-400' },
};

export function statusDotClass(status: LeadStatus): string {
  return STATUS_STYLES[status].dot;
}

@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="badge" [class]="style().badge">
      <span class="size-1.5 rounded-full" [class]="style().dot" aria-hidden="true"></span>
      {{ label() }}
    </span>
  `,
})
export class StatusBadge {
  readonly status = input.required<LeadStatus>();

  protected readonly style = computed(() => STATUS_STYLES[this.status()]);
  protected readonly label = computed(() => LEAD_STATUS_LABELS[this.status()]);
}

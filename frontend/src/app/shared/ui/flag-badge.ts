import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Copy, AlarmClock, LucideAngularModule } from 'lucide-angular';

export type LeadFlag = 'overdue' | 'duplicate';

/** The two warning badges, with the exact labels from the assignment. */
@Component({
  selector: 'app-flag-badge',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="badge" [class]="config().classes" [attr.title]="config().title">
      <lucide-icon [img]="config().icon" [size]="12" [strokeWidth]="2.25" />
      {{ config().label }}
    </span>
  `,
})
export class FlagBadge {
  readonly flag = input.required<LeadFlag>();

  protected readonly config = computed(() =>
    this.flag() === 'overdue'
      ? {
          label: 'Follow-up overdue',
          title: 'The follow-up date has passed and the lead is still open.',
          icon: AlarmClock,
          classes: 'bg-red-50 text-red-700 ring-red-600/20',
        }
      : {
          label: 'Possible duplicate',
          title: 'Another lead has the same email address or phone number.',
          icon: Copy,
          classes: 'bg-violet-50 text-violet-700 ring-violet-600/20',
        },
  );
}

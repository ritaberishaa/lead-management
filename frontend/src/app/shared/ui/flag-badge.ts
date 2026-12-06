import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type LeadFlag = 'overdue' | 'duplicate';

/** The two warning tags, with the exact labels from the assignment. */
@Component({
  selector: 'app-flag-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="tag" [class]="config().classes" [attr.title]="config().title">{{ config().label }}</span>`,
})
export class FlagBadge {
  readonly flag = input.required<LeadFlag>();

  protected readonly config = computed(() =>
    this.flag() === 'overdue'
      ? {
          label: 'Follow-up overdue',
          title: 'The follow-up date has passed and the lead is still open.',
          classes: 'bg-red-50 text-red-700',
        }
      : {
          label: 'Possible duplicate',
          title: 'Another lead has the same email address or phone number.',
          classes: 'bg-stone-100 text-stone-700',
        },
  );
}

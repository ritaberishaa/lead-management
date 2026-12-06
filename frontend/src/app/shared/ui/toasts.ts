import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { CircleAlert, CircleCheck, Info, LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../core/notifications/toast.service';

@Component({
  selector: 'app-toasts',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'pointer-events-none fixed inset-x-0 z-50 flex flex-col items-center gap-2 px-3 md:inset-x-auto md:right-5 md:items-end',
    // The page's copy hides while a modal dialog shows its own copy, which sits above the dialog's buttons.
    '[class]': "placement() === 'page' ? 'page-toasts bottom-4' : 'bottom-20'",
    'aria-live': 'polite',
    role: 'status',
  },
  template: `
    @for (toast of toasts.toasts(); track toast.id) {
      <div class="pointer-events-auto flex w-full max-w-sm animate-toast-in items-start gap-2.5 rounded-lg border border-stone-200 bg-white py-2.5 pr-2 pl-3 shadow-pop">
        @switch (toast.kind) {
          @case ('success') {
            <lucide-icon [img]="icons.success" [size]="16" class="mt-px text-status-won" />
          }
          @case ('error') {
            <lucide-icon [img]="icons.error" [size]="16" class="mt-px text-red-600" />
          }
          @default {
            <lucide-icon [img]="icons.info" [size]="16" class="mt-px text-stone-500" />
          }
        }
        <div class="min-w-0 flex-1">
          <p class="text-[13px] font-medium text-stone-900">{{ toast.title }}</p>
          @if (toast.message) {
            <p class="mt-0.5 text-[12.5px] text-stone-500">{{ toast.message }}</p>
          }
        </div>
        <button type="button" class="btn btn-ghost btn-icon -my-1 size-6" (click)="toasts.dismiss(toast.id)" aria-label="Dismiss notification">
          <lucide-icon [img]="icons.close" [size]="14" />
        </button>
      </div>
    }
  `,
})
export class Toasts {
  /** 'dialog': the copy inside a modal dialog, where the page's copy cannot be seen or announced. */
  readonly placement = input<'page' | 'dialog'>('page');

  protected readonly toasts = inject(ToastService);
  protected readonly icons = { success: CircleCheck, error: CircleAlert, info: Info, close: X };
}

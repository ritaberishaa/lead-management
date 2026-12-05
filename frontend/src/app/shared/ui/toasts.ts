import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CircleAlert, CircleCheck, Info, LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../core/notifications/toast.service';

@Component({
  selector: 'app-toasts',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:inset-x-auto md:right-6 md:bottom-6 md:items-end',
    'aria-live': 'polite',
    role: 'status',
  },
  template: `
    @for (toast of toasts.toasts(); track toast.id) {
      <div class="pointer-events-auto flex w-full max-w-sm animate-toast-in items-start gap-3 rounded-lg border border-zinc-200 bg-white p-3 shadow-pop">
        @switch (toast.kind) {
          @case ('success') {
            <lucide-icon [img]="icons.success" [size]="18" class="mt-px text-emerald-600" />
          }
          @case ('error') {
            <lucide-icon [img]="icons.error" [size]="18" class="mt-px text-rose-600" />
          }
          @default {
            <lucide-icon [img]="icons.info" [size]="18" class="mt-px text-zinc-500" />
          }
        }
        <div class="min-w-0 flex-1">
          <p class="text-[13px] font-medium text-zinc-900">{{ toast.title }}</p>
          @if (toast.message) {
            <p class="mt-0.5 text-[12.5px] text-zinc-500">{{ toast.message }}</p>
          }
        </div>
        <button type="button" class="btn btn-ghost btn-icon -my-1 -mr-1 size-7" (click)="toasts.dismiss(toast.id)" aria-label="Dismiss notification">
          <lucide-icon [img]="icons.close" [size]="14" />
        </button>
      </div>
    }
  `,
})
export class Toasts {
  protected readonly toasts = inject(ToastService);
  protected readonly icons = { success: CircleCheck, error: CircleAlert, info: Info, close: X };
}

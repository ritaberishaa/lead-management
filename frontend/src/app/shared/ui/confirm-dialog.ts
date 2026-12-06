import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, inject, viewChild } from '@angular/core';
import { ConfirmOptions, ConfirmService } from '../../core/notifications/confirm.service';

/**
 * The modal for ConfirmService questions. The buttons sit in a <form method="dialog">, so the browser
 * closes the dialog with the button's value; Escape closes it with an empty value (= cancel). Closing
 * (rather than removing) the dialog lets the browser return focus to where it was before.
 */
@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (confirm.request(); as request) {
      <dialog
        #dialog
        class="modal max-w-[400px]"
        role="alertdialog"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        (close)="onClose(dialog)"
      >
        <div class="px-5 pt-4 pb-4">
          <h2 id="confirm-title" class="text-[14px] font-semibold text-stone-900">{{ request.title }}</h2>
          <p id="confirm-message" class="mt-1 text-[13px] leading-relaxed text-stone-600">{{ request.message }}</p>
        </div>
        <form method="dialog" class="flex justify-end gap-2 border-t border-stone-100 bg-stone-50 px-5 py-3">
          <!-- The safe choice has focus first, so Enter never throws work away by accident. -->
          <button type="submit" value="cancel" class="btn btn-secondary" autofocus>{{ request.cancelLabel }}</button>
          <button type="submit" value="confirm" class="btn" [class]="request.tone === 'danger' ? 'btn-danger' : 'btn-primary'">
            {{ request.confirmLabel }}
          </button>
        </form>
      </dialog>
    }
  `,
})
export class ConfirmDialog {
  protected readonly confirm = inject(ConfirmService);

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  /** The question the dialog was last opened for. */
  private shown: ConfirmOptions | null = null;

  constructor() {
    // A question renders the <dialog>; once it is in the page, open it as a modal. A newer question
    // can arrive while the element of the previous one is still there: it opens again for that one.
    afterRenderEffect(() => {
      const request = this.confirm.request();
      const dialog = this.dialog()?.nativeElement;
      if (request && dialog && (request !== this.shown || !dialog.open)) {
        this.shown = request;
        dialog.returnValue = '';
        if (!dialog.open) {
          dialog.showModal();
        }
      }
    });
  }

  /**
   * The browser fires "close" a moment after the dialog closed. By then a newer question may already
   * be on screen (e.g. "Keep editing", then at once the back button): that late event must not
   * answer the newer question.
   */
  protected onClose(dialog: HTMLDialogElement): void {
    if (dialog.open || this.shown !== this.confirm.request()) {
      return;
    }
    this.shown = null;
    this.confirm.answer(dialog.returnValue === 'confirm');
  }
}

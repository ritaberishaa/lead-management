import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmOptions, ConfirmService } from '../../../core/notifications/confirm.service';

export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

export const DISCARD_CHANGES_QUESTION: ConfirmOptions = {
  title: 'Discard unsaved changes?',
  message: 'You have edited this lead but not saved it. If you leave now, your changes are lost.',
  confirmLabel: 'Discard changes',
  cancelLabel: 'Keep editing',
  tone: 'danger',
};

/** Asks before leaving a form with unsaved edits (links, the back button, closing the lead dialog). */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) =>
  !component.hasUnsavedChanges() || inject(ConfirmService).ask(DISCARD_CHANGES_QUESTION);

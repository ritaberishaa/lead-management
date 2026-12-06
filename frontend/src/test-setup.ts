/**
 * jsdom has no modal dialogs (https://github.com/jsdom/jsdom/issues/3294). These stand-ins only open
 * and close the element, which is all the component tests need; real browsers are covered by the
 * Playwright tests.
 */
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  if (this.open) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  }
};

/* jsdom has no popovers either; the dropdown list (app-select) only needs them to open and close. */
HTMLElement.prototype.showPopover ??= function (this: HTMLElement) {
  this.toggleAttribute('data-popover-open', true);
};
HTMLElement.prototype.hidePopover ??= function (this: HTMLElement) {
  this.toggleAttribute('data-popover-open', false);
};

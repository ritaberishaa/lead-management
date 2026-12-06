import { TestBed } from '@angular/core/testing';
import { ConfirmOptions, ConfirmService } from '../../core/notifications/confirm.service';
import { ConfirmDialog } from './confirm-dialog';

const question = (title: string): ConfirmOptions => ({
  title,
  message: 'Message',
  confirmLabel: 'Yes',
  cancelLabel: 'No',
  tone: 'default',
});

describe('ConfirmDialog', () => {
  const setUp = async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    const service = TestBed.inject(ConfirmService);
    const render = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const dialog = () => fixture.nativeElement.querySelector('dialog') as HTMLDialogElement | null;
    await render();
    return { service, render, dialog };
  };

  it('opens for a question and answers with the button the dialog was closed with', async () => {
    const { service, render, dialog } = await setUp();
    const answer = service.ask(question('Discard?'));
    await render();
    expect(dialog()!.open).toBe(true);
    expect(dialog()!.textContent).toContain('Discard?');

    dialog()!.returnValue = 'confirm';
    dialog()!.close();
    await render();

    expect(await answer).toBe(true);
    expect(dialog()).toBeNull();
  });

  it('does not let the late close event of an earlier question answer a newer one', async () => {
    const { service, render, dialog } = await setUp();
    const first = service.ask(question('First'));
    await render();

    // The user answers the first question: the dialog closes, but its "close" event comes a moment later...
    const element = dialog()!;
    element.open = false;
    // ...and before it arrives, a second question is asked (e.g. by the back button).
    const second = service.ask(question('Second'));
    await render();
    element.dispatchEvent(new Event('close'));
    await render();

    expect(await first).toBe(false);
    expect(service.request()?.title).toBe('Second');
    expect(dialog()!.open).toBe(true);

    let secondAnswer: boolean | null = null;
    void second.then((value) => (secondAnswer = value));
    await render();
    expect(secondAnswer).toBeNull(); // still waiting for the user
  });

  it('tells two questions apart even when they are asked with the same options', async () => {
    const { service, render, dialog } = await setUp();
    const options = question('Discard?'); // e.g. Escape, then the route guard on the back button
    const first = service.ask(options);
    await render();

    const element = dialog()!;
    element.open = false;
    const second = service.ask(options);
    element.dispatchEvent(new Event('close')); // the late close event of the first question
    await render();

    expect(await first).toBe(false);
    expect(dialog()!.open).toBe(true);
    let secondAnswer: boolean | null = null;
    void second.then((value) => (secondAnswer = value));
    await render();
    expect(secondAnswer).toBeNull();
  });
});

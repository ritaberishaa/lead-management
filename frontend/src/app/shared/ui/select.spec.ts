import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Select, SelectOption } from './select';

const STATUSES: SelectOption<string>[] = [
  { value: 'new', label: 'New', disabled: true },
  { value: 'in_progress', label: 'In progress' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

@Component({
  imports: [ReactiveFormsModule, Select],
  template: `
    <div (keydown)="escapesSeen = escapesSeen + ($event.key === 'Escape' ? 1 : 0)">
      <fieldset [disabled]="locked()">
        <app-select inputId="status" label="Status" [formControl]="status" [options]="options" placeholder="Pick one" />
      </fieldset>
    </div>
  `,
})
class Host {
  readonly status = new FormControl<string | null>('lost');
  readonly options = STATUSES;
  readonly locked = signal(false);
  escapesSeen = 0;
}

describe('Select', () => {
  const setUp = async () => {
    const fixture = TestBed.createComponent(Host);
    const render = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
    };
    await render();
    const button = fixture.nativeElement.querySelector('#status') as HTMLButtonElement;
    const list = () => document.getElementById(button.getAttribute('aria-controls')!)!;
    const option = (label: string) =>
      [...list().querySelectorAll<HTMLElement>('[role="option"]')].find((element) => element.textContent!.trim() === label)!;
    const key = async (name: string) => {
      button.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
      await render();
    };
    return { fixture, host: fixture.componentInstance, render, button, list, option, key };
  };

  it('shows the form value and writes the option the user clicks back to the form', async () => {
    const { host, render, button, option } = await setUp();
    expect(button.textContent!.trim()).toBe('Lost');
    expect(button.getAttribute('role')).toBe('combobox');

    button.click();
    await render();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(option('Lost').getAttribute('aria-selected')).toBe('true');

    option('Won').click();
    await render();
    expect(host.status.value).toBe('won');
    expect(button.textContent!.trim()).toBe('Won');
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('shows the placeholder when the value matches no option', async () => {
    const { host, render, button } = await setUp();
    host.status.setValue(null);
    await render();
    expect(button.textContent!.trim()).toBe('Pick one');
  });

  it('ignores a click on a disabled option and skips it with the arrow keys', async () => {
    const { host, render, button, option, key } = await setUp();
    button.click();
    await render();
    option('New').click();
    await render();
    expect(host.status.value).toBe('lost');

    await key('Home'); // the first option that can be chosen: In progress, not New
    expect(button.getAttribute('aria-activedescendant')).toBe(option('In progress').id);
    await key('ArrowUp');
    expect(button.getAttribute('aria-activedescendant')).toBe(option('In progress').id);
    await key('ArrowDown');
    await key('Enter');
    expect(host.status.value).toBe('won');
  });

  it('closes only its own list on Escape; with the list closed, Escape is left to the page (e.g. a dialog)', async () => {
    const { host, render, button, key } = await setUp();
    button.click();
    await render();

    await key('Escape');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(host.escapesSeen).toBe(0);

    await key('Escape');
    expect(host.escapesSeen).toBe(1);
  });

  it('does not open inside a disabled fieldset, and marks the control touched when it loses focus', async () => {
    const { host, render, button } = await setUp();
    host.locked.set(true);
    await render();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await render();
    expect(button.getAttribute('aria-expanded')).toBe('false');

    host.locked.set(false);
    await render();
    button.dispatchEvent(new FocusEvent('blur'));
    expect(host.status.touched).toBe(true);
  });
});

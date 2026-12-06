import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  booleanAttribute,
  computed,
  forwardRef,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Check, ChevronDown, LucideAngularModule } from 'lucide-angular';

export interface SelectOption<T> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
}

let nextId = 0;

/**
 * A dropdown that looks and works the same in every browser. The menu of a native <select> is drawn
 * by the operating system: it ignores the app's design, and Safari closed it again at once inside the
 * lead dialog.
 *
 * Accessible as a "select-only combobox" (WAI-ARIA Authoring Practices): focus stays on the button,
 * which points at the highlighted option with aria-activedescendant. The list is a popover, so it is
 * drawn above everything, and a scrolling dialog cannot cut it off.
 * Use it with reactive forms (formControlName) or with [value] and (valueChange).
 */
@Component({
  selector: 'app-select',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Select), multi: true }],
  host: { class: 'block' },
  template: `
    <button
      #trigger
      type="button"
      role="combobox"
      class="input flex items-center gap-2 pr-2 text-left"
      [class]="sizeClass()"
      [id]="inputId()"
      aria-haspopup="listbox"
      [attr.aria-label]="label()"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="listId"
      [attr.aria-activedescendant]="open() && active() >= 0 ? optionId(active()) : null"
      [attr.aria-invalid]="invalid() ? 'true' : null"
      [attr.aria-describedby]="describedBy()"
      [disabled]="disabled()"
      (mousedown)="$event.preventDefault()"
      (click)="toggle()"
      (keydown)="onKeydown($event)"
      (keyup.space)="$event.preventDefault()"
      (blur)="onBlur()"
    >
      <span class="grid min-w-0 flex-1">
        <!-- Invisible copies of every label keep the button as wide as the longest one. They are CSS
             content, so they are not part of the button's text. -->
        @for (option of options(); track $index) {
          <span class="invisible col-start-1 row-start-1 h-0 truncate after:content-[attr(data-label)]" [attr.data-label]="option.label" aria-hidden="true"></span>
        }
        <span class="col-start-1 row-start-1 truncate" [class.text-stone-500]="selectedIndex() < 0">{{ selected()?.label ?? placeholder() }}</span>
      </span>
      <lucide-icon [img]="icons.chevron" [size]="14" class="text-stone-500" />
    </button>

    <div
      #list
      popover="manual"
      role="listbox"
      [id]="listId"
      [attr.aria-label]="label()"
      class="fixed inset-auto m-0 max-h-72 overflow-y-auto overscroll-contain rounded-md border border-stone-200 bg-white p-1 text-[13px] text-stone-800 shadow-pop"
      (mousedown)="$event.preventDefault()"
    >
      @for (option of options(); track $index) {
        <div
          role="option"
          [id]="optionId($index)"
          class="flex h-8 items-center gap-2 rounded px-2 whitespace-nowrap"
          [class]="option.disabled ? 'cursor-default text-stone-400' : 'cursor-pointer'"
          [class.bg-stone-100]="$index === active()"
          [class.font-medium]="$index === selectedIndex()"
          [attr.aria-selected]="$index === selectedIndex()"
          [attr.aria-disabled]="option.disabled ? 'true' : null"
          (mousemove)="highlight($index)"
          (click)="choose($index)"
        >
          <span class="flex-1">{{ option.label }}</span>
          <lucide-icon [img]="icons.check" [size]="14" class="text-clay-600" [class.invisible]="$index !== selectedIndex()" />
        </div>
      }
    </div>
  `,
})
export class Select<T> implements ControlValueAccessor {
  readonly options = input.required<readonly SelectOption<T>[]>();
  /** The field's name, e.g. "Status". It names the button and the list for assistive technology. */
  readonly label = input.required<string>();
  readonly value = model<T | null>(null);
  /** Id of the button, for a <label for="…">. */
  readonly inputId = input(`select-${nextId}`);
  readonly placeholder = input('Select…');
  readonly size = input<'md' | 'sm' | 'xs'>('md');
  readonly invalid = input(false, { transform: booleanAttribute });
  readonly describedBy = input<string | null>(null);

  protected readonly icons = { chevron: ChevronDown, check: Check };
  protected readonly listId = `select-list-${nextId++}`;
  protected readonly open = signal(false);
  /** The highlighted option while the list is open (keyboard or mouse). */
  protected readonly active = signal(-1);
  protected readonly disabled = signal(false);

  protected readonly selectedIndex = computed(() => this.options().findIndex((option) => Object.is(option.value, this.value())));
  protected readonly selected = computed<SelectOption<T> | null>(() => this.options()[this.selectedIndex()] ?? null);
  protected readonly sizeClass = computed(() => ({ md: '', sm: 'input-sm', xs: 'input-sm h-7 pl-2' })[this.size()]);

  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private onChange: (value: T | null) => void = () => {};
  private onTouched: () => void = () => {};
  private typed = '';
  private typedAt = 0;

  /** While the list is open it follows the button when the page or the dialog scrolls. */
  private readonly reposition = (event: Event) => {
    if (event.target !== this.list().nativeElement) {
      this.position();
    }
  };

  constructor() {
    inject(DestroyRef).onDestroy(() => this.removeListeners());
  }

  protected optionId(index: number): string {
    return `${this.listId}-${index}`;
  }

  protected toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.show(this.selectedIndex());
    }
  }

  protected highlight(index: number): void {
    if (!this.options()[index]?.disabled) {
      this.active.set(index);
    }
  }

  protected choose(index: number): void {
    const option = this.options()[index];
    if (!option || option.disabled) {
      return;
    }
    this.close();
    if (!Object.is(option.value, this.value())) {
      this.value.set(option.value);
      this.onChange(option.value);
    }
  }

  protected onBlur(): void {
    this.close();
    this.onTouched();
  }

  protected onKeydown(event: KeyboardEvent): void {
    const open = this.open();
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        if (!open) {
          this.show(this.selectedIndex());
        } else {
          this.move(event.key === 'ArrowDown' ? 1 : -1);
        }
        return;
      case 'Home':
      case 'End':
        event.preventDefault();
        this.show(this.selectedIndex());
        this.setActive(event.key === 'Home' ? this.nextEnabled(-1, 1) : this.nextEnabled(this.options().length, -1));
        return;
      case 'Enter':
      case ' ':
        event.preventDefault(); // no click from the key: it would open the list again
        if (open) {
          this.choose(this.active());
        } else {
          this.show(this.selectedIndex());
        }
        return;
      case 'Escape':
        if (open) {
          // Close only the list; the dialog around it must not see this Escape.
          event.preventDefault();
          event.stopPropagation();
          this.close();
        }
        return;
      case 'Tab':
        this.close();
        return;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          this.typeAhead(event.key);
        }
    }
  }

  // ControlValueAccessor
  writeValue(value: T | null): void {
    this.value.set(value);
  }
  registerOnChange(fn: (value: T | null) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
    this.close();
  }

  private show(activeIndex: number): void {
    const trigger = this.trigger().nativeElement;
    if (trigger.matches(':disabled')) {
      return; // also when a disabled <fieldset> disables it
    }
    trigger.focus(); // Safari does not focus a button on click, and the keys must reach this one
    if (!this.open()) {
      this.list().nativeElement.showPopover();
      this.open.set(true);
      addEventListener('scroll', this.reposition, { capture: true, passive: true });
      addEventListener('resize', this.reposition, { passive: true });
    }
    this.setActive(activeIndex >= 0 && !this.options()[activeIndex]?.disabled ? activeIndex : this.nextEnabled(-1, 1));
    this.position();
  }

  private close(): void {
    if (this.open()) {
      this.list().nativeElement.hidePopover();
      this.open.set(false);
      this.active.set(-1);
      this.removeListeners();
    }
  }

  private removeListeners(): void {
    removeEventListener('scroll', this.reposition, { capture: true });
    removeEventListener('resize', this.reposition);
  }

  private move(step: 1 | -1): void {
    const next = this.nextEnabled(this.active(), step);
    if (next >= 0) {
      this.setActive(next);
    }
  }

  /** The first option after `from` in the direction `step` that can be chosen, or -1. */
  private nextEnabled(from: number, step: 1 | -1): number {
    const options = this.options();
    for (let index = from + step; index >= 0 && index < options.length; index += step) {
      if (!options[index].disabled) {
        return index;
      }
    }
    return -1;
  }

  private setActive(index: number): void {
    this.active.set(index);
    const list = this.list().nativeElement;
    const option = list.children[index] as HTMLElement | undefined;
    if (option) {
      if (option.offsetTop < list.scrollTop) {
        list.scrollTop = option.offsetTop;
      } else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
      }
    }
  }

  /** Typing letters jumps to the next option that starts with them, as in a native select. */
  private typeAhead(key: string): void {
    const now = Date.now();
    this.typed = now - this.typedAt > 700 ? key : this.typed + key;
    this.typedAt = now;
    const options = this.options();
    const start = this.typed.length === 1 ? this.active() + 1 : Math.max(this.active(), 0);
    for (let offset = 0; offset < options.length; offset++) {
      const index = (start + offset) % options.length;
      if (!options[index].disabled && options[index].label.toLowerCase().startsWith(this.typed.toLowerCase())) {
        this.show(index);
        return;
      }
    }
  }

  /** Below the button, or above it when there is more room there; never outside the window. */
  private position(): void {
    const button = this.trigger().nativeElement.getBoundingClientRect();
    const list = this.list().nativeElement;
    const gap = 4;
    const margin = 8;
    list.style.minWidth = `${button.width}px`;
    list.style.maxHeight = '';
    const height = list.offsetHeight;
    const below = innerHeight - button.bottom - gap - margin;
    const above = button.top - gap - margin;
    const openAbove = height > below && above > below;
    const room = Math.max(openAbove ? above : below, 96);
    if (height > room) {
      list.style.maxHeight = `${room}px`;
    }
    const left = Math.min(button.left, innerWidth - list.offsetWidth - margin);
    list.style.left = `${Math.max(left, margin)}px`;
    list.style.top = `${openAbove ? button.top - gap - list.offsetHeight : button.bottom + gap}px`;
  }
}

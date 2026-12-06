import { Injectable, computed, signal } from '@angular/core';

export interface ConfirmOptions {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  /** 'danger' for a choice that throws work away. */
  readonly tone: 'default' | 'danger';
}

/**
 * App-wide confirmation questions, shown in a styled modal instead of the browser's confirm().
 * Rendered once by the shell's <app-confirm-dialog>.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly pending = signal<{ question: ConfirmOptions; resolve: (confirmed: boolean) => void } | null>(null);

  /**
   * The question on screen, if any. Each ask() gets its own object, so the dialog can tell two
   * questions apart even when they share the same options (Escape, then the back button).
   */
  readonly request = computed(() => this.pending()?.question ?? null);

  /** Resolves true for the confirm button; false for the cancel button, Escape, or a newer question. */
  ask(options: ConfirmOptions): Promise<boolean> {
    this.answer(false); // one question at a time
    return new Promise((resolve) => this.pending.set({ question: { ...options }, resolve }));
  }

  answer(confirmed: boolean): void {
    const pending = this.pending();
    if (pending) {
      this.pending.set(null);
      pending.resolve(confirmed);
    }
  }
}

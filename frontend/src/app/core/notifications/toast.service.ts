import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'info';

export interface Toast {
  readonly id: number;
  readonly kind: ToastKind;
  readonly title: string;
  readonly message: string | null;
}

/** App-wide notifications ("Lead saved"). Rendered once by the shell's <app-toasts>. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly items = signal<readonly Toast[]>([]);
  private nextId = 1;

  readonly toasts = this.items.asReadonly();

  success(title: string, message: string | null = null): void {
    this.show('success', title, message);
  }

  error(title: string, message: string | null = null): void {
    this.show('error', title, message, 6000);
  }

  info(title: string, message: string | null = null): void {
    this.show('info', title, message);
  }

  dismiss(id: number): void {
    this.items.update((toasts) => toasts.filter((toast) => toast.id !== id));
  }

  private show(kind: ToastKind, title: string, message: string | null, durationMs = 4000): void {
    const toast: Toast = { id: this.nextId++, kind, title, message };
    this.items.update((toasts) => [...toasts.slice(-2), toast]); // at most three on screen
    setTimeout(() => this.dismiss(toast.id), durationMs);
  }
}

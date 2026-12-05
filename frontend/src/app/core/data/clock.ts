import { InjectionToken } from '@angular/core';

/**
 * Returns the current time. Injected instead of calling `new Date()` directly so time-based
 * rules (overdue follow-ups) can be tested with a fixed date, like TimeProvider in the backend.
 */
export const CLOCK = new InjectionToken<() => Date>('CLOCK', {
  providedIn: 'root',
  factory: () => () => new Date(),
});

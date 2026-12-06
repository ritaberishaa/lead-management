import { Observable, catchError, map, of, startWith } from 'rxjs';
import { ApiError } from './api-error';

/** The three states of a request, as one value a template can switch on. */
export type LoadState<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'loaded'; readonly data: T }
  | { readonly status: 'error'; readonly error: ApiError };

/**
 * The state before a response arrives. Typed LoadState<never>, which fits every LoadState<T>,
 * so it can be a signal's initial value without a cast.
 */
export const LOADING: LoadState<never> = { status: 'loading' };

/** Turns a request into loading -> loaded | error. Errors become a state instead of breaking the stream. */
export function toLoadState<T>(request: Observable<T>): Observable<LoadState<T>> {
  return request.pipe(
    map((data): LoadState<T> => ({ status: 'loaded', data })),
    catchError((error: unknown) => of<LoadState<T>>({ status: 'error', error: ApiError.from(error) })),
    startWith<LoadState<T>>(LOADING),
  );
}

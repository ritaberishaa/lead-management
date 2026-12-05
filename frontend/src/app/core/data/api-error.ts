import { HttpErrorResponse } from '@angular/common/http';

/**
 * One error type for the whole app, created from RFC 9457 ProblemDetails responses
 * (or thrown directly by the mock data source), so components handle failures the same way
 * in API and mock mode.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly title: string,
    readonly detail: string | null = null,
    /** Field-level validation errors keyed by camelCase field name, e.g. { email: ['...'] }. */
    readonly fieldErrors: Readonly<Record<string, readonly string[]>> = {},
  ) {
    super(detail ?? title);
    this.name = 'ApiError';
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  /** 409: the resource was changed by someone else since it was loaded (optimistic concurrency). */
  get isConflict(): boolean {
    return this.status === 409;
  }

  get isValidationError(): boolean {
    return this.status === 400 && Object.keys(this.fieldErrors).length > 0;
  }

  /** The browser could not reach the API (backend not running, proxy error, network down). */
  get isUnreachable(): boolean {
    return this.status === 0 || this.status === 502 || this.status === 503 || this.status === 504;
  }

  static from(error: unknown): ApiError {
    if (error instanceof ApiError) {
      return error;
    }
    if (error instanceof HttpErrorResponse) {
      const body = isProblemDetails(error.error) ? error.error : null;
      // The API answers every error with ProblemDetails. A 5xx without one came from something in
      // between, e.g. the dev-server proxy answering 500 because the backend is not running.
      if (error.status >= 500 && !body) {
        return new ApiError(0, 'Cannot reach the server');
      }
      return new ApiError(
        error.status,
        body?.title ?? (error.status === 0 ? 'Cannot reach the server' : `Request failed (${error.status})`),
        body?.detail ?? null,
        body?.errors ?? {},
      );
    }
    return new ApiError(0, 'Unexpected error', error instanceof Error ? error.message : null);
  }
}

interface ProblemDetailsBody {
  title?: string;
  detail?: string;
  errors?: Record<string, string[]>;
}

function isProblemDetails(value: unknown): value is ProblemDetailsBody {
  return typeof value === 'object' && value !== null && ('title' in value || 'errors' in value);
}

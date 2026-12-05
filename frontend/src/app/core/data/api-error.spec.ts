import { HttpErrorResponse } from '@angular/common/http';
import { ApiError } from './api-error';

describe('ApiError.from', () => {
  it('reads a validation ProblemDetails response', () => {
    const error = ApiError.from(
      new HttpErrorResponse({
        status: 400,
        error: {
          title: 'One or more validation errors occurred.',
          status: 400,
          errors: { email: ['Email must be a valid email address.'] },
        },
      }),
    );

    expect(error.status).toBe(400);
    expect(error.isValidationError).toBe(true);
    expect(error.fieldErrors['email']).toEqual(['Email must be a valid email address.']);
  });

  it('reads a 404 ProblemDetails response', () => {
    const error = ApiError.from(
      new HttpErrorResponse({ status: 404, error: { title: 'Lead not found.', detail: 'No lead exists with id 9.' } }),
    );

    expect(error.isNotFound).toBe(true);
    expect(error.message).toBe('No lead exists with id 9.');
  });

  it('treats a network failure (status 0) as unreachable', () => {
    const error = ApiError.from(new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') }));

    expect(error.isUnreachable).toBe(true);
  });

  it('treats a 5xx without ProblemDetails as unreachable (e.g. the dev proxy when the API is down)', () => {
    const error = ApiError.from(new HttpErrorResponse({ status: 500, error: '' }));

    expect(error.isUnreachable).toBe(true);
  });

  it('keeps a real API 500 (with ProblemDetails) as a server error', () => {
    const error = ApiError.from(
      new HttpErrorResponse({ status: 500, error: { title: 'An unexpected error occurred.', status: 500 } }),
    );

    expect(error.isUnreachable).toBe(false);
    expect(error.title).toBe('An unexpected error occurred.');
  });

  it('returns an ApiError unchanged', () => {
    const original = new ApiError(404, 'Lead not found.');

    expect(ApiError.from(original)).toBe(original);
  });
});

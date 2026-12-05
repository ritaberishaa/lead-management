import { AbstractControl, FormControl, FormGroup, NonNullableFormBuilder, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { ApiError } from '../../core/data/api-error';
import { normalizePhone } from '../../core/business/lead-rules';
import { EMAIL_PATTERN, LEAD_CONSTRAINTS } from '../../core/business/lead-validation';
import { LEAD_SOURCES, LEAD_STATUSES, Lead, LeadInput, LeadSource, LeadStatus } from '../../core/models/lead.model';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '../../shared/utils/format';

export type LeadForm = FormGroup<{
  fullName: FormControl<string>;
  email: FormControl<string>;
  phone: FormControl<string>;
  source: FormControl<LeadSource | null>;
  status: FormControl<LeadStatus | null>;
  advisorId: FormControl<number | null>;
  /** Value of an <input type="datetime-local">, in local time; '' when not set. */
  nextFollowUpAt: FormControl<string>;
  value: FormControl<number | null>;
}>;

export type LeadFormValue = ReturnType<LeadForm['getRawValue']>;

export function createLeadForm(fb: NonNullableFormBuilder): LeadForm {
  const c = LEAD_CONSTRAINTS;
  return fb.group({
    fullName: fb.control('', [requiredText, minTrimmedLength(c.fullNameMinLength), Validators.maxLength(c.fullNameMaxLength)]),
    email: fb.control('', [requiredText, Validators.maxLength(c.emailMaxLength), emailFormat]),
    phone: fb.control('', [requiredText, Validators.maxLength(c.phoneMaxLength), phoneDigits(c.phoneMinDigits)]),
    source: fb.control<LeadSource | null>(null, [Validators.required, oneOf(LEAD_SOURCES)]),
    status: fb.control<LeadStatus | null>('new', [Validators.required, oneOf(LEAD_STATUSES)]),
    advisorId: fb.control<number | null>(null),
    nextFollowUpAt: fb.control(''),
    value: fb.control<number | null>(null, [
      Validators.required,
      Validators.min(c.minValue),
      Validators.max(c.maxValue),
      maxDecimals(c.valueDecimals),
    ]),
  });
}

export function toFormValue(lead: Lead): LeadFormValue {
  return {
    fullName: lead.fullName,
    email: lead.email,
    phone: lead.phone,
    source: lead.source,
    status: lead.status,
    advisorId: lead.advisorId,
    nextFollowUpAt: toDateTimeLocalValue(lead.nextFollowUpAt),
    value: lead.value,
  };
}

/**
 * Converts a VALID form value to the API payload.
 * The date input only shows minutes, so a saved follow-up such as 09:00:30.250Z appears as 09:00.
 * When the user did not change the field, the saved value is sent back unchanged: editing the
 * name must not silently move the follow-up by a few seconds.
 */
export function toLeadInput(value: LeadFormValue, savedFollowUpAt: string | null = null): LeadInput {
  if (value.source === null || value.status === null || value.value === null) {
    throw new Error('toLeadInput requires a valid form value.');
  }
  const followUpUnchanged = savedFollowUpAt !== null && value.nextFollowUpAt === toDateTimeLocalValue(savedFollowUpAt);
  return {
    fullName: value.fullName.trim(),
    email: value.email.trim(),
    phone: value.phone.trim(),
    source: value.source,
    status: value.status,
    advisorId: value.advisorId,
    nextFollowUpAt: followUpUnchanged ? savedFollowUpAt : fromDateTimeLocalValue(value.nextFollowUpAt),
    value: value.value,
  };
}

/**
 * Shows server-side validation errors (400 ProblemDetails) on the matching form controls.
 * Returns true when at least one error could be attached to a field.
 */
export function applyServerErrors(form: LeadForm, error: ApiError): boolean {
  let applied = false;
  for (const [field, messages] of Object.entries(error.fieldErrors)) {
    const control = form.get(field);
    if (control && messages.length > 0) {
      control.setErrors({ ...control.errors, server: messages[0] });
      control.markAsTouched();
      applied = true;
    }
  }
  return applied;
}

/** The message shown under a field: the first failing rule, worded like the backend messages. */
export function errorMessage(label: string, errors: ValidationErrors | null): string | null {
  if (!errors) return null;
  if (errors['server']) return String(errors['server']);
  if (errors['required']) return `${label} is required.`;
  if (errors['minlength']) return `${label} must be at least ${errors['minlength'].requiredLength} characters.`;
  if (errors['maxlength']) return `${label} must be at most ${errors['maxlength'].requiredLength} characters.`;
  if (errors['email']) return 'Enter a valid email address, e.g. name@company.com.';
  if (errors['phoneDigits']) return `Phone must contain at least ${errors['phoneDigits'].required} digits.`;
  if (errors['min']) return `${label} must be ${errors['min'].min} or greater.`;
  if (errors['max']) return `${label} must be at most ${errors['max'].max.toLocaleString('en')}.`;
  if (errors['maxDecimals']) return `${label} can have at most ${errors['maxDecimals'].max} decimal places.`;
  if (errors['oneOf']) return `Select a valid ${label.toLowerCase()}.`;
  return `${label} is invalid.`;
}

// ---- Validators -------------------------------------------------------------------------------

/** Required, and whitespace alone does not count. */
export const requiredText: ValidatorFn = (control: AbstractControl<string>) =>
  (control.value ?? '').trim() === '' ? { required: true } : null;

/** Minimum length of the trimmed value (empty values are left to requiredText). */
export function minTrimmedLength(min: number): ValidatorFn {
  return (control: AbstractControl<string>) => {
    const length = (control.value ?? '').trim().length;
    return length > 0 && length < min ? { minlength: { requiredLength: min, actualLength: length } } : null;
  };
}

export const emailFormat: ValidatorFn = (control: AbstractControl<string>) => {
  const value = (control.value ?? '').trim();
  return value !== '' && !EMAIL_PATTERN.test(value) ? { email: true } : null;
};

/** At least `min` digits after normalization ("+383 44" -> "38344"), like the backend rule. */
export function phoneDigits(min: number): ValidatorFn {
  return (control: AbstractControl<string>) => {
    const value = control.value ?? '';
    const digits = normalizePhone(value).length;
    return value.trim() !== '' && digits < min ? { phoneDigits: { required: min, actual: digits } } : null;
  };
}

export function maxDecimals(max: number): ValidatorFn {
  return (control: AbstractControl<number | null>) => {
    const value = control.value;
    if (value === null || !Number.isFinite(value)) return null;
    // Rounding to `max` decimals must not change the number (works for 1e-7 notation too).
    const factor = 10 ** max;
    return Math.round(value * factor) / factor === value ? null : { maxDecimals: { max } };
  };
}

export function oneOf<T>(allowed: readonly T[]): ValidatorFn {
  return (control: AbstractControl<T | null>) =>
    control.value === null || allowed.includes(control.value) ? null : { oneOf: true };
}

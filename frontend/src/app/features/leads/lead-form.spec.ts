import { TestBed } from '@angular/core/testing';
import { NonNullableFormBuilder } from '@angular/forms';
import { ApiError } from '../../core/data/api-error';
import { Lead } from '../../core/models/lead.model';
import { LeadForm, applyServerErrors, createLeadForm, errorMessage, toFormValue, toLeadInput } from './lead-form';

describe('lead form', () => {
  let form: LeadForm;

  const validValue = {
    fullName: 'Luan Gashi',
    email: 'luan.gashi@email.com',
    phone: '+383 44 123 456',
    source: 'website',
    status: 'new',
    advisorId: 1,
    nextFollowUpAt: '',
    value: 3500,
  } as const;

  beforeEach(() => {
    form = createLeadForm(TestBed.inject(NonNullableFormBuilder));
    form.setValue({ ...validValue });
  });

  const errorsOf = (field: keyof LeadForm['controls'], value: unknown) => {
    form.controls[field].setValue(value as never);
    return form.controls[field].errors;
  };

  it('accepts a valid lead', () => {
    expect(form.valid).toBe(true);
  });

  it('requires name, email, phone, source, status and value, but not advisor or follow-up', () => {
    form.reset({ status: null });

    expect(Object.keys(form.controls).filter((name) => form.get(name)!.hasError('required'))).toEqual([
      'fullName',
      'email',
      'phone',
      'source',
      'status',
      'value',
    ]);
  });

  it('does not accept whitespace as a name', () => {
    expect(errorsOf('fullName', '   ')).toEqual({ required: true });
  });

  it('needs at least 3 characters in the name, ignoring surrounding spaces', () => {
    expect(errorsOf('fullName', ' Jo ')).toMatchObject({ minlength: { requiredLength: 3 } });
    expect(errorsOf('fullName', 'Joe')).toBeNull();
  });

  it.each(['name@company', 'name company@x.com', 'no-at-sign.com', 'a@b@c.com'])('rejects the email %s', (email) => {
    expect(errorsOf('email', email)).toEqual({ email: true });
  });

  it.each(['name@company.com', ' name@company.co.uk '])('accepts the email %s', (email) => {
    expect(errorsOf('email', email)).toBeNull();
  });

  it('needs at least 6 digits in the phone number after normalization', () => {
    expect(errorsOf('phone', '12-34')).toMatchObject({ phoneDigits: { required: 6 } });
    expect(errorsOf('phone', '044 123')).toBeNull(); // "38344123" after normalization
  });

  it('limits value to 0 .. 999,999,999.99 with at most two decimals', () => {
    expect(errorsOf('value', -1)).toHaveProperty('min');
    expect(errorsOf('value', 1_000_000_000)).toHaveProperty('max');
    expect(errorsOf('value', 10.555)).toEqual({ maxDecimals: { max: 2 } });
    expect(errorsOf('value', 19.99)).toBeNull();
    expect(errorsOf('value', 0)).toBeNull();
    expect(errorsOf('value', 999_999_999.99)).toBeNull();
  });

  it('only accepts known sources and statuses', () => {
    expect(errorsOf('source', 'tiktok')).toEqual({ oneOf: true });
    expect(errorsOf('status', 'archived')).toEqual({ oneOf: true });
  });

  it('maps a valid form value to the API payload, trimming text fields', () => {
    form.patchValue({ fullName: '  Luan Gashi ', email: ' luan@email.com ', nextFollowUpAt: '' });

    expect(toLeadInput(form.getRawValue())).toEqual({
      fullName: 'Luan Gashi',
      email: 'luan@email.com',
      phone: '+383 44 123 456',
      source: 'website',
      status: 'new',
      advisorId: 1,
      nextFollowUpAt: null,
      value: 3500,
    });
  });

  const lead = (): Lead => ({
    id: 1,
    createdAt: '2026-05-01T10:30:00Z',
    fullName: 'Luan Gashi',
    email: 'luan.gashi@email.com',
    phone: '+383 44 123 456',
    source: 'website',
    status: 'new',
    advisorId: 1,
    nextFollowUpAt: '2026-05-10T09:00:00.000Z',
    value: 3500,
  });

  it('maps a lead to the form and back without changing it', () => {
    const lead: Lead = {
      id: 1,
      createdAt: '2026-05-01T10:30:00Z',
      fullName: 'Luan Gashi',
      email: 'luan.gashi@email.com',
      phone: '+383 44 123 456',
      source: 'website',
      status: 'new',
      advisorId: 1,
      nextFollowUpAt: '2026-05-10T09:00:00.000Z',
      value: 3500,
    };
    const { id, createdAt, ...input } = lead;

    expect(toLeadInput(toFormValue(lead))).toEqual(input);
  });

  it('sends the saved follow-up back unchanged when the field was not edited (no loss of seconds)', () => {
    const saved = '2026-05-10T09:00:30.250Z'; // the date input only shows minutes
    form.patchValue(toFormValue({ ...lead(), nextFollowUpAt: saved }));
    form.patchValue({ fullName: 'Luan G.' }); // edit another field

    expect(toLeadInput(form.getRawValue(), saved).nextFollowUpAt).toBe(saved);
  });

  it('sends the new follow-up when the field was edited, and null when it was cleared', () => {
    const saved = '2026-05-10T09:00:30.250Z';
    const local = new Date(2026, 4, 12, 14, 0); // 12 May 2026, 14:00 local

    form.patchValue({ nextFollowUpAt: '2026-05-12T14:00' });
    expect(toLeadInput(form.getRawValue(), saved).nextFollowUpAt).toBe(local.toISOString());

    form.patchValue({ nextFollowUpAt: '' });
    expect(toLeadInput(form.getRawValue(), saved).nextFollowUpAt).toBeNull();
  });

  it('shows server validation errors on the matching fields', () => {
    const error = new ApiError(400, 'One or more validation errors occurred.', null, {
      advisorId: ['Advisor 9 does not exist.'],
      unknownField: ['Ignored.'],
    });

    expect(applyServerErrors(form, error)).toBe(true);
    expect(form.controls.advisorId.errors).toEqual({ server: 'Advisor 9 does not exist.' });
    expect(errorMessage('Advisor', form.controls.advisorId.errors)).toBe('Advisor 9 does not exist.');
  });

  it('words messages like the backend', () => {
    expect(errorMessage('Full name', { required: true })).toBe('Full name is required.');
    expect(errorMessage('Full name', { minlength: { requiredLength: 3 } })).toBe('Full name must be at least 3 characters.');
    expect(errorMessage('Phone', { phoneDigits: { required: 6 } })).toBe('Phone must contain at least 6 digits.');
    expect(errorMessage('Value', { max: { max: 999_999_999.99 } })).toBe('Value must be at most 999,999,999.99.');
  });
});

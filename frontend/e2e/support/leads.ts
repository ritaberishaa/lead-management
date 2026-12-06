import { APIRequestContext, Locator, Page, expect } from '@playwright/test';

/**
 * Helpers shared by the journeys. Each test creates its own leads with a unique token in the name
 * and email, and then searches for that token, so it only ever sees its own data.
 */

let counter = 0;

/** Unique per call and per run, e.g. "e2e-m4x9k2-3". */
export function uniqueToken(): string {
  counter += 1;
  return `e2e-${Date.now().toString(36)}-${counter}`;
}

/** A Kosovo number that no other lead uses (prefix 43 is not in the seed data). */
export function uniquePhone(): string {
  counter += 1;
  const digits = String((Date.now() * 10 + counter) % 1_000_000).padStart(6, '0');
  return `+383 43 ${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export interface ApiLead {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  nextFollowUpAt: string | null;
  version: number;
  isPossibleDuplicate: boolean;
}

/** Creates a lead through the API (arrange step); the test then works with it through the UI. */
export async function createLead(request: APIRequestContext, overrides: Partial<Record<string, unknown>> = {}): Promise<ApiLead> {
  const token = uniqueToken();
  const response = await request.post('/api/leads', {
    data: {
      fullName: `Test ${token}`,
      email: `${token}@example.com`,
      phone: uniquePhone(),
      source: 'website',
      status: 'new',
      advisorId: null,
      nextFollowUpAt: null,
      value: 100,
      ...overrides,
    },
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as ApiLead;
}

export async function getLead(request: APIRequestContext, id: number): Promise<ApiLead> {
  const response = await request.get(`/api/leads/${id}`);
  expect(response.ok()).toBe(true);
  return (await response.json()) as ApiLead;
}

/**
 * The lead dialog (create or edit), which opens over the leads list. Its fields are looked up inside
 * it, because the list behind it has similar labels (its search box mentions "email" and "phone").
 */
export function leadDialog(page: Page): Locator {
  return page.getByRole('dialog');
}

/** Chooses an option in one of the app's dropdowns: opens its list and clicks the option. */
export async function choose(dropdown: Locator, option: string): Promise<void> {
  await dropdown.click();
  const list = dropdown.page().locator(`#${await dropdown.getAttribute('aria-controls')}`);
  await list.getByRole('option', { name: option, exact: true }).click();
  await expect(dropdown).toHaveText(option);
}

/** Names in the leads table, top to bottom (desktop layout). */
export function rowNames(page: Page) {
  return page.locator('tbody tr td:first-child a');
}

/** The value of a dashboard KPI card, e.g. 5 for the link "Total leads 5 1 unassigned". */
export async function kpiValue(page: Page, label: string): Promise<number> {
  const figures = page.getByRole('region', { name: 'Key figures' });
  const text = await figures.getByRole('link', { name: new RegExp(`^${label} \\d+`) }).textContent();
  return Number(new RegExp(`${label}\\s+(\\d+)`).exec(text ?? '')![1]);
}

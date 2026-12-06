import { expect, test } from '@playwright/test';
import { createLead, getLead, kpiValue, rowNames, uniquePhone, uniqueToken } from '../support/leads';

/** User journeys against the real API. Each test creates the leads it needs. */

test('creating a lead shows it, and the dashboard counts it', async ({ page }) => {
  await page.goto('/dashboard');
  const totalBefore = await kpiValue(page, 'Total leads');
  const newBefore = await kpiValue(page, 'New');
  const token = uniqueToken();

  await page.getByRole('link', { name: 'New lead' }).click();
  await page.getByLabel('Full name').fill(`Drita ${token}`);
  await page.getByLabel('Email').fill(`${token}@example.com`);
  await page.getByLabel('Phone').fill(uniquePhone());
  await page.getByLabel('Source').selectOption({ label: 'Referral' });
  await page.getByLabel('Advisor').selectOption({ label: 'Blerta Gashi' });
  await page.getByLabel('Lead value').fill('6000');
  await page.getByRole('button', { name: 'Create lead' }).click();

  await expect(page.getByRole('status')).toContainText('Lead created');
  await expect(page).toHaveURL(/\/leads\/\d+$/);
  await expect(page.getByRole('heading', { level: 1, name: `Drita ${token}` })).toBeVisible();
  await expect(page.getByText('High', { exact: true }).first()).toBeVisible(); // 6,000 on an open lead

  await page.goto(`/leads?search=${token}`);
  await expect(rowNames(page)).toHaveText([`Drita ${token}`]);

  await page.goto('/dashboard');
  await expect.poll(() => kpiValue(page, 'Total leads')).toBe(totalBefore + 1);
  expect(await kpiValue(page, 'New')).toBe(newBefore + 1);
});

test('an invalid form shows field errors, focuses the first one and sends nothing', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => request.method() === 'POST' && posts.push(request.url()));
  await page.goto('/leads/new');

  await page.getByRole('button', { name: 'Create lead' }).click();

  await expect(page.getByText('Full name is required.')).toBeVisible();
  await expect(page.getByText('Email is required.')).toBeVisible();
  await expect(page.getByText('Phone is required.')).toBeVisible();
  await expect(page.getByText('Source is required.')).toBeVisible();
  await expect(page.getByText('Value is required.')).toBeVisible();
  await expect(page.getByLabel('Full name')).toBeFocused();

  await page.getByLabel('Email').fill('not-an-email');
  await page.getByLabel('Phone').fill('12-34');
  await page.getByLabel('Lead value').fill('10.555');
  await page.getByLabel('Full name').focus();
  await expect(page.getByText('Enter a valid email address, e.g. name@company.com.')).toBeVisible();
  await expect(page.getByText('Phone must contain at least 6 digits.')).toBeVisible();
  await expect(page.getByText('Value can have at most 2 decimal places.')).toBeVisible();
  expect(posts).toEqual([]);
});

test('validation errors from the server appear on the matching fields', async ({ page }) => {
  await page.route(
    (url) => url.pathname === '/api/leads',
    (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 400,
            contentType: 'application/problem+json',
            json: { title: 'One or more validation errors occurred.', status: 400, errors: { email: ['This email is blocked.'] } },
          })
        : route.fallback(),
  );
  const token = uniqueToken();
  await page.goto('/leads/new');
  await page.getByLabel('Full name').fill(`Server ${token}`);
  await page.getByLabel('Email').fill(`${token}@example.com`);
  await page.getByLabel('Phone').fill(uniquePhone());
  await page.getByLabel('Source').selectOption({ label: 'Website' });
  await page.getByLabel('Lead value').fill('10');
  await page.getByRole('button', { name: 'Create lead' }).click();

  await expect(page.getByText('This email is blocked.')).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Please check the highlighted fields');
  await expect(page).toHaveURL(/\/leads\/new$/);
});

test('duplicate flags appear and disappear as leads are created and edited', async ({ page, request }) => {
  const token = uniqueToken();
  const phone = uniquePhone(); // "+383 43 123 456"
  await createLead(request, { fullName: `${token} first`, phone });

  // Same number in the local format: "043 123 456".
  await page.goto('/leads/new');
  await page.getByLabel('Full name').fill(`${token} second`);
  await page.getByLabel('Email').fill(`${token}-second@example.com`);
  await page.getByLabel('Phone').fill(phone.replace('+383 ', '0'));
  await page.getByLabel('Source').selectOption({ label: 'Google' });
  await page.getByLabel('Lead value').fill('50');
  await page.getByRole('button', { name: 'Create lead' }).click();
  await expect(page).toHaveURL(/\/leads\/\d+$/);
  await expect(page.getByText('Possible duplicate').first()).toBeVisible();

  await page.goto(`/leads?search=${token}`);
  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Possible duplicate');
  await expect(rows.nth(1)).toContainText('Possible duplicate');

  // Give the second lead its own number: neither lead is a duplicate any more.
  await rowNames(page).filter({ hasText: `${token} second` }).click();
  await expect(page.getByRole('heading', { level: 1, name: `${token} second` })).toBeVisible();
  await page.getByRole('textbox', { name: 'Phone', exact: true }).fill(uniquePhone());
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toContainText('Lead saved');

  await page.goto(`/leads?search=${token}`);
  await expect(rows).toHaveCount(2);
  await expect(page.locator('tbody')).not.toContainText('Possible duplicate');
});

test('editing a lead saves it, keeps an unchanged follow-up exactly, and converts a new one to UTC', async ({ page, request }) => {
  const lead = await createLead(request, { nextFollowUpAt: '2030-01-15T09:00:30.250Z' });
  await page.goto(`/leads/${lead.id}`);

  await page.getByLabel('Full name').fill(`${lead.fullName} edited`);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toContainText('Lead saved');
  let saved = await getLead(request, lead.id);
  expect(saved.fullName).toBe(`${lead.fullName} edited`);
  expect(new Date(saved.nextFollowUpAt!).toISOString()).toBe('2030-01-15T09:00:30.250Z'); // seconds kept
  expect(saved.version).toBe(2);

  // The browser runs in Europe/Belgrade (see playwright.config.ts): 10:00 local in June is 08:00 UTC.
  await page.getByLabel('Next follow-up').fill('2030-06-01T10:00');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toContainText('Lead saved');
  saved = await getLead(request, lead.id);
  expect(new Date(saved.nextFollowUpAt!).toISOString()).toBe('2030-06-01T08:00:00.000Z');
});

for (const status of ['won', 'lost'] as const) {
  test(`a ${status} lead cannot return to New and can reopen as In progress`, async ({ page, request }) => {
    const lead = await createLead(request, { status });
    const before = await getLead(request, lead.id);
    const rejected = await request.put(`/api/leads/${lead.id}`, {
      data: { ...before, status: 'new', fullName: 'This edit must not be saved' },
    });
    expect(rejected.status()).toBe(400);
    expect((await rejected.json()).errors).toEqual({
      status: ['A closed lead cannot be moved back to New. Choose In progress to reopen it.'],
    });
    expect(await getLead(request, lead.id)).toEqual(before);

    await page.goto(`/leads/${lead.id}`);
    const statusSelect = page.getByRole('combobox', { name: 'Status', exact: true });
    const newOption = statusSelect.getByRole('option', { name: 'New', exact: true });
    await expect(newOption).toBeDisabled();
    await expect(page.getByText('Closed leads can reopen as In progress')).toBeVisible();
    await statusSelect.selectOption({ label: 'In progress' });
    await expect(newOption).toBeDisabled();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('status')).toContainText('Lead saved');
    await expect(newOption).toBeEnabled();
    expect(await getLead(request, lead.id)).toMatchObject({
      status: 'in_progress', version: before.version + 1, fullName: before.fullName,
    });
  });
}

test('a save based on an outdated version is rejected, and the latest version can be loaded', async ({ page, context, request }) => {
  const lead = await createLead(request);
  const other = await context.newPage();
  await page.goto(`/leads/${lead.id}`);
  await other.goto(`/leads/${lead.id}`);
  await expect(other.getByLabel('Full name')).toHaveValue(lead.fullName);

  // Someone else saves first...
  await other.getByLabel('Full name').fill(`${lead.fullName} by someone else`);
  await other.getByRole('button', { name: 'Save changes' }).click();
  await expect(other.getByRole('status')).toContainText('Lead saved');

  // ...then this page saves an edit of the old version.
  await page.getByLabel('Lead value').fill('999');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('alert')).toContainText('The lead was changed by someone else.');
  expect((await getLead(request, lead.id)).fullName).toBe(`${lead.fullName} by someone else`);

  await page.getByRole('button', { name: 'Discard my changes and load the latest version' }).click();
  await expect(page.getByLabel('Full name')).toHaveValue(`${lead.fullName} by someone else`);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('paging moves through the results and keeps the page in the URL', async ({ page, request }) => {
  const token = uniqueToken();
  for (let index = 1; index <= 12; index++) {
    await createLead(request, { fullName: `${token} ${String(index).padStart(2, '0')}` });
  }

  await page.goto(`/leads?search=${token}&pageSize=10&sortBy=createdAt&sortDirection=asc`);
  await expect(rowNames(page)).toHaveCount(10);
  await expect(page.getByText('Showing 1–10 of 12')).toBeVisible();

  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(rowNames(page)).toHaveText([`${token} 11`, `${token} 12`]);
  await expect(page.getByText('Showing 11–12 of 12')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
});

test('when the API cannot be reached the list shows an error, and retry recovers', async ({ page }) => {
  await page.route((url) => url.pathname === '/api/leads', (route) => route.abort('connectionrefused'));
  await page.goto('/leads');

  await expect(page.getByText('Can’t reach the Lead Management API')).toBeVisible();

  await page.unrouteAll();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(rowNames(page).first()).toBeVisible();
  await expect(page.getByText('Can’t reach the Lead Management API')).toHaveCount(0);
});

test('leaving with unsaved changes asks first', async ({ page, request }) => {
  const lead = await createLead(request);
  await page.goto(`/leads/${lead.id}`);
  await page.getByLabel('Full name').fill('Not saved yet');

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Overview' }).click();
  await expect(page).toHaveURL(new RegExp(`/leads/${lead.id}$`));
  await expect(page.getByLabel('Full name')).toHaveValue('Not saved yet');

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Overview' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect((await getLead(request, lead.id)).fullName).toBe(lead.fullName);
});

test('leaving while a new lead is being saved does not pull the user back', async ({ page }) => {
  // Hold the create request for a moment so the user can navigate away while it is in flight.
  await page.route(
    (url) => url.pathname === '/api/leads',
    async (route) => {
      if (route.request().method() === 'POST') {
        await new Promise((resolve) => setTimeout(resolve, 1_000));
      }
      await route.fallback();
    },
  );
  const token = uniqueToken();
  await page.goto('/leads/new');
  await page.getByLabel('Full name').fill(`Slow ${token}`);
  await page.getByLabel('Email').fill(`${token}@example.com`);
  await page.getByLabel('Phone').fill(uniquePhone());
  await page.getByLabel('Source').selectOption({ label: 'Website' });
  await page.getByLabel('Lead value').fill('10');
  await page.getByRole('button', { name: 'Create lead' }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Advisors' }).click();

  await expect(page.getByRole('status')).toContainText('Lead created');
  await expect(page).toHaveURL(/\/advisors$/);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('the tab bar, the filter panel and lead details work', async ({ page }) => {
    await page.goto('/dashboard');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Leads' }).click();
    await expect(page).toHaveURL(/\/leads$/);

    await page.getByRole('button', { name: 'Filters' }).click();
    await page.getByLabel('Filter by status').selectOption({ label: 'Won' });
    await expect(page).toHaveURL(/status=won/);
    const card = page.getByRole('link', { name: /^Elira Berisha/ });
    await expect(card).toBeVisible();
    await expect(page.locator('table')).toBeHidden(); // phones get cards instead of the table

    await card.click();
    await expect(page.getByLabel('Full name')).toHaveValue('Elira Berisha');
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible();
  });
});

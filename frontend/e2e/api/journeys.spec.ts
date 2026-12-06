import { expect, test } from '@playwright/test';
import { choose, createLead, getLead, kpiValue, leadDialog, rowNames, uniquePhone, uniqueToken } from '../support/leads';

/** User journeys against the real API. Each test creates the leads it needs. */

test('creating a lead shows it, and the dashboard counts it', async ({ page }) => {
  await page.goto('/dashboard');
  const totalBefore = await kpiValue(page, 'Total leads');
  const newBefore = await kpiValue(page, 'New');
  const token = uniqueToken();

  await page.getByRole('link', { name: 'New lead' }).click();
  const dialog = leadDialog(page);
  await dialog.getByLabel('Full name').fill(`Drita ${token}`);
  await dialog.getByLabel('Email').fill(`${token}@example.com`);
  await dialog.getByLabel('Phone').fill(uniquePhone());
  await choose(dialog.getByRole('combobox', { name: 'Source' }), 'Referral');
  await choose(dialog.getByRole('combobox', { name: 'Advisor' }), 'Blerta Gashi');
  await dialog.getByLabel('Lead value').fill('6000');
  await dialog.getByRole('button', { name: 'Create lead' }).click();

  // Saved: the dialog closes and the toast stays. The list shows the new lead, with the priority the API computed.
  await expect(page.getByRole('status')).toContainText('Lead created');
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/leads$/);
  const row = page.locator('tbody tr').filter({ hasText: `Drita ${token}` });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('High'); // 6,000 on an open lead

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
  const dialog = leadDialog(page);

  await dialog.getByRole('button', { name: 'Create lead' }).click();

  await expect(page.getByText('Full name is required.')).toBeVisible();
  await expect(page.getByText('Email is required.')).toBeVisible();
  await expect(page.getByText('Phone is required.')).toBeVisible();
  await expect(page.getByText('Source is required.')).toBeVisible();
  await expect(page.getByText('Value is required.')).toBeVisible();
  await expect(dialog.getByLabel('Full name')).toBeFocused();

  await dialog.getByLabel('Email').fill('not-an-email');
  await dialog.getByLabel('Phone').fill('12-34');
  await dialog.getByLabel('Lead value').fill('10.555');
  await dialog.getByLabel('Full name').focus();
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
  const dialog = leadDialog(page);
  await dialog.getByLabel('Full name').fill(`Server ${token}`);
  await dialog.getByLabel('Email').fill(`${token}@example.com`);
  await dialog.getByLabel('Phone').fill(uniquePhone());
  await choose(dialog.getByRole('combobox', { name: 'Source' }), 'Website');
  await dialog.getByLabel('Lead value').fill('10');
  await dialog.getByRole('button', { name: 'Create lead' }).click();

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
  const dialog = leadDialog(page);
  await dialog.getByLabel('Full name').fill(`${token} second`);
  await dialog.getByLabel('Email').fill(`${token}-second@example.com`);
  await dialog.getByLabel('Phone').fill(phone.replace('+383 ', '0'));
  await choose(dialog.getByRole('combobox', { name: 'Source' }), 'Google');
  await dialog.getByLabel('Lead value').fill('50');
  await dialog.getByRole('button', { name: 'Create lead' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('tbody tr').filter({ hasText: `${token} second` })).toContainText('Possible duplicate');

  await page.goto(`/leads?search=${token}`);
  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Possible duplicate');
  await expect(rows.nth(1)).toContainText('Possible duplicate');

  // Give the second lead its own number: neither lead is a duplicate any more.
  await rowNames(page).filter({ hasText: `${token} second` }).click();
  await expect(page.getByRole('dialog', { name: `${token} second` })).toBeVisible();
  await dialog.getByLabel('Phone').fill(uniquePhone());
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toContainText('Lead saved');

  // Saved: the dialog closes and the list has refreshed: no duplicate flags remain.
  await expect(dialog).toBeHidden();
  await expect(rows).toHaveCount(2);
  await expect(page.locator('tbody')).not.toContainText('Possible duplicate');
});

test('editing a lead saves it, keeps an unchanged follow-up exactly, and converts a new one to UTC', async ({ page, request }) => {
  const lead = await createLead(request, { nextFollowUpAt: '2030-01-15T09:00:30.250Z' });
  await page.goto(`/leads/${lead.id}`);
  const dialog = leadDialog(page);

  await dialog.getByLabel('Full name').fill(`${lead.fullName} edited`);
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toContainText('Lead saved');
  let saved = await getLead(request, lead.id);
  expect(saved.fullName).toBe(`${lead.fullName} edited`);
  expect(new Date(saved.nextFollowUpAt!).toISOString()).toBe('2030-01-15T09:00:30.250Z'); // seconds kept
  expect(saved.version).toBe(2);
  await expect(dialog).toBeHidden(); // saved: the dialog closed

  // The browser runs in Europe/Belgrade (see playwright.config.ts): 10:00 local in June is 08:00 UTC.
  await page.goto(`/leads/${lead.id}`);
  await dialog.getByLabel('Next follow-up').fill('2030-06-01T10:00');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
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
    const dialog = leadDialog(page);
    const statusSelect = dialog.getByRole('combobox', { name: 'Status', exact: true });
    const newOption = dialog.getByRole('option', { name: 'New', exact: true });
    const expectNewOption = async (state: 'enabled' | 'disabled') => {
      await statusSelect.click();
      await (state === 'enabled' ? expect(newOption).toBeEnabled() : expect(newOption).toBeDisabled());
      await statusSelect.press('Escape'); // closes only the list
    };
    await expectNewOption('disabled');
    await expect(dialog.getByText('Closed leads can reopen as In progress')).toBeVisible();
    await choose(statusSelect, 'In progress');
    await expectNewOption('disabled');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('status')).toContainText('Lead saved');
    await expect(dialog).toBeHidden(); // saved: the dialog closed
    await page.goto(`/leads/${lead.id}`); // opened again, the reopened lead can move to New
    await expectNewOption('enabled');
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
  await expect(leadDialog(other).getByLabel('Full name')).toHaveValue(lead.fullName);

  // Someone else saves first...
  await leadDialog(other).getByLabel('Full name').fill(`${lead.fullName} by someone else`);
  await leadDialog(other).getByRole('button', { name: 'Save changes' }).click();
  await expect(other.getByRole('status')).toContainText('Lead saved');

  // ...then this page saves an edit of the old version: a modal explains the conflict.
  const dialog = leadDialog(page);
  await dialog.getByLabel('Lead value').fill('999');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  const conflict = page.getByRole('alertdialog', { name: 'The lead was changed by someone else' });
  await expect(conflict).toBeVisible();
  expect((await getLead(request, lead.id)).fullName).toBe(`${lead.fullName} by someone else`);

  // Keeping the edits leaves an alert in the form, which can still load the latest version.
  await conflict.getByRole('button', { name: 'Keep my changes' }).click();
  await expect(dialog.getByLabel('Lead value')).toHaveValue('999');
  await expect(dialog.getByRole('alert')).toContainText('The lead was changed by someone else.');

  await dialog.getByRole('button', { name: 'Discard my changes and load the latest version' }).click();
  await expect(dialog.getByLabel('Full name')).toHaveValue(`${lead.fullName} by someone else`);
  await expect(dialog.getByRole('alert')).toHaveCount(0);

  // The same conflict again, this time answered in the modal.
  await getLead(request, lead.id).then((current) =>
    request.put(`/api/leads/${lead.id}`, { data: { ...current, fullName: `${lead.fullName} third edit` } }),
  );
  await dialog.getByLabel('Lead value').fill('555');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await conflict.getByRole('button', { name: 'Load latest version' }).click();
  await expect(dialog.getByLabel('Full name')).toHaveValue(`${lead.fullName} third edit`);
  await expect(dialog.getByRole('alert')).toHaveCount(0);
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

test('closing or leaving with unsaved changes asks first, in the app’s own dialog', async ({ page, request }) => {
  const lead = await createLead(request);
  const token = lead.email.split('@')[0];
  await page.goto(`/leads?search=${token}`);
  await rowNames(page).first().click();
  const dialog = leadDialog(page);
  await dialog.getByLabel('Full name').fill('Not saved yet');
  const question = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });

  // Escape asks; "Keep editing" keeps the dialog and the edit.
  await page.keyboard.press('Escape');
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await expect(question).toBeHidden();
  await expect(dialog.getByLabel('Full name')).toHaveValue('Not saved yet');

  // The browser's back button asks too (the route guard); declining keeps the URL and history in place.
  await page.goBack();
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page).toHaveURL(new RegExp(`/leads/${lead.id}\\?search=${token}$`));
  await expect(dialog.getByLabel('Full name')).toHaveValue('Not saved yet');

  // Close, then discard: back to the list with its search, and nothing was saved.
  await dialog.getByRole('button', { name: 'Close' }).click();
  await question.getByRole('button', { name: 'Discard changes' }).click();
  await expect(page).toHaveURL(new RegExp(`/leads\\?search=${token}$`));
  await expect(dialog).toBeHidden();
  await expect(rowNames(page).first()).toBeFocused(); // focus returns to the lead that was opened
  expect((await getLead(request, lead.id)).fullName).toBe(lead.fullName);
});

test('after a dialog is closed, the Back button does not open it again', async ({ page }) => {
  const dialog = leadDialog(page);
  const newLead = page.getByRole('link', { name: 'New lead' });

  // Opened on another page: closing puts the list in its place, and Back returns to that page.
  await page.goto('/dashboard');
  await newLead.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/\/leads$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(dialog).toBeHidden();

  // Opened on the list: closing steps back to the list, and Back leaves it.
  await page.goto('/leads?status=won');
  await newLead.click();
  await expect(page).toHaveURL(/\/leads\/new\?status=won$/);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/\/leads\?status=won$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(dialog).toBeHidden();
});

test('closing the dialog while a new lead is being saved does not pull the user back', async ({ page }) => {
  // Hold the create request for a moment so the user can close the dialog while it is in flight.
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
  const dialog = leadDialog(page);
  await dialog.getByLabel('Full name').fill(`Slow ${token}`);
  await dialog.getByLabel('Email').fill(`${token}@example.com`);
  await dialog.getByLabel('Phone').fill(uniquePhone());
  await choose(dialog.getByRole('combobox', { name: 'Source' }), 'Website');
  await dialog.getByLabel('Lead value').fill('10');
  await dialog.getByRole('button', { name: 'Create lead' }).click();
  await dialog.getByRole('button', { name: 'Close' }).click(); // no question: the save is under way

  await expect(page.getByRole('status')).toContainText('Lead created');
  await expect(page).toHaveURL(/\/leads$/);
  await expect(dialog).toBeHidden();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('the navigation, the filter panel and lead details work', async ({ page }) => {
    await page.goto('/dashboard');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Leads' }).click();
    await expect(page).toHaveURL(/\/leads$/);

    await page.getByRole('button', { name: 'Filters' }).click();
    await choose(page.getByRole('combobox', { name: 'Filter by status' }), 'Won');
    await expect(page).toHaveURL(/status=won/);
    const card = page.getByRole('link', { name: /^Elira Berisha/ });
    await expect(card).toBeVisible();
    await expect(page.locator('table')).toBeHidden(); // phones get cards instead of the table

    await card.click();
    const dialog = leadDialog(page);
    await expect(dialog.getByLabel('Full name')).toHaveValue('Elira Berisha');
    await expect(dialog.getByRole('button', { name: 'Save changes' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(page).toHaveURL(/\/leads\?status=won$/);
  });
});

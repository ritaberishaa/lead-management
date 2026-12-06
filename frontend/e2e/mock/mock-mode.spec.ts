import { expect, test } from '@playwright/test';
import { choose, kpiValue, leadDialog, rowNames, uniquePhone, uniqueToken } from '../support/leads';

/**
 * The app built with the mock configuration: no backend at all. Data lives in the browser tab,
 * so every test starts from the assignment and demo dataset (page.goto loads the app fresh).
 */

test('runs without a backend and shows the assignment and demo dataset', async ({ page }) => {
  const apiCalls: string[] = [];
  page.on('request', (request) => request.url().includes('/api/') && apiCalls.push(request.url()));
  await page.goto('/dashboard');

  await expect(page.getByText('Mock data', { exact: true }).first()).toBeVisible();
  const figures = page.getByRole('region', { name: 'Key figures' });
  await expect(figures.getByRole('link', { name: /^Total leads 25 / })).toBeVisible();
  await expect(figures.getByRole('link', { name: /^Overdue follow-ups 5 / })).toBeVisible();

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Leads' }).click();
  await page.getByRole('searchbox', { name: /Search leads/ }).fill('044 123 456');
  await expect(rowNames(page)).toHaveText(['Luan G.', 'Luan Gashi']);
  expect(apiCalls).toEqual([]);
});

test('creates and edits leads in memory; a reload restores the dataset', async ({ page }) => {
  const token = uniqueToken();
  await page.goto('/dashboard');
  await page.getByRole('link', { name: 'New lead' }).click();
  const dialog = leadDialog(page);
  await dialog.getByLabel('Full name').fill(`Mock ${token}`);
  await dialog.getByLabel('Email').fill('arta@email.com'); // same email as lead 5
  await dialog.getByLabel('Phone').fill(uniquePhone());
  await choose(dialog.getByRole('combobox', { name: 'Source' }), 'Facebook');
  await dialog.getByLabel('Lead value').fill('1200');
  await dialog.getByRole('button', { name: 'Create lead' }).click();
  await expect(page.getByRole('status')).toContainText('Lead created');
  await expect(dialog).toBeHidden(); // saved: the dialog closed
  const row = page.locator('tbody tr').filter({ hasText: `Mock ${token}` });
  await expect(row).toContainText('Possible duplicate');

  await rowNames(page).filter({ hasText: `Mock ${token}` }).click();
  await dialog.getByLabel('Full name').fill(`Mock ${token} edited`);
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toContainText('Lead saved');
  await expect(dialog).toBeHidden();
  await expect(rowNames(page).filter({ hasText: `Mock ${token} edited` })).toHaveCount(1);

  // In-app navigation keeps the in-memory data.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Overview' }).click();
  await expect.poll(() => kpiValue(page, 'Total leads')).toBe(26);

  await page.reload();
  await expect.poll(() => kpiValue(page, 'Total leads')).toBe(25);
});

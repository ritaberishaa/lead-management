import { expect, test } from '@playwright/test';
import { choose, leadDialog, rowNames } from '../support/leads';

/**
 * Read-only checks against the five assignment leads plus twenty demo leads. This project runs before the
 * journeys (which add leads), on a database created fresh for this run.
 */

test('the dashboard shows the statistics of the assignment and demo dataset', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/dashboard$/);
  const figures = page.getByRole('region', { name: 'Key figures' });
  await expect(figures.getByRole('link', { name: /^Total leads 25 / })).toBeVisible();
  await expect(figures.getByRole('link', { name: /^New 6 / })).toBeVisible();
  await expect(figures.getByRole('link', { name: /^In progress 7 / })).toBeVisible();
  await expect(figures.getByRole('link', { name: /^Won 6 / })).toBeVisible();
  await expect(figures.getByRole('link', { name: /^Lost 6 / })).toBeVisible();
  await expect(figures.getByRole('link', { name: /^Overdue follow-ups 5 / })).toBeVisible();
  await expect(figures).toContainText('Conversion rate');
  await expect(figures).toContainText('50%');
  await expect(figures).toContainText('6 won of 12 closed');
});

test('search, filters and sorting narrow and order the list, and live in the URL', async ({ page }) => {
  await page.goto('/leads');
  await expect(rowNames(page)).toHaveCount(20);

  await page.getByRole('searchbox', { name: /Search leads/ }).fill('luan');
  await expect(rowNames(page)).toHaveText(['Luan G.', 'Luan Gashi']);
  await expect(page).toHaveURL(/search=luan/);

  await page.getByRole('searchbox', { name: /Search leads/ }).fill('');
  await choose(page.getByRole('combobox', { name: 'Filter by status' }), 'In progress');
  await choose(page.getByRole('combobox', { name: 'Sort leads' }), 'Lowest value');
  await expect(rowNames(page)).toHaveText(['Petrit Halili', 'Fisnik Shala', 'Arta Morina', 'Nora Kelmendi', 'Era Morina', 'Luan G.', 'Alban Berisha']);
  await expect(page).toHaveURL(/status=in_progress/);
  await expect(page).toHaveURL(/sortBy=value&sortDirection=asc/);

  await page.getByRole('button', { name: 'Overdue' }).click();
  await choose(page.getByRole('combobox', { name: 'Filter by advisor' }), 'Unassigned');
  await expect(rowNames(page)).toHaveText(['Arta Morina']);

  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(rowNames(page)).toHaveCount(20);
});

test('a phone number in another format finds the same lead', async ({ page }) => {
  await page.goto('/leads?search=044%20123%20456');

  await expect(rowNames(page)).toHaveText(['Luan G.', 'Luan Gashi']);
});

test('lead details show the computed fields and both warning badges', async ({ page }) => {
  await page.goto('/leads?search=luan');
  await rowNames(page).filter({ hasText: 'Luan G.' }).click();

  await expect(page).toHaveURL(/\/leads\/2\?search=luan$/); // the list keeps its search behind the dialog
  const dialog = page.getByRole('dialog', { name: 'Luan G.' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Possible duplicate')).toBeVisible();
  await expect(dialog.getByText('Follow-up overdue')).toBeVisible();
  await expect(dialog.getByLabel('Full name')).toHaveValue('Luan G.');
  await expect(dialog.getByRole('combobox', { name: 'Status' })).toHaveText('In progress');
});

test('a deep link with filters survives a reload and the back and forward buttons', async ({ page }) => {
  const url = '/leads?search=luan&status=in_progress&sortBy=value&sortDirection=asc';
  await page.goto(url);
  await expect(rowNames(page)).toHaveText(['Luan G.']);

  await page.reload();
  await expect(rowNames(page)).toHaveText(['Luan G.']);

  await rowNames(page).first().click();
  await expect(page).toHaveURL(/\/leads\/2\?/);

  await page.goBack();
  await expect(page).toHaveURL(url);
  await expect(leadDialog(page)).toBeHidden();
  await expect(page.getByRole('combobox', { name: 'Filter by status' })).toHaveText('In progress');
  await expect(rowNames(page)).toHaveText(['Luan G.']);

  await page.goForward();
  await expect(page.getByRole('dialog', { name: 'Luan G.' })).toBeVisible();

  // A reload keeps both the open lead and the filtered list behind it.
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Luan G.' })).toBeVisible();
  await expect(rowNames(page)).toHaveText(['Luan G.']);
});

test('a page number far past the end shows the last page instead of an error', async ({ page }) => {
  await page.goto('/leads?page=2147483647');

  await expect(rowNames(page)).toHaveCount(5);
  await expect(page).toHaveURL(/\/leads\?page=2$/); // corrected to the final page
});

test('the default seed spans two pages without adding or editing any leads', async ({ page }) => {
  await page.goto('/leads');
  await expect(rowNames(page)).toHaveCount(20);
  await expect(page.getByText('Showing 1–20 of 25')).toBeVisible();
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(rowNames(page)).toHaveText(['Arta Morina', 'Luan G.', 'Luan Gashi', 'Mentor Shala', 'Elira Berisha']);
  await expect(page.getByText('Showing 21–25 of 25')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
});

test('advisor performance shows every advisor and leaves out unassigned leads', async ({ page }) => {
  await page.goto('/advisors');

  const table = page.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(4); // header + 3 advisors
  await expect(table.getByRole('row', { name: /Blerta Gashi/ })).toContainText('100%');
});

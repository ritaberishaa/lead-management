import { expect, test } from '@playwright/test';
import { rowNames } from '../support/leads';

/**
 * Read-only checks against the five seeded assignment leads. This project runs before the
 * journeys (which add leads), on a database created fresh for this run.
 */

test('the dashboard shows the statistics of the assignment dataset', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/dashboard$/);
  const figures = page.getByRole('region', { name: 'Key figures' });
  await expect(figures.getByRole('link', { name: /^Total leads 5 / })).toBeVisible();
  await expect(figures.getByRole('link', { name: /^New 1 / })).toBeVisible();
  await expect(figures.getByRole('link', { name: /^In progress 2 / })).toBeVisible();
  await expect(figures.getByRole('link', { name: /^Won 1 / })).toBeVisible();
  await expect(figures.getByRole('link', { name: /^Lost 1 / })).toBeVisible();
  await expect(figures.getByRole('link', { name: /^Overdue follow-ups 3 / })).toBeVisible();
  await expect(figures).toContainText('Conversion rate');
  await expect(figures).toContainText('50%');
  await expect(figures).toContainText('1 won of 2 closed');
});

test('search, filters and sorting narrow and order the list, and live in the URL', async ({ page }) => {
  await page.goto('/leads');
  await expect(rowNames(page)).toHaveCount(5);

  await page.getByRole('searchbox', { name: /Search leads/ }).fill('luan');
  await expect(rowNames(page)).toHaveText(['Luan G.', 'Luan Gashi']);
  await expect(page).toHaveURL(/search=luan/);

  await page.getByRole('searchbox', { name: /Search leads/ }).fill('');
  await page.getByLabel('Filter by status').selectOption({ label: 'In progress' });
  await page.getByLabel('Sort leads').selectOption({ label: 'Lowest value' });
  await expect(rowNames(page)).toHaveText(['Arta Morina', 'Luan G.']);
  await expect(page).toHaveURL(/status=in_progress/);
  await expect(page).toHaveURL(/sortBy=value&sortDirection=asc/);

  await page.getByRole('button', { name: 'Overdue' }).click();
  await page.getByLabel('Filter by advisor').selectOption({ label: 'Unassigned' });
  await expect(rowNames(page)).toHaveText(['Arta Morina']);

  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(rowNames(page)).toHaveCount(5);
});

test('a phone number in another format finds the same lead', async ({ page }) => {
  await page.goto('/leads?search=044%20123%20456');

  await expect(rowNames(page)).toHaveText(['Luan G.', 'Luan Gashi']);
});

test('lead details show the computed fields and both warning badges', async ({ page }) => {
  await page.goto('/leads');
  await rowNames(page).filter({ hasText: 'Luan G.' }).click();

  await expect(page).toHaveURL(/\/leads\/2$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Luan G.' })).toBeVisible();
  await expect(page.getByText('Possible duplicate').first()).toBeVisible();
  await expect(page.getByText('Follow-up overdue').first()).toBeVisible();
  await expect(page.getByLabel('Full name')).toHaveValue('Luan G.');
  await expect(page.getByLabel('Status')).toHaveValue(/in_progress/);
});

test('a deep link with filters survives a reload and the back and forward buttons', async ({ page }) => {
  const url = '/leads?status=in_progress&sortBy=value&sortDirection=asc';
  await page.goto(url);
  await expect(rowNames(page)).toHaveText(['Arta Morina', 'Luan G.']);

  await page.reload();
  await expect(rowNames(page)).toHaveText(['Arta Morina', 'Luan G.']);

  await rowNames(page).first().click();
  await expect(page).toHaveURL(/\/leads\/5$/);

  await page.goBack();
  await expect(page).toHaveURL(url);
  await expect(page.getByLabel('Filter by status')).toHaveValue('in_progress');
  await expect(rowNames(page)).toHaveText(['Arta Morina', 'Luan G.']);

  await page.goForward();
  await expect(page.getByRole('heading', { level: 1, name: 'Arta Morina' })).toBeVisible();
});

test('a page number far past the end shows the last page instead of an error', async ({ page }) => {
  await page.goto('/leads?page=2147483647');

  await expect(rowNames(page)).toHaveCount(5);
  await expect(page).toHaveURL(/\/leads$/); // corrected to page 1, the default, so the parameter is dropped
});

test('advisor performance shows every advisor and leaves out unassigned leads', async ({ page }) => {
  await page.goto('/advisors');

  const table = page.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(4); // header + 3 advisors
  await expect(table.getByRole('row', { name: /Blerta Gashi/ })).toContainText('100%');
});

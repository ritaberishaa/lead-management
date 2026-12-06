import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** Automated WCAG 2.1 A/AA checks (axe-core) on every page, on desktop and on a phone. */

const pages = [
  { name: 'dashboard', path: '/dashboard', ready: 'Key figures' },
  { name: 'leads', path: '/leads', ready: 'Leads' },
  { name: 'lead details', path: '/leads/2', ready: 'Lead' },
  { name: 'new lead', path: '/leads/new', ready: 'Lead' },
  { name: 'advisors', path: '/advisors', ready: 'Advisors' },
];

for (const viewport of [
  { label: 'desktop', width: 1440, height: 900 },
  { label: 'phone', width: 390, height: 844 },
]) {
  test.describe(viewport.label, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    for (const target of pages) {
      test(`${target.name} has no WCAG 2.1 A/AA violations`, async ({ page }) => {
        await page.goto(target.path);
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
        await page.waitForLoadState('networkidle');

        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        const summary = results.violations.map((violation) => ({
          rule: violation.id,
          impact: violation.impact,
          targets: violation.nodes.slice(0, 5).map((node) => node.target.join(' ')),
          sample: violation.nodes[0]?.failureSummary,
        }));
        expect(summary).toEqual([]);
      });
    }
  });
}

test('the new-lead form with validation errors has no violations', async ({ page }) => {
  await page.goto('/leads/new');
  await page.getByRole('button', { name: 'Create lead' }).click();
  await expect(page.getByText('Full name is required.')).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('the leads list and a lead can be used with the keyboard only, with a visible focus', async ({ page }) => {
  await page.goto('/leads?search=elira');
  await expect(page.locator('tbody tr')).toHaveCount(1);

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/leads\?search=elira$/); // stays on the page
  await expect(page.locator('main')).toBeFocused();

  // Tab forward until the lead's link in the table has focus, then open it with Enter.
  const leadLink = page.locator('tbody a').first();
  for (let presses = 0; presses < 40 && !(await leadLink.evaluate((link) => link === document.activeElement)); presses++) {
    await page.keyboard.press('Tab');
  }
  await expect(leadLink).toBeFocused();
  const focusStyle = await leadLink.evaluate((link) => getComputedStyle(link).outlineStyle);
  expect(focusStyle).not.toBe('none');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/leads\/3\?search=elira$/);

  // The dialog's fields are reachable and show a focus indicator.
  const fullName = page.getByLabel('Full name');
  for (let presses = 0; presses < 40 && !(await fullName.evaluate((input) => input === document.activeElement)); presses++) {
    await page.keyboard.press('Tab');
  }
  await expect(fullName).toBeFocused();
  expect(await fullName.evaluate((input) => getComputedStyle(input).boxShadow)).not.toBe('none');

  // Escape closes the dialog and returns focus to the lead's link.
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/leads\?search=elira$/);
  await expect(leadLink).toBeFocused();
});

test('the confirmation dialog has no violations', async ({ page }) => {
  await page.goto('/leads/2');
  await page.getByRole('dialog').getByLabel('Full name').fill('Edited');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog')).toBeVisible();
  // Let the fade-in finish: halfway through it, the colours are not yet the final ones.
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState === 'finished'));

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

test('an open dropdown list has no violations and can be used with the keyboard', async ({ page }) => {
  await page.goto('/leads/2');
  const status = page.getByRole('dialog').getByRole('combobox', { name: 'Status' });
  await expect(status).toHaveText('In progress');
  await status.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox', { name: 'Status' })).toBeVisible();
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState === 'finished'));

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual([]);

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('Won');
  await expect(status).toBeFocused();
  await expect(page.getByRole('listbox', { name: 'Status' })).toBeHidden();
});

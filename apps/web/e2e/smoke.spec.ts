import { expect, test } from '@playwright/test';

test('home opens, and Swedish stays after a reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('radio', { name: 'Easy' })).toBeVisible();

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Language').selectOption('sv');
  await expect(page.getByRole('heading', { name: 'Inställningar' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'sv');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Inställningar' })).toBeVisible();
  await page.getByRole('button', { name: 'Tillbaka' }).click();
  await expect(page.getByRole('radio', { name: 'Lätt' })).toBeVisible();
});

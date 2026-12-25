import { expect, test } from '@playwright/test';
import { asked, open, question, tapCountry, yes } from './support/game.ts';

test('a map that couldn’t be downloaded comes at another try', async ({ page }) => {
  const countries = /\/shapes[.-][^/]*(?:js|json)/;
  await page.route(countries, (route) => route.abort('failed'));
  await open(page, 'Easy', 'Find on the map', 'The Nordics');
  await expect(page.getByRole('alert')).toContainText('Couldn’t show the map');

  await page.unroute(countries);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('alert')).toBeHidden();
  const code = await asked(page);
  await tapCountry(page, code);
  await expect(question(page)).toContainText(yes(code));
});

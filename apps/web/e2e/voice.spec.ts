import { expect, test } from '@playwright/test';
import { inSentence } from './support/countryData.ts';
import { asked, flagChoice, listen, open, question, yes } from './support/game.ts';

test('with the sound off nothing is said, and a screen reader is told instead', async ({ page }) => {
  const said = await listen(page);
  await open(page, 'Easy', 'Find the flag');
  const code = await asked(page);
  await page.getByRole('button', { name: 'Sound' }).click();
  const before = (await said()).length;
  expect(before).toBeGreaterThan(0);

  await question(page).click();
  await (await flagChoice(page, code)).click();
  await expect(page.locator('[aria-live]')).toHaveText(yes(code));
  const next = await asked(page);
  await expect(page.locator('[aria-live]')).toHaveText(`Can you find ${inSentence(next)}?`);
  expect(await said()).toHaveLength(before);

  await page.getByRole('button', { name: 'Sound' }).click();
  await question(page).click();
  expect((await said()).at(-1)).toBe(`Can you find ${inSentence(next)}?`);
  await expect(page.locator('[aria-live]')).toHaveText('');
});

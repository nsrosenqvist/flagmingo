import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * A child's press near a piece's top edge, held as a finger is: the piece sinks away from under it, and the press still counts.
 * Held until the piece has sunk: its transitions (styles.css) have run, which asking for them starts where they are due.
 */
async function pressNearTop(page: Page, piece: Locator): Promise<void> {
  const box = (await piece.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 2);
  await page.mouse.down();
  await piece.evaluate((element) => Promise.all(element.getAnimations().map((moving) => moving.finished)));
  await expect(piece).toHaveCSS('translate', /^0px [1-9]/);
  await page.mouse.up();
}

test('a press on the top edge of a card, a round button and a button with words counts, though the piece sinks', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('radio', { name: 'Easy' })).toBeVisible();

  await pressNearTop(page, page.getByRole('button', { name: 'Settings' }));
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

  // The player's part of the world, whatever it is here: the one button with words that opens a dialog.
  await pressNearTop(page, page.locator('button[aria-haspopup="dialog"]'));
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: 'Back' }).click();

  await pressNearTop(page, page.getByRole('button', { name: 'Find the flag', exact: true }));
  await expect(page.getByRole('radio', { name: 'Easy' })).toBeHidden();
});

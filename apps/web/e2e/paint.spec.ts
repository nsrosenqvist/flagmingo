import type { ColorName, Paint } from '@flags/domain';
import { expect, test, type Page } from '@playwright/test';
import { countryWhere, flagColorNames, flagColors, flagLayout, whose } from './support/countryData.ts';
import { listen, open, playAgain, question, reply } from './support/game.ts';

const LAYOUTS = { horizontal: 'Stripes going across', vertical: 'Stripes going up and down', cross: 'A cross', disc: 'A circle' } as const;
const inSentence = (color: string) => color.replace('-', ' ');
const swatch = (color: string) => color.charAt(0).toUpperCase() + inSentence(color).slice(1);

/** Waits for a question about a flag, and gives the flag's country. */
async function asked(page: Page, words: RegExp): Promise<string> {
  await expect(question(page)).toContainText(words);
  // A long name is written breakable at its syllables.
  const text = (await question(page).innerText()).replaceAll('\u00AD', '');
  return countryWhere((code) => text.includes(` ${whose(code)} flag`));
}

/** Taps a part as a finger does: where most of it is, away from its neighbors. */
async function tapPart(page: Page, index: number): Promise<void> {
  const [x, y] = await page.locator('[data-paint-board]').evaluate((board, part) => {
    const box = board.getBoundingClientRect();
    const inside: [number, number][] = [];
    const outside: [number, number][] = [];
    const steps = 40;
    for (let column = 0; column < steps; column++) {
      for (let row = 0; row < steps; row++) {
        const point: [number, number] = [box.left + ((column + 0.5) * box.width) / steps, box.top + ((row + 0.5) * box.height) / steps];
        const at = document
          .elementFromPoint(...point)
          ?.closest('[data-part]')
          ?.getAttribute('data-part');
        (at === String(part) ? inside : outside).push(point);
      }
    }
    const room = ([x, y]: [number, number]) => Math.min(...outside.map(([u, v]) => (u - x) ** 2 + (v - y) ** 2));
    return inside.reduce((best, point) => (room(point) > room(best) ? point : best));
  }, index);
  await page.mouse.click(x, y);
}

/** Colors each part of the flag in its own color, by what the swatches are called: on easy they are in the flag's shades. */
async function colorIn(page: Page, code: string, colors: readonly ColorName[]): Promise<void> {
  for (const [index, color] of colors.entries()) {
    await page.getByRole('button', { name: swatch(color), exact: true }).click();
    await tapPart(page, index);
  }
  await expect(question(page)).toContainText(`Yes! That’s ${whose(code)} flag.`);
}

test('Color the flag on easy: a color is named as it is picked, a part shows its own color for a moment, five flags end the round', async ({ page }) => {
  await page.clock.install();
  const said = await listen(page);
  await open(page, 'Easy', 'Color the flag');
  let code = await asked(page, /Can you color .+ flag\?/);
  expect((await said()).at(-1)).toBe(`Can you color ${whose(code)} flag?`);
  await expect(page.getByRole('img', { name: 'The flag to copy' })).toBeVisible();

  await tapPart(page, 0);
  await expect.poll(async () => (await said()).at(-1)).toBe('Pick a color first.');
  await expect(reply(page)).toHaveText('Pick a color first.');
  await expect(page.locator('[data-pointed]')).toBeVisible();

  const [first] = flagColorNames(code);
  const other = (await page.locator('button[data-color]').evaluateAll((swatches) => swatches.map((each) => each.getAttribute('data-color')!))).find(
    (color) => !flagColors(code).includes(color as Paint),
  )!;
  await page.getByRole('button', { name: swatch(other), exact: true }).click();
  expect((await said()).at(-1)).toBe(swatch(other));
  await tapPart(page, 0);
  await expect.poll(async () => (await said()).at(-1)).toBe(`This part is ${inSentence(first!)}.`);
  await expect(reply(page)).toHaveText(`This part is ${inSentence(first!)}.`);
  await expect(page.locator('[data-slip-badge]')).toBeVisible();
  await page.clock.fastForward(1500);
  await expect(page.locator('[data-part="0"]')).toHaveAttribute('data-state', 'blank');

  for (let finished = 1; finished <= 5; finished++) {
    await colorIn(page, code, flagColorNames(code));
    await page.clock.fastForward(1500);
    if (finished < 5) code = await asked(page, /Can you color .+ flag\?/);
  }
  await playAgain(page, 5);
});

test('Color the flag on hard: what the flag looks like comes first, then all its colors, ten times', async ({ page }) => {
  await page.clock.install();
  const said = await listen(page);
  await open(page, 'Hard', 'Color the flag');
  for (let finished = 1; finished <= 10; finished++) {
    const code = await asked(page, /What does .+ flag look like\?/);
    const right = LAYOUTS[flagLayout(code)];
    if (finished === 1) {
      const name = (await page.locator(`button[data-layout]:not([aria-label="${right}"])`).first().getAttribute('aria-label'))!;
      await page.getByRole('button', { name, exact: true }).click();
      await expect.poll(async () => (await said()).at(-1)).toBe(`That one has ${name.charAt(0).toLowerCase()}${name.slice(1)}.`);
      await expect(reply(page)).toHaveText(`That one has ${name.charAt(0).toLowerCase()}${name.slice(1)}.`);
      await expect(page.getByRole('button', { name: `${name}, not this one` })).toBeDisabled();
    }
    await page.getByRole('button', { name: right, exact: true }).click();
    await expect(page.locator('button[data-layout][data-state="right"]')).toBeVisible();
    await page.clock.fastForward(1500);
    await colorIn(page, code, flagColors(code));
    if (finished === 1) expect(await said()).toContain(swatch(flagColors(code).at(-1)!));
    await page.clock.fastForward(1500);
  }
  await expect(page.getByText('9 of 10 right at the first try')).toBeVisible();
  await playAgain(page, 10);
});

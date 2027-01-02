import { expect, test } from '@playwright/test';
import { inSentence, nameOf } from './support/countryData.ts';
import { asked, flagChoice, flagIn, listen, open, playAgain, question, reply, tapCountry, turnOver, yes } from './support/game.ts';

test('Find the flag: a wrong flag is taught and put out of play, and five found ones end the round', async ({ page }) => {
  await page.clock.install();
  const said = await listen(page);
  await open(page, 'Easy', 'Find the flag');
  let code = await asked(page);
  expect(await said()).toEqual(['Find the flag.', 'Easy', `Can you find ${inSentence(code)}?`]);

  const right = await flagChoice(page, code);
  const wrong = page.getByRole('button', { name: (await right.getAttribute('aria-label')) === 'Flag 1' ? 'Flag 2' : 'Flag 1' });
  const other = await flagIn(wrong);
  await wrong.click();
  // What a tap came to is said, and written for a moment in the top bar, not in the question.
  await expect.poll(async () => (await said()).at(-1)).toBe(`That’s ${inSentence(other)}.`);
  await expect(reply(page)).toHaveText(`That’s ${inSentence(other)}.`);
  await expect(question(page)).not.toContainText('That’s');
  await expect(page.getByRole('button', { name: `${nameOf(other)}, not this one` })).toBeDisabled();

  for (let found = 1; found <= 5; found++) {
    await (await flagChoice(page, code)).click();
    await expect(question(page)).toContainText(yes(code));
    await page.clock.fastForward(1500);
    if (found < 5) code = await asked(page);
  }
  await playAgain(page, 5);
  await asked(page);
});

test('Whose flag?: the flag on the board is named, ten times', async ({ page }) => {
  await page.clock.install();
  await open(page, 'Medium', 'Whose flag?', 'Europe');
  for (let found = 1; found <= 10; found++) {
    await expect(question(page)).toContainText('Which country is this?');
    const code = await flagIn(page.getByRole('main'));
    await page.getByRole('button', { name: nameOf(code), exact: true }).click();
    await expect(question(page)).toContainText(yes(code));
    // The next question comes by itself.
    await page.clock.fastForward(1500);
  }
  await expect(page.getByText('10 of 10 right at the first try')).toBeVisible();
  await playAgain(page, 10);
});

test('Which flag?: the country named is lit up, its flag is picked, a wrong one is named, and five end the round', async ({ page }) => {
  await page.clock.install();
  const said = await listen(page);
  await open(page, 'Easy', 'Which flag?', 'The Nordics');
  const whichFlag = (name: string) => `Which flag does ${name} have?`;
  for (let found = 1; found <= 5; found++) {
    const code = await asked(page, whichFlag);
    if (found === 1) expect((await said()).at(-1)).toBe(`The Nordics. ${whichFlag(inSentence(code))}`);
    await expect(page.getByRole('region', { name: `A map that shows where ${inSentence(code)} is` })).toBeVisible();
    // A wrong flag first: it is named, and out of play.
    const choices = await Promise.all((await page.getByRole('button', { name: /^Flag \d/ }).all()).map(flagIn));
    const other = choices.find((one) => one !== code)!;
    await (await flagChoice(page, other)).click();
    await expect.poll(async () => (await said()).at(-1)).toBe(`That’s ${inSentence(other)}.`);
    await expect(reply(page)).toHaveText(`That’s ${inSentence(other)}.`);
    await expect(page.getByRole('button', { name: `${nameOf(other)}, not this one` })).toBeDisabled();
    await (await flagChoice(page, code)).click();
    await expect(question(page)).toContainText(yes(code));
    await page.clock.fastForward(1500);
  }
  await playAgain(page, 5);
});

// On the real clock, the one whole game that is: the pause after a right answer passes as it does for a player, and the map draws in
// its own time.
test('Find on the map: a country found is out of play, and the round ends when all are', async ({ page }) => {
  const said = await listen(page);
  await open(page, 'Easy', 'Find on the map', 'The Nordics');
  const found: string[] = [await asked(page)];
  await tapCountry(page, found[0]!);
  await expect(question(page)).toContainText(yes(found[0]!));

  const second = await asked(page);
  // Two misses would point the answer out: taps on the one found aren't any.
  await tapCountry(page, found[0]!);
  await tapCountry(page, found[0]!);
  const wrong = ['SE', 'NO', 'FI', 'IS', 'DK'].find((code) => code !== second && code !== found[0])!;
  await tapCountry(page, wrong);
  await expect.poll(async () => (await said()).at(-1)).toBe(`That’s ${inSentence(wrong)}.`);
  await expect(reply(page)).toHaveText(`That’s ${inSentence(wrong)}.`);
  await expect(question(page)).not.toContainText('Here is');

  for (let code = second; ; code = await asked(page)) {
    await tapCountry(page, code);
    await expect(question(page)).toContainText(yes(code));
    if (found.push(code) === 5) break;
  }
  expect(new Set(found).size).toBe(5);
  await playAgain(page, 5);
});

test('Which country?: a name is written, pointed out after two misses, and the field is ready for the next', async ({ page, isMobile }) => {
  const said = await listen(page);
  await open(page, 'Hard', 'Which country?', 'Europe');
  const field = page.getByRole('textbox', { name: 'The country’s name' });
  if (!isMobile) await expect(field).toBeFocused();
  await field.fill('Xyzzy');
  await field.press('Enter');
  await expect.poll(async () => (await said()).at(-1)).toBe('There’s no country with that name.');
  await expect(reply(page)).toHaveText('There’s no country with that name.');
  await field.fill('Japan');
  await field.press('Enter');
  await expect.poll(async () => (await said()).at(-1)).toBe('That’s Japan.');
  await expect(reply(page)).toHaveText('That’s Japan.');
  const hint = page.getByRole('button', { name: /^It’s / });
  if (!(await hint.isVisible())) {
    await field.fill('Brazil');
    await field.press('Enter');
  }
  const name = (await hint.innerText()).replace('It’s ', '');
  await field.fill(name);
  await field.press('Enter');
  await expect(question(page)).toContainText(`Yes! `);
  await expect(question(page)).toContainText('Which country is this?');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('');
});

test('Which country?: over the keyboard, where the bar is the question alone, a wrong name is still written', async ({ page }) => {
  await open(page, 'Hard', 'Which country?', 'Europe');
  // A phone's width with its keyboard up: the top bar keeps only the question, and the reply its own place under it.
  await page.setViewportSize({ width: 412, height: 420 });
  const field = page.getByRole('textbox', { name: 'The country’s name' });
  // Only a field with the focus has a keyboard: without one the way out stays, however low the window.
  await field.blur();
  await expect(page.getByRole('button', { name: 'Back' })).toBeVisible();
  await field.focus();
  await expect(page.getByRole('button', { name: 'Back' })).toBeHidden();
  await field.fill('Japan');
  await field.press('Enter');
  await expect(reply(page)).toBeVisible();
  await expect(reply(page)).toHaveText('That’s Japan.');
  await expect(question(page)).toBeVisible();
});

test('Find pairs: cards face down tell nothing, and every pair found ends the game', async ({ page }) => {
  await page.clock.install();
  await open(page, 'Easy', 'Find pairs');
  const board = page.getByRole('main');
  const down = board.getByRole('button', { name: /^Card \d$/ });
  await expect(down).toHaveCount(6);
  await expect(board.locator('img')).toHaveCount(0);

  const seen = new Map<string, number>();
  const turn = (n: number) => turnOver(board.getByRole('button').nth(n - 1));
  // Every card once, two at a time; then each pair that wasn't met.
  const pairs: [number, number][] = [];
  for (let n = 1; n <= 6; n += 2) {
    const [one, two] = [await turn(n), await turn(n + 1)];
    const cards = [
      [one, n],
      [two, n + 1],
    ] as const;
    if (one !== two) {
      for (const [code, card] of cards) {
        if (seen.has(code)) pairs.push([seen.get(code)!, card]);
        else seen.set(code, card);
      }
      await page.clock.fastForward(1500);
      await expect(board.getByRole('button', { name: nameOf(one), exact: true })).toBeHidden();
    }
  }
  for (const [one, two] of pairs) {
    expect(await turn(one)).toBe(await turn(two));
  }
  await page.clock.fastForward(1500);
  await playAgain(page, 3);
  await expect(down).toHaveCount(6);
});

test('Learn the flags: a flag says its name, and the flags found in the games are kept', async ({ page }) => {
  const said = await listen(page);
  await open(page, 'Easy', 'Learn the flags');
  await page.getByRole('button', { name: 'Iceland' }).click();
  expect((await said()).at(-1)).toBe('Iceland');
  await page.getByRole('button', { name: 'Flags you found' }).click();
  await expect(page.getByRole('dialog').getByText('The flags you find in the games end up here.')).toBeVisible();

  await open(page, 'Easy', 'Find on the map', 'The Nordics');
  const code = await asked(page);
  await tapCountry(page, code);
  await expect(question(page)).toContainText('Yes!');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Learn the flags' }).click();
  await page.getByRole('button', { name: 'Flags you found' }).click();
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveText([nameOf(code)]);
});

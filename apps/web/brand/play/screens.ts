import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { flagColorNames } from '../../e2e/support/countryData.ts';
import { flagOf, inLocale, reply, turnOver } from '../../e2e/support/game.ts';
import { asLabel } from '../../e2e/support/words.ts';
import { captionsOf, SHOTS, type Shot } from './captions.ts';
import { deviceLanguageOf, requestedCaptions, requestedLocales, requestedOut, requestedShots } from './request.ts';
import { framer } from './stage.ts';

/**
 * Google Play's screenshots: the game as a player meets it, in each locale asked for, on the device of the project (playwright.config.ts).
 * Run by `../store.sh`. Which pictures to take is here; the game is driven as the e2e suite drives it (`e2e/support/game.ts`), by roles
 * and the words the app shows in that language, never by how it looks, so a new look needs no change. Its seed asks the same questions
 * every run. A phone's are framed with their captions (`stage.ts`, `captions.ts`) unless the bare screens are asked for; a tablet's are
 * always bare (playwright.config.ts).
 */
const out = requestedOut();
const captioned = requestedCaptions();
/** The shots asked for (`store.sh --shots`): every one but after a change that only some screens show. Each step opens its own screen. */
const shots = requestedShots();
const wants = (shot: Shot): boolean => shots.includes(shot);

/**
 * Waits until nothing on the screen changes any more (fonts, flags, the map's tiles, a card turning), and keeps that picture. What a tap
 * came to ("Red") stands still over the board for seconds, so it is waited out first: it is hidden from roles (`ReplyToast.vue`), and
 * found by its own mark.
 */
async function still(page: Page): Promise<Buffer> {
  await expect(reply(page), 'the last reply has faded').toHaveCount(0, { timeout: 10_000 });
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() => [...document.images].every((image) => image.complete)), { message: 'every picture loaded' }).toBe(true);
  let before = await page.screenshot({ animations: 'disabled' });
  for (let tries = 0; ; tries++) {
    await page.waitForTimeout(400);
    const now = await page.screenshot({ animations: 'disabled' });
    if (now.equals(before)) break;
    if (tries === 25) throw new Error(`${page.url()}: the screen never stood still`);
    before = now;
  }
  return before;
}

/** How far into the confetti's fall (`confetti-burst` in styles.css, 2.4 s) the end's picture stops it: thrown up and wide, not yet falling. */
const BURST_AT_MS = 700;

/**
 * Stops each bit of the end's confetti as it starts, at `BURST_AT_MS` of its own time, so the picture holds the burst at its widest and
 * the screen stands still. A bit stopped by a playback rate of 0 is one that Playwright's screenshots leave as it is; it is found by its
 * animation's name, as the confetti is decoration that no role names.
 */
async function stopBurst(page: Page): Promise<void> {
  await page.evaluate((at) => {
    document.addEventListener('animationstart', (event) => {
      if (event.animationName !== 'confetti-burst' || !(event.target instanceof Element)) return;
      for (const animation of event.target.getAnimations()) {
        animation.playbackRate = 0;
        animation.currentTime = at;
      }
    });
  }, BURST_AT_MS);
}

for (const locale of requestedLocales()) {
  test(`screenshots, ${locale}`, { tag: `@${locale}` }, async ({ browser }, info) => {
    const game = inLocale(locale);
    const { t } = game;
    const folder = `${out}/${locale}/${info.project.name}`;
    mkdirSync(folder, { recursive: true });
    // The device's language is the locale's, as a player's is: the game plays in it, and its home region (ADR 0003) follows it.
    const context = await browser.newContext({ ...info.project.use, locale: deviceLanguageOf(locale) });
    const page = await context.newPage();
    const captions = captionsOf(locale);
    // Framed with its caption on a device whose project asks for it, unless the bare screens were asked for everywhere.
    const frames = captioned && info.project.metadata['captioned'] === true ? await framer(browser, info.project.use) : undefined;
    /** Keeps the screen as it stands as a shot, framed with its caption or bare. */
    const shoot = async (shot: Shot) => {
      const path = `${folder}/${SHOTS.find((entry) => entry.shot === shot)!.file}.png`;
      const screen = await still(page);
      if (frames) await frames.frame(screen, captions[shot], path);
      else writeFileSync(path, screen);
    };

    const main = page.getByRole('main');
    const question = game.question(page);
    const flags = game.flags(page);
    const playAgain = page.getByRole('button', { name: t('play.again'), exact: true });

    // 1. Home: the games, the mascot at the top; in the device's language, which nothing stored overrides.
    if (wants('home')) {
      await page.goto('/');
      await expect(game.atHome(page, 'find-flag')).toBeVisible();
      await expect(page.locator('html'), "the game plays in the device's language").toHaveAttribute('lang', locale);
      await shoot('home');
    }

    // 2. A flag question: a name, and the flags of Europe to find it among.
    if (wants('flag')) {
      await game.open(page, 'medium', 'find-flag', 'europe');
      await expect(flags.first()).toBeVisible();
      await shoot('flag');
    }

    // 3. A map question: a country's name and flag, to find on the map of Europe.
    if (wants('map')) {
      await game.open(page, 'medium', 'map-find', 'europe');
      await page.waitForFunction(() => window.flagsMap !== undefined);
      await shoot('map');
    }

    // 4. Color the flag: the real flag to copy beside it, colored in but for its last part, that part's color picked.
    if (wants('paint')) {
      await game.open(page, 'easy', 'paint');
      const model = main.getByRole('img', { name: t('play.model'), exact: true });
      await expect(model).toBeVisible();
      const colors = flagColorNames(flagOf((await model.getAttribute('src'))!));
      for (const [index, color] of colors.entries()) {
        // A swatch is named by its color, written as a label, without the places it may break.
        const name = asLabel(t(`play.colors.${color}`).replaceAll('\u00AD', ''), locale);
        await main.getByRole('button', { name, exact: true }).click();
        if (index < colors.length - 1) await main.getByRole('button', { name: t('play.part', { n: index + 1 }), exact: true }).press('Enter');
      }
      await shoot('paint');
    }

    // 5. Pairs: two pairs found, and one more card turned.
    if (wants('pairs')) {
      await game.open(page, 'medium', 'pairs', 'europe');
      const cards = main.getByRole('button');
      await expect(cards.first(), 'the board holds the cards and nothing before them').toHaveAccessibleName(t('play.card', { n: 1 }));
      const turn = (n: number) => turnOver(cards.nth(n));
      // Two at a time, as a player turns them: a pair whose cards are both known first, else the next card not seen yet, and then its
      // twin where that was seen, else the card after it.
      const where = new Map<string, number[]>();
      const paired = new Set<string>();
      let next = 0;
      const look = async () => {
        const n = next++;
        const card = await turn(n);
        where.set(card, [...(where.get(card) ?? []), n]);
        return card;
      };
      while (paired.size < 2) {
        const known = [...where].find(([card, at]) => !paired.has(card) && at.length === 2);
        if (known) {
          const [card, [one, two]] = known as [string, [number, number]];
          await turn(one);
          await turn(two);
          paired.add(card);
          continue;
        }
        const first = await look();
        const [twin] = where.get(first)!;
        if (twin !== next - 1) {
          await turn(twin!);
          paired.add(first);
        } else if ((await look()) === first) paired.add(first);
      }
      await turn(next);
      await shoot('pairs');
    }

    // 6. The end of a round: the happy mascot and the flags found, in its burst of confetti. Each question answered right; the next comes
    // by itself after the answer has been shown. The confetti is motion, so this round is played with it, and each bit is stopped where
    // the burst stands as it starts (`stopBurst`), the same every run.
    if (wants('end')) {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await game.open(page, 'easy', 'find-flag');
      await stopBurst(page);
      while (!(await playAgain.isVisible())) {
        await expect(flags.first()).toBeVisible();
        const before = await question.innerText();
        await (await game.flagChoice(page, await game.asked(page))).click();
        await expect(question).not.toHaveText(before);
        const yes = await question.innerText();
        await expect(question.or(playAgain).first()).not.toHaveText(yes, { timeout: 10_000 });
      }
      await expect(playAgain).toBeVisible({ timeout: 15_000 });
      await expect
        .poll(() => page.evaluate(() => document.getAnimations().filter((animation) => animation.playbackRate === 0).length), {
          message: "the end's confetti stopped mid-burst",
        })
        .toBeGreaterThan(0);
      await shoot('end');
    }

    expect(readdirSync(folder).toSorted(), 'every shot asked for was taken, and no other').toEqual(
      SHOTS.filter(({ shot }) => wants(shot))
        .map(({ file }) => `${file}.png`)
        .toSorted(),
    );
    await frames?.close();
    await context.close();
  });
}

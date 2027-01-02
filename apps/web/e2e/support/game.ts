/// <reference lib="dom" />
import type { Locale, Region } from '@flags/countries';
import { hasChoices, LEVELS, levelsOf, MODES, type Level, type ModeId } from '@flags/domain';
import { expect, type Locator, type Page } from '@playwright/test';
import { inSentence, namesIn } from './countryData.ts';
import { wordsOf, type Words } from './words.ts';

/**
 * Driving the game as a player does, by roles and the words the screens show: the e2e suite plays it in en-US with the helpers exported
 * here, and the store's screenshots (`brand/play`) in every language through `inLocale`. The countries' names come from countryData.ts.
 *
 * These helpers find things by the app's own words, read from its locale files; they don't check those words. The specs' literal texts
 * ("Can you find …?", "Flag 1") do: keep them literal.
 */

/** Text, to be matched as it is inside a pattern. */
export const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Names that start with words with a number in them ("Flag {n}", "{n}. zászló"), any number: "Flag 2, this one" is one too, the right
 * flag hinted after a wrong one.
 */
function numbered(t: Words, key: string): RegExp {
  const mark = '\u0000';
  return new RegExp(`^${t(key, { n: mark }).split(mark).map(escaped).join('\\d+')}`);
}

/** Any round will do, as long as it is the same one every time. */
const SEED = 1;

/**
 * Opens a game as a player does, each by the words on it: the game at home, and on its page its level, where it has more than one, and the
 * place, or *Play* where there is none to choose. A game with nothing to choose is open by then.
 */
async function openBy(page: Page, t: Words, level: Level, mode: ModeId, place = t('home.play')): Promise<void> {
  await page.addInitScript((seed) => (window.flagsSeed = seed), SEED);
  await page.goto('/');
  await gameAtHome(page, t, mode).click();
  if (!hasChoices(mode)) return;
  if (levelsOf(mode).length > 1) {
    const option = page.getByRole('radio', { name: t(`home.levels.${level}`), exact: true });
    // The whole option takes the press, its word included: a radio button itself is there for the keyboard and screen readers alone.
    await page.locator('label').filter({ has: option }).click();
    await expect(option).toBeChecked();
  }
  await page.getByRole('button', { name: place, exact: true }).click();
}

/** A game's card at home. */
const gameAtHome = (page: Page, t: Words, mode: ModeId): Locator => page.getByRole('button', { name: t(`modes.${mode}`), exact: true });

/** Whose flag a picture's file is: `/flags/se.svg` is Sweden's. */
export const flagOf = (source: string): string => /\/([a-z]{2})(?:-[\w-]+)?\.svg/i.exec(source)![1]!.toUpperCase();

/** Whose flag a picture is: what a player sees and no name tells. */
export async function flagIn(place: Locator): Promise<string> {
  return flagOf((await place.locator('img').first().getAttribute('src'))!);
}

/**
 * Turns a pairs card over as a player does, and says whose flag it shows. Two unlike cards turn back by themselves after a pause
 * (`PAUSE_MS`), which a busy machine's round trip to read the card after the tap may outlast, so the flag is noted in the page as the
 * card shows it: a watcher set before the tap, read after it. It uses no timer, so it works the same under Playwright's installed clock.
 */
export async function turnOver(card: Locator): Promise<string> {
  const shown = await card.evaluateHandle((button) => ({
    // In an object, so that Playwright hands back the promise rather than waiting for it before the tap.
    source: new Promise<string>((resolve) => {
      const watcher = new MutationObserver(() => {
        const source = button.querySelector('img')?.getAttribute('src');
        if (!source) return;
        watcher.disconnect();
        resolve(source);
      });
      watcher.observe(button, { childList: true, subtree: true, attributes: true });
    }),
  }));
  await card.click();
  const source = await shown.evaluate((watched) => watched.source);
  await shown.dispose();
  return flagOf(source);
}

/** The game in one language: its words, its countries' names, and the parts of a screen found by them. */
export function inLocale(locale: Locale) {
  const t = wordsOf(locale);
  const names = namesIn(locale);
  const question = (page: Page): Locator => page.getByRole('button', { name: new RegExp(`${escaped(t('play.sayAgain'))}$`) });
  const flags = (page: Page): Locator => page.getByRole('button', { name: numbered(t, 'play.flag') });
  return {
    locale,
    t,
    /** The question: a press says it again. */
    question,
    /** The choices in a game of flags: "Flag 1"…, hinted or not. */
    flags,
    /** A game's card at home, which shows that home is open. */
    atHome: (page: Page, mode: ModeId): Locator => gameAtHome(page, t, mode),
    /** Opens a game at a level, by the words its buttons show in this language. */
    open: (page: Page, level: Level, mode: ModeId, region?: Region['id']): Promise<void> =>
      openBy(page, t, level, mode, region === undefined ? undefined : t(`regions.${region}`)),
    /** Waits for a question that names a country, worded as `ask` words it, and gives the country's code. */
    async asked(page: Page, ask = (name: string): string => t('spoken.find', { name })): Promise<string> {
      await expect(question(page)).toContainText(ask('\n').split('\n')[0]!);
      // A long name is written breakable at its syllables.
      const text = (await question(page).innerText()).replaceAll('\u00AD', '');
      // Where the words around the name don't end it ("Niger" in "Nigeria"), the longest name is the one asked about.
      const named = Object.keys(names).filter((code) => text.includes(ask(names[code]!.sentence)));
      return named.sort((one, two) => names[two]!.sentence.length - names[one]!.sentence.length)[0]!;
    },
    /** The choice with a country's flag on it. */
    async flagChoice(page: Page, code: string): Promise<Locator> {
      for (const choice of await flags(page).all()) if ((await flagIn(choice)) === code) return choice;
      throw new Error(`No flag of ${code} to choose`);
    },
  };
}

/** The e2e suite's language. */
const en = inLocale('en-US');
export const { question, asked, flagChoice, atHome } = en;

/** What a right answer says. */
export const yes = (code: string): string => `Yes! ${inSentence(code).replace(/^the /, 'The ')}.`;

/** The browser in the tests has no voices: this one has, and tells what it was asked to say. */
export async function listen(page: Page): Promise<() => Promise<readonly string[]>> {
  await page.addInitScript(() => {
    const said: string[] = [];
    const voice = { lang: 'en-US', name: 'Test', voiceURI: 'test', localService: true, default: true };
    Object.assign(window, { said });
    Object.defineProperty(window, 'speechSynthesis', {
      value: Object.assign(new EventTarget(), {
        getVoices: () => [voice],
        speak: ({ text }: SpeechSynthesisUtterance) => said.push(text),
        cancel: () => undefined,
        resume: () => undefined,
      }),
    });
    // The real one takes none but the browser's own voices.
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        public constructor(public readonly text: string) {}
      },
    });
  });
  return () => page.evaluate(() => (window as unknown as { said: string[] }).said);
}

/** Opens a game as a player does: the game, its level, and the place where there is one to choose, by their English words. */
export function open(page: Page, level: 'Easy' | 'Medium' | 'Hard', game: string, place?: string): Promise<void> {
  const called = <T extends string>(ids: readonly T[], group: string, words: string): T => {
    const id = ids.find((one) => en.t(`${group}.${one}`) === words);
    if (id === undefined) throw new Error(`Nothing in ${group} is called “${words}”`);
    return id;
  };
  return openBy(page, en.t, called(LEVELS, 'home.levels', level), called(MODES, 'modes', game), place);
}

/** What a tap came to, written for a moment in the top bar as it is said. Hidden from a screen reader, which hears it from the live region. */
export const reply = (page: Page): Locator => page.locator('[data-reply]');

/** Taps a country on the map, once the map is there. */
export async function tapCountry(page: Page, code: string): Promise<void> {
  await page.waitForFunction(() => window.flagsMap !== undefined);
  const { x, y } = await page.evaluate((country) => window.flagsMap!.positionOf(country), code);
  await page.mouse.click(x, y);
}

/** The round is over, with as many flags as were found; another one starts at a press. */
export async function playAgain(page: Page, flags: number): Promise<void> {
  await expect(page.getByRole('heading', { name: 'Well done!' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Flags you found' }).getByRole('listitem')).toHaveCount(flags);
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.getByRole('heading', { name: 'Well done!' })).toBeHidden();
}

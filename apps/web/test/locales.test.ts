import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Line } from '@flags/app';
import type { Locale } from '@flags/countries';
import { LEVELS, MODES } from '@flags/domain';
import { packagedCatalog as catalog } from '../src/infrastructure/countries/packagedCatalog';
import { i18n, messagesOf, setLocale, t, type Messages } from '../src/presentation/i18n';
import { pluralFormsOf } from '../src/presentation/i18n/plural';
import { wordingOf } from '../src/presentation/wording';
import './support/everyLanguage';
import { questionLines, questionWidth } from './support/questionFit';
import questionType from './support/questionType.json';

const { countries, locales: LOCALES, regions, sourceLocale } = catalog;
const { shownLines, wordsOf } = wordingOf(catalog);

const leaves = (value: object, path = ''): [string, string][] =>
  Object.entries(value).flatMap(([key, inner]) => (typeof inner === 'string' ? [[path + key, inner]] : leaves(inner as object, `${path}${key}.`)));
const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

const MESSAGES = {} as Record<Locale, Messages>;
beforeAll(async () => {
  for (const locale of LOCALES) MESSAGES[locale] = await messagesOf(locale);
});

/** A language's own words for the ear, which it has only where the bar shows fewer: each beside the line it is heard for. */
const IS_HEARD = /^spoken\.heard\./;
const heardIn = (locale: Locale): [key: string, heard: string, shown: string][] => {
  const here = new Map(leaves(MESSAGES[locale]));
  return [...here].filter(([key]) => IS_HEARD.test(key)).map(([key, heard]) => [key, heard, here.get(key.replace('.heard.', '.'))!]);
};

describe('the locales', () => {
  it('are a folder each, and no other', async () => {
    const folders = Object.keys(import.meta.glob('../src/presentation/i18n/locales/*/index.ts')).map((path) => path.split('/').at(-2));
    expect(folders.toSorted()).toEqual(LOCALES.toSorted());
  });

  it('fall back to the source locale’s words, which come with the app', () => {
    expect([i18n.global.fallbackLocale.value, new Set(Object.keys(i18n.global.pluralRules))]).toEqual([sourceLocale, new Set(LOCALES)]);
  });

  it.each(LOCALES)('%s has every key, with words and the same placeholders', (locale) => {
    const english = leaves(MESSAGES['en-US']);
    const here = new Map(leaves(MESSAGES[locale]));
    expect([...here.keys()].filter((key) => !IS_HEARD.test(key))).toEqual(english.map(([key]) => key));
    for (const [key, text] of english) {
      expect(here.get(key)!.trim(), key).not.toBe('');
      expect(placeholders(here.get(key)!), key).toEqual(placeholders(text));
    }
  });

  it.each(LOCALES)('%s words a line anew for the ear only where it shows less, and says it', async (locale) => {
    await setLocale(locale, catalog);
    for (const [key, heard, shown] of heardIn(locale)) {
      expect(placeholders(heard), key).toEqual(placeholders(shown));
      expect(questionWidth(heard), key).toBeGreaterThan(questionWidth(shown));
      const line = { kind: key.split('.').at(-1), code: 'IS' } as Line;
      expect(wordsOf([line]).heard, key).toBe(heard.replace('{name}', catalog.nameOf('IS', locale).sentence));
    }
    await setLocale(sourceLocale, catalog);
  });

  it('words every place, and no place there isn’t', () => {
    for (const messages of Object.values(MESSAGES)) expect(Object.keys(messages.regions)).toEqual(regions.map(({ id }) => id));
  });

  it('words every level and mode', () => {
    for (const level of LEVELS) expect(i18n.global.te(`home.levels.${level}`)).toBe(true);
    for (const mode of MODES) expect(i18n.global.te(`modes.${mode}`)).toBe(true);
  });

  // The name is one word too wide for the home bar at the largest font: it breaks between its parts there, in every engine and language,
  // not wherever the line runs out ("Flagmin-go").
  it.each(LOCALES)('%s names the app Flagmingo, breakable at its seam', (locale) => {
    expect(MESSAGES[locale].common.appName).toBe('Flag\u00ADmingo');
  });

  it.each(LOCALES)('%s gives a plural message one form for each of its plural categories', (locale) => {
    for (const [key, text] of leaves(MESSAGES[locale])) if (text.includes('|')) expect(text.split(' | '), key).toHaveLength(pluralFormsOf(locale).length);
  });

  it('uses typographic apostrophes and quotes', () => {
    for (const messages of Object.values(MESSAGES)) for (const [key, text] of leaves(messages)) expect(text, key).not.toMatch(/['"]|\.\.\./);
  });
});

describe('a question', () => {
  // The room the bar leaves its words on the narrowest phone, 360 px across (QuestionBar.vue): 240 px, and 156 beside a flag, whose
  // 72 px and gap of 12 it takes. Measured in Chromium, and seen in the shots of docs/ui.md's languages.
  const ROOM = 240;
  const BESIDE_A_FLAG = 156;
  /** The questions that name a country, each in the room it is asked in: beside the flag where the flag is a clue too (finding on a map). */
  const ASKED = [
    ['find', ROOM],
    ['find', BESIDE_A_FLAG],
    ['here', BESIDE_A_FLAG],
    ['name', BESIDE_A_FLAG],
    ['fly-to', BESIDE_A_FLAG],
    ['fly-back', BESIDE_A_FLAG],
    ['flag-of', ROOM],
    ['paint', ROOM],
    ['which-layout', ROOM],
  ] as const;
  type Asked = (typeof ASKED)[number];

  /** How a language words a question in the bar: how wide its own words are, and the lines it takes with each country's name. */
  const fitOf = ([kind, room]: Asked) => {
    const lines = countries.map(({ code }) => questionLines(shownLines([{ kind, code }]), room));
    return {
      words: questionWidth(t(`spoken.${kind}`, { name: '', owner: '' })),
      short: questionLines(shownLines([{ kind, code: 'AD' }]), room),
      longest: Math.max(...lines),
      overTwo: lines.filter((n) => n > 2).length,
    };
  };

  const ENGLISH = new Map<Asked, ReturnType<typeof fitOf>>();
  beforeAll(async () => {
    await setLocale(sourceLocale, catalog);
    for (const asked of ASKED) ENGLISH.set(asked, fitOf(asked));
  });
  afterAll(() => setLocale(sourceLocale, catalog));

  it('is measured as Chromium draws it, its characters’ widths summed', () => {
    for (const [sentence, width] of Object.entries(questionType.sentences)) expect(Math.abs(questionWidth(sentence) / width - 1), sentence).toBeLessThan(0.01);
  });

  it.each(LOCALES)('%s asks for the flag beside it in two lines at the most', async (locale) => {
    await setLocale(locale, catalog);
    for (const kind of ['where', 'fly-to-flag'] as const) expect(questionLines(shownLines([{ kind }]), BESIDE_A_FLAG), kind).toBeLessThanOrEqual(2);
  });

  // The bar keeps two lines' room, so that the board under it stands still; a longer question grows it. English sets the budget: a
  // short name fits in two lines, the longest takes no more lines than English's longest, and no more questions take a third line than
  // in English, unless the language's own words are no wider than English's, and its names are what is long.
  it.each(LOCALES)('%s fits the bar as English does', async (locale) => {
    await setLocale(locale, catalog);
    for (const asked of ASKED) {
      const [here, english] = [fitOf(asked), ENGLISH.get(asked)!];
      const what = `${asked.join(' in ')}: ${t(`spoken.${asked[0]}`)}`;
      expect(here.short, `${what}, Andorra`).toBeLessThanOrEqual(2);
      expect(here.longest, `${what}, the longest name`).toBeLessThanOrEqual(english.longest);
      if (here.words > english.words) expect(here.overTwo, `${what}, wider than English, over two lines`).toBeLessThanOrEqual(english.overTwo);
    }
  });
});

describe('a plural', () => {
  it.each([
    ['en-US', ['one', 'other']],
    ['pl', ['one', 'few', 'many', 'other']],
    ['lv', ['zero', 'one', 'other']],
    ['ga', ['one', 'two', 'few', 'many', 'other']],
    ['mt', ['one', 'two', 'few', 'many', 'other']],
    ['sl', ['one', 'two', 'few', 'other']],
  ])('in %s has the forms %j, in CLDR’s order', (locale, forms) => {
    expect(pluralFormsOf(locale)).toEqual(forms);
  });

  it('is the form the language’s rules choose, else the last one a message has', () => {
    i18n.global.mergeLocaleMessage('pl', { test: { kids: '{n} dziecko | {n} dzieci | {n} dzieci | {n} dziecka' } });
    i18n.global.mergeLocaleMessage('en-US', { test: { kids: '{n} kid | {n} kids', all: 'all of them' } });
    const say = (count: number) => (i18n.global.t as (key: string, params: object, plural: number) => string)('test.kids', { n: count }, count);
    setLocale('pl', catalog);
    expect([1, 2, 5, 22, 1.5].map(say)).toEqual(['1 dziecko', '2 dzieci', '5 dzieci', '22 dzieci', '1.5 dziecka']);
    setLocale('en-US', catalog);
    expect([1, 0, 3].map(say)).toEqual(['1 kid', '0 kids', '3 kids']);
    expect(t('test.all' as never, {}, 3)).toBe('all of them');
  });
});

describe('the language', () => {
  it('switches the words and the page’s language at once', () => {
    setLocale('sv', catalog);
    expect(t('common.back')).toBe('Tillbaka');
    expect(document.documentElement.lang).toBe('sv');
    setLocale('en-US', catalog);
    expect(t('common.back')).toBe('Back');
  });

  it('comes once fetched, and one asked for meanwhile wins over it', async () => {
    vi.resetModules();
    const fresh = await import('../src/presentation/i18n');
    const fetching = fresh.setLocale('de', catalog);
    expect(fresh.currentLocale()).toBe('en-US');
    await expect(fetching).resolves.toBe('shown');
    expect(fresh.t('common.back')).toBe(MESSAGES.de.common.back);
    const late = fresh.setLocale('fr', catalog);
    await expect(fresh.setLocale('en-US', catalog)).resolves.toBe('shown');
    await expect(late).resolves.toBe('overtaken');
    expect(fresh.currentLocale()).toBe('en-US');
    expect(document.documentElement.lang).toBe('en-US');
  });

  // Offline, or on a page left open over a release: Vite's `vite:preloadError` has the page load again (`reloadOnceForMissingChunks`).
  it('that can’t be fetched leaves the words in the one shown', async () => {
    vi.resetModules();
    const fresh = await import('../src/presentation/i18n');
    const gone = { ...catalog, loadNames: () => Promise.reject(new Error('gone')), hasNames: () => false };
    await expect(fresh.setLocale('de', gone)).resolves.toBe('failed');
    expect(fresh.currentLocale()).toBe('en-US');
    expect(fresh.t('common.back')).toBe('Back');
    expect(document.documentElement.lang).toBe('en-US');
    // A failure that ends after another ask, of the same language too, is that ask's to tell.
    const failing = fresh.setLocale('de', gone);
    await expect(fresh.setLocale('de', gone)).resolves.toBe('failed');
    await expect(failing).resolves.toBe('overtaken');
  });
});

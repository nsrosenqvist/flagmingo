import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { CountryName } from '../src/index.ts';
import type { StoredName } from '../src/names.ts';
import { LANGUAGES } from '../src/locales.ts';
import type { Locale } from '../src/locales.ts';

/**
 * The one reader of the country names: `i18n-iso-countries`, with each language's choices in `curated/<locale>.json` over it, and
 * TeX's hyphenation patterns (the `hyphen` package) for where a long word may break.
 */

const require = createRequire(import.meta.url);
const isoCountries = require('i18n-iso-countries') as {
  getName(code: string, language: string, options?: { select: 'official' }): string | undefined;
  numericToAlpha2(numeric: string): string | undefined;
};

/** A language's choices, each key optional. Codes are ISO 3166-1 alpha-2. */
export interface Curated {
  /** What a child's atlas says where `i18n-iso-countries` is formal, dated or odd. */
  readonly names?: Readonly<Record<string, string>>;
  /**
   * Other answers that count when typed: short forms, former names, other names in use. Case, accents, hyphens and a leading article
   * of the language (`articles` in `LANGUAGES`: "the", "die", "il-") are the matcher's to forgive, so they aren't listed.
   */
  readonly also?: Readonly<Record<string, readonly string[]>>;
  /** The name in a sentence where it differs from the label: "the Netherlands". */
  readonly inSentence?: Readonly<Record<string, string>>;
  /**
   * Where a word breaks, at `|` ("Central|afri|kanska"): a long word in a language with no patterns or where its patterns break badly
   * (a compound split inside a part: "Mars|hal|lø|erne" for "Marshall|øerne"), and a shorter one that a question beside a flag can't
   * fit on its line otherwise ("Vin|cent", `apps/web/test/locales.test.ts`). Each must be readable (`readableBreaks`).
   */
  readonly breaks?: readonly string[];
  /**
   * The countries whose label takes more than three lines on the narrowest card a game of pairs shows names on, by code: a game that
   * deals names leaves them out. `apps/web/test/pairsNames.test.ts` measures every label and holds this list to what doesn't fit.
   */
  readonly tooLongForACard?: readonly string[];
}

const KEYS = new Set(['names', 'also', 'inSentence', 'breaks', 'tooLongForACard']);

/** A language's curated file, which every language has. A missing one, or an unknown key (a typo), stops the build. */
export function curatedOf(locale: Locale): Curated {
  const file = new URL(`../curated/${locale}.json`, import.meta.url);
  const curated = JSON.parse(readFileSync(file, 'utf8')) as Curated;
  for (const key of Object.keys(curated)) if (!KEYS.has(key)) throw new Error(`curated/${locale}.json has an unknown key "${key}"`);
  return curated;
}

/**
 * Stops the build on what a curated file chooses for nothing, which would be lost without a word: a name for a code that isn't one of
 * ours, a code listed twice too long for a card, or a break for a word no name has. And on a break that leaves a piece a child can't
 * read (`readableBreaks`).
 */
export function checkCurated(locale: Locale, codes: readonly string[], curated: Curated = curatedOf(locale)): void {
  const known = new Set(codes);
  const { names = {}, also = {}, inSentence = {}, breaks = [], tooLongForACard = [] } = curated;
  for (const code of [...Object.keys(names), ...Object.keys(also), ...Object.keys(inSentence), ...tooLongForACard]) {
    if (!known.has(code)) throw new Error(`curated/${locale}.json names "${code}", which isn't a country of ours`);
  }
  const twice = tooLongForACard.find((code, index) => tooLongForACard.indexOf(code) !== index);
  if (twice !== undefined) throw new Error(`curated/${locale}.json lists "${twice}" twice as too long for a card`);
  const words = new Set(
    Object.values(buildNames(locale, codes, curated)).flatMap(({ label, sentence, possessive }) =>
      [label, sentence, possessive].flatMap((form) => form.split(/[ -]/)),
    ),
  );
  for (const listed of breaks) {
    if (!words.has(listed.replaceAll('|', ''))) throw new Error(`curated/${locale}.json breaks "${listed}", a word no name of ours has`);
    const written = listed.replaceAll('|', SOFT_HYPHEN);
    if (readableBreaks(written, locale) !== written) throw new Error(`curated/${locale}.json breaks "${listed}" where a piece can’t be read`);
  }
}

/** Why a language lists its long words' breaks in its curated file (`breaks`) instead of taking TeX's patterns. */
type NoPatterns = { readonly none: 'GPL only' | 'no license' | 'none written' | 'listed before the patterns' };

/**
 * The TeX patterns each language's long words break by, from the `hyphen` package (their licenses are in docs/data-sources.md), or
 * why it has none: Czech's are GPL only, Romanian's carry no license, and Maltese has none. English and Swedish listed their long
 * words before there were patterns, and their breaks stay as they were.
 */
const PATTERNS: Readonly<Record<Locale, string | NoPatterns>> = {
  bg: 'bg',
  cs: { none: 'GPL only' },
  da: 'da',
  de: 'de-1996',
  el: 'el-monoton',
  'en-US': { none: 'listed before the patterns' },
  es: 'es',
  et: 'et',
  fi: 'fi',
  fr: 'fr',
  ga: 'ga',
  hr: 'hr',
  hu: 'hu',
  it: 'it',
  lt: 'lt',
  lv: 'lv',
  mt: { none: 'none written' },
  nl: 'nl',
  pl: 'pl',
  'pt-PT': 'pt',
  ro: { none: 'no license' },
  sk: 'sk',
  sl: 'sl',
  sv: { none: 'listed before the patterns' },
};

type Hyphenate = (text: string, options: { hyphenChar: string; minWordLength: number }) => string;

/** A word this long or longer needs a place to break on a narrow card; the tests hold every language to it. */
export const LONG_WORD = 9;

/**
 * The fewest letters a break leaves at either end of a word, so that a line never starts or ends with a stray piece ("Republi-",
 * "ka"). Three, as English's list always kept and as the Estonian, Portuguese and Slovak patterns' own notes ask.
 */
export const EDGE_LETTERS = 3;

/** Where a lone r or l carries a syllable, as in "Hr|vat|ska" and "Sr|bija". */
const SYLLABIC_R_L: ReadonlySet<Locale> = new Set(['cs', 'hr', 'sk', 'sl']);

const SOFT_HYPHEN = '\u00AD';

/** Whether a piece of a word holds a syllable: a vowel of its script, or a syllabic r or l. "Ав|с|т|ра|лия" has two pieces without. */
export function hasSyllable(piece: string, locale: Locale): boolean {
  // NFD lets "á", "ő", "ά" be their vowels, but would make "й" an "и".
  const letters = piece.replace(/[йЙ]/g, 'j').normalize('NFD').toLowerCase();
  return /[aeiouyæøœαεηιουωаеиоуъюяэы]/.test(letters) || (SYLLABIC_R_L.has(locale) && /[rl]/.test(letters));
}

const letterCount = (piece: string): number => piece.match(/\p{L}/gu)?.length ?? 0;

/**
 * A word's breaks as the patterns give them, less those a child couldn't read as a piece of the word: a piece without a syllable
 * ("Af|g|ha|ni|stan") joins both its neighbors, and a break that leaves fewer than `EDGE_LETTERS` at an end is dropped.
 */
export function readableBreaks(word: string, locale: Locale): string {
  const pieces = word.split(SOFT_HYPHEN);
  for (let i = 0; i < pieces.length && pieces.length > 1;) {
    if (hasSyllable(pieces[i]!, locale)) {
      i += 1;
      continue;
    }
    // Which side its letters belong to differs ("Af|gha", "Turk|me"): neither break is kept, and a word left without one is listed.
    const from = Math.max(i - 1, 0);
    pieces.splice(from, Math.min(i + 2, pieces.length) - from, pieces.slice(from, i + 2).join(''));
    i = from;
  }
  while (pieces.length > 1 && letterCount(pieces[0]!) < EDGE_LETTERS) pieces.splice(0, 2, pieces[0]! + pieces[1]!);
  while (pieces.length > 1 && letterCount(pieces.at(-1)!) < EDGE_LETTERS) pieces.splice(-2, 2, pieces.at(-2)! + pieces.at(-1)!);
  return pieces.join(SOFT_HYPHEN);
}

/**
 * The label's word that a form's word adds an ending to: "Finland" for "Finland’s", "republiken" for "republikens". The ending makes
 * no word long: it breaks where the label's word does.
 */
export function stemIn(word: string, labelWords: readonly string[]): string | undefined {
  return labelWords.find((stem) => word !== stem && word.startsWith(stem) && word.length - stem.length <= 2);
}

/**
 * A form of a name with a soft hyphen at each of its long words' breaks: "Central\u00ADafri\u00ADkanska republiken". A listed break
 * (`breaks`) is taken as written; the patterns' are kept where they read (`readableBreaks`). A word of a form that adds an ending to a
 * word of the label takes that word's breaks ("repu\u00ADblikens", from the label's "repu\u00ADbliken").
 */
function hyphenatorOf(locale: Locale, curated: Curated): (form: string, label?: string) => string {
  const listed = new Map((curated.breaks ?? []).map((word) => [word.replaceAll('|', ''), word.replaceAll('|', SOFT_HYPHEN)]));
  const pattern = PATTERNS[locale];
  const byPattern = typeof pattern === 'string' ? (require(`hyphen/${pattern}`) as { hyphenateSync: Hyphenate }).hyphenateSync : undefined;
  const broken = (word: string): string => {
    const found = listed.get(word);
    if (found !== undefined) return found;
    if (word.length < LONG_WORD || byPattern === undefined) return word;
    return readableBreaks(byPattern(word, { hyphenChar: SOFT_HYPHEN, minWordLength: LONG_WORD }), locale);
  };
  const words = (form: string): string[] => form.split(/[ -]/);
  return (form, label) => {
    const labelWords = label === undefined ? [] : words(label);
    const brokenLabel = new Map(labelWords.map((word) => [word, broken(word)]));
    const each = (word: string): string => {
      const stem = stemIn(word, labelWords);
      return stem === undefined ? broken(word) : brokenLabel.get(stem)! + word.slice(stem.length);
    };
    return form
      .split(/([ -])/)
      .map(each)
      .join('');
  };
}

/**
 * Whose: "Sweden’s", "Cyprus’s", "the Bahamas’" (in English a plural name, the one with "the", takes the apostrophe alone); "Sveriges",
 * "Schweiz", "USA:s" (in Swedish a name ending in s, x or z takes no s, one ending in a sound spelled otherwise, as Bangladesh, takes it
 * all the same, and a short form takes it after a colon). The other languages' messages are worded so the name stands as it is.
 */
export function possessiveOf(sentence: string, locale: Locale): string {
  if (locale === 'sv') return /[sxz]$/.test(sentence) ? sentence : /^[A-ZÅÄÖ]+$/.test(sentence) ? `${sentence}:s` : `${sentence}s`;
  if (locale === 'en-US') return /\bthe .+s$/.test(sentence) ? `${sentence}’` : `${sentence}’s`;
  return sentence;
}

const curly = (text: string): string => text.replaceAll("'", '’');

/** Every country's name in one language. A country with no name in it stops the build: there is no falling back to English. */
export function buildNames(locale: Locale, codes: readonly string[], curated: Curated = curatedOf(locale)): Record<string, CountryName> {
  const hyphenated = hyphenatorOf(locale, curated);
  const { language } = new Intl.Locale(locale);
  return Object.fromEntries(
    codes.map((code) => {
      const found = curated.names?.[code] ?? isoCountries.getName(code, language, { select: 'official' }) ?? isoCountries.getName(code, language);
      if (found === undefined || found.trim() === '') throw new Error(`${code} has no name in ${locale}: add it to curated/${locale}.json`);
      const label = curly(found);
      const sentence = curly(curated.inSentence?.[code] ?? label);
      const possessive = possessiveOf(sentence, locale);
      const name: CountryName = {
        label,
        sentence,
        possessive,
        also: (curated.also?.[code] ?? []).map(curly),
        hyphenated: hyphenated(label),
        hyphenatedSentence: hyphenated(sentence, label),
        hyphenatedPossessive: hyphenated(possessive, label),
        tooLongForACard: curated.tooLongForACard?.includes(code) ?? false,
      };
      return [code, name];
    }),
  );
}

/**
 * A language's names as its file keeps them: a form with the label's breaks left out where it is the hyphenated label, and
 * `tooLongForACard` where it is false (`nameFrom`).
 */
export const storedNames = (table: Readonly<Record<string, CountryName>>): Record<string, StoredName> =>
  Object.fromEntries(
    Object.entries(table).map(([code, { hyphenatedSentence, hyphenatedPossessive, tooLongForACard, ...name }]) => [
      code,
      {
        ...name,
        ...(tooLongForACard ? { tooLongForACard } : {}),
        ...(hyphenatedSentence === name.hyphenated ? {} : { hyphenatedSentence }),
        ...(hyphenatedPossessive === name.hyphenated ? {} : { hyphenatedPossessive }),
      },
    ]),
  );

/** Every language's names, by locale. */
export const allNames = (codes: readonly string[]): Record<Locale, Record<string, CountryName>> =>
  Object.fromEntries(LANGUAGES.map(({ locale }) => [locale, buildNames(locale, codes)])) as Record<Locale, Record<string, CountryName>>;

/** The code for an ISO number, for Natural Earth's shapes. */
export const codeOfNumber = (numeric: string): string | undefined => isoCountries.numericToAlpha2(numeric);

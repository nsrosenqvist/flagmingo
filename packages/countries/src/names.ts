import type { CountryCode, CountryName } from './index';
import { languageOf, type Locale } from './locales';

/** Every country's name in one language, by code: `generated/names/<locale>.json`. */
export type NameTable = Readonly<Record<CountryCode, CountryName>>;

/**
 * The names of each language that has been loaded. A language's names are a file of their own, loaded when the game switches to it: the
 * 24 together would weigh on the app's start.
 */
const loaded = new Map<Locale, NameTable>();

/**
 * A name as its language's file keeps it: a form with the label's breaks is left out where it is the hyphenated label itself, as it is
 * for most names in most languages, and `tooLongForACard` where it is false (`storedNames`, scripts/names.ts).
 */
export type StoredName = Omit<CountryName, 'hyphenatedSentence' | 'hyphenatedPossessive' | 'tooLongForACard'> &
  Partial<Pick<CountryName, 'hyphenatedSentence' | 'hyphenatedPossessive' | 'tooLongForACard'>>;

/** A name in all its forms, from its file's. */
export const nameFrom = ({ hyphenatedSentence, hyphenatedPossessive, tooLongForACard, ...name }: StoredName): CountryName => ({
  ...name,
  hyphenatedSentence: hyphenatedSentence ?? name.hyphenated,
  hyphenatedPossessive: hyphenatedPossessive ?? name.hyphenated,
  tooLongForACard: tooLongForACard ?? false,
});

/** Loads a language's names; a language already loaded is done at once. */
export async function loadNames(locale: Locale): Promise<void> {
  if (loaded.has(locale)) return;
  const stored = ((await import(`../generated/names/${locale}.json`)) as { default: Readonly<Record<CountryCode, StoredName>> }).default;
  loaded.set(locale, Object.fromEntries(Object.entries(stored).map(([code, name]) => [code, nameFrom(name)])));
}

/** Whether a language's names are in, so that `namesIn` answers at once. */
export const hasNames = (locale: Locale): boolean => loaded.has(locale);

/** Every country's name in a language whose names are loaded (`loadNames`); an error for one that isn't. */
export function namesIn(locale: Locale): NameTable {
  const table = loaded.get(locale);
  if (table === undefined) throw new Error(`The names in ${locale} aren’t loaded`);
  return table;
}

/**
 * What counts when a player writes a country's name, in a language whose names are loaded: every country's label, its form in a
 * sentence and its other answers ("Holland", "USA"), by code, and the articles a name may start with or leave out. The domain's
 * `AcceptedNames`, which its matcher reads.
 */
export interface AcceptedNames {
  readonly countries: Readonly<Record<CountryCode, readonly string[]>>;
  readonly articles: readonly string[];
}

const accepted = new Map<Locale, AcceptedNames>();

/** What counts when written in a language whose names are loaded (`AcceptedNames`), put together once. */
export function acceptedNamesIn(locale: Locale): AcceptedNames {
  const known = accepted.get(locale);
  if (known !== undefined) return known;
  const countries = Object.fromEntries(Object.entries(namesIn(locale)).map(([code, { label, sentence, also }]) => [code, [label, sentence, ...also]]));
  const names = { countries, articles: languageOf(locale).articles };
  accepted.set(locale, names);
  return names;
}

/** A country's name, in all its forms, in a language whose names are loaded. */
export function countryNameOf(code: CountryCode, locale: Locale): CountryName {
  const name = namesIn(locale)[code];
  if (name === undefined) throw new RangeError(`No country ${code}`);
  return name;
}

/** The countries whose label is too long for a card in a language whose names are loaded (`CountryName.tooLongForACard`), by code. */
export const tooLongForACardIn = (locale: Locale): readonly CountryCode[] =>
  Object.entries(namesIn(locale))
    .filter(([, { tooLongForACard }]) => tooLongForACard)
    .map(([code]) => code);

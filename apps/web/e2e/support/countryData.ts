import { readFileSync } from 'node:fs';
import type { CountryName, Locale } from '@flags/countries';
import { colorsOf, nameOfColor, shadeOf, type ColorName, type LayoutKind, type Paint } from '@flags/domain';
import { paintableOf } from '../../../../packages/countries/src/paintable.ts';

export { LOCALES } from '../../../../packages/countries/src/locales.ts';

/**
 * What a test knows of the countries, to play as someone who knows the answers: the page must never tell them. The one file of the suite
 * and of the store's images (`brand/play`) that reads the country data, by path (ADR 0007), in English for the suite and in every language
 * for the images: a test runs in Node, which can load neither the app's catalog, whose flags Vite lists, nor the package by its name, whose
 * tables are imported as a bundler takes them.
 */

type Names = Readonly<Record<string, Pick<CountryName, 'label' | 'sentence' | 'possessive'>>>;

/** The countries' names in one of the game's languages, by their codes: the store's screenshots (`brand/play`) play in every one. */
export const namesIn = (locale: Locale): Names =>
  JSON.parse(readFileSync(new URL(`../../../../packages/countries/generated/names/${locale}.json`, import.meta.url), 'utf8')) as Names;

/** The suite's language. */
const NAMES = namesIn('en-US');

const namesOf = (code: string) => NAMES[code]!;
/** On a button or under a flag: “Netherlands”. */
export const nameOf = (code: string): string => namesOf(code).label;
/** In a sentence: “the Netherlands”. */
export const inSentence = (code: string): string => namesOf(code).sentence;
/** Whose, in a sentence: “Estonia’s”, “the Netherlands’”. */
export const whose = (code: string): string => namesOf(code).possessive;

/** The country `isNamed` finds: the one a question names. */
export const countryWhere = (isNamed: (code: string) => boolean): string => Object.keys(NAMES).find(isNamed)!;

/** The colors of a flag to color in, one for each of its parts. */
export const flagColors = (code: string): readonly Paint[] => colorsOf(paintableOf(code)!);
/** And what each is called on the flag, and on easy's swatches, which are in its shades: Norway's blue is dark blue. */
export const flagColorNames = (code: string): readonly ColorName[] => {
  const design = paintableOf(code)!;
  return colorsOf(design).map((color) => nameOfColor(color, shadeOf(design, color)));
};
/** Where a flag's picture is on disk, for a page that is given it (the link preview's). */
export const flagFile = (code: string): string => new URL(`../../../../packages/countries/generated/flags/${code}.svg`, import.meta.url).pathname;
/** What a flag to color in looks like. */
export const flagLayout = (code: string): LayoutKind => paintableOf(code)!.layout.kind;

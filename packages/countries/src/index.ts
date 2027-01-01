/** What the game knows about countries. The types are the contract; the data comes from `generated/`, built by `scripts/build.ts`. */

/** ISO 3166-1 alpha-2, uppercase; Kosovo is `XK`. */
export type CountryCode = string;

export { LANGUAGES, LOCALES, SOURCE_LOCALE, languageOf } from './locales';
export type { Language, Locale } from './locales';

export interface CountryName {
  /** On a label or a button: "Netherlands". */
  readonly label: string;
  /** In a sentence and by voice: "the Netherlands". The label where they don't differ. */
  readonly sentence: string;
  /**
   * Whose, as in "Sweden’s flag" or "Sveriges flagga": the sentence's form with its ending, in English and Swedish. In the other languages
   * the sentence's form unchanged, and their messages are worded so that it stands as it is ("Pinta la bandera: Suecia").
   */
  readonly possessive: string;
  /** Other answers that count when typed: "Holland", "USA". */
  readonly also: readonly string[];
  /**
   * The label with soft hyphens where its words may break on a narrow card or in a question: "Central\u00ADafri\u00ADkanska repu\u00ADbliken".
   * Every word of 9 letters or more has a break, and a shorter one where a question needs it ("Vin\u00ADcent"). Each piece holds a syllable
   * and three letters are left at either end of a word. Shown, never compared or spoken.
   */
  readonly hyphenated: string;
  /** The sentence's form, its long words breakable as the label's: "Central\u00ADafri\u00ADkanska repu\u00ADbliken". Shown in a question. */
  readonly hyphenatedSentence: string;
  /** Whose, its long words breakable as the label's: "Central\u00ADafri\u00ADkanska repu\u00ADblikens". Shown in a question. */
  readonly hyphenatedPossessive: string;
  /**
   * Whether the label takes more than three lines on the narrowest card a game of pairs shows names on (104 px wide, on a 360 px
   * phone): a game that deals names leaves the country out. A fact of each language's data (`tooLongForACard` in its curated file),
   * measured by `apps/web/test/pairsNames.test.ts`, never at run time.
   */
  readonly tooLongForACard: boolean;
}

export interface Country {
  readonly code: CountryCode;
  /**
   * How well known it is to a child anywhere: 1 (Brazil, Japan, Egypt…, about 30), 2 (Sweden, Peru, Vietnam…), or 3 (Nauru, Comoros…).
   * The player's home region is tier 1 for them as well (`atHome` in packages/domain).
   */
  readonly tier: 1 | 2 | 3;
  /** Its place among all 197 by size, 1 the largest: a child finds and remembers a large one more easily. */
  readonly rank: number;
  readonly continent: ContinentId;
  /** Flag width divided by height. */
  readonly flagRatio: number;
  /**
   * False only for Nepal's, which is two pennants. A rectangle gets a thin line round it and its edge drawn from its box; any other
   * shape is drawn from its own outline.
   */
  readonly flagIsRectangle: boolean;
  /** Countries whose flags are easily taken for this one's, the likest first: Chad for Romania. */
  readonly lookalikes: readonly CountryCode[];
  /** The country whose flag can't be told from this one's by eye, also one of `lookalikes`: Chad for Romania. Null for nearly all. */
  readonly twin: CountryCode | null;
  /** Where its flag sits on the map, `[longitude, latitude]`: inside its largest part. */
  readonly center: readonly [number, number];
  /** Where the eye has the middle of its largest part, and a traveler stands: Chile’s is half way down, its roomy `center` in the desert up north. */
  readonly middle: readonly [number, number];
  /** The countries it shares a land border with. */
  readonly neighbors: readonly CountryCode[];
  /** The small region a child there calls home (ADR 0003): `nordics` for Sweden, `north-america-big` for the United States. */
  readonly home: string;
}

export const CONTINENTS = ['europe', 'africa', 'asia', 'north-america', 'south-america', 'oceania'] as const;
export type ContinentId = (typeof CONTINENTS)[number];

/** A part of the world a round can be about. A `small` one fits a phone's map as it opens. */
export interface Region {
  /** `world`, a continent, or a small region: `nordics`, `south-america-big`… The client words it. */
  readonly id: string;
  readonly kind: 'world' | 'continent' | 'small';
  readonly countries: readonly CountryCode[];
  /** What the map shows: `[west, south, east, north]`; east may pass 180 where the region crosses the antimeridian. */
  readonly bounds: readonly [number, number, number, number];
}

export { COUNTRIES, REGIONS, countryOf, regionOf } from './catalog';
export { acceptedNamesIn, countryNameOf, hasNames, loadNames, namesIn, tooLongForACardIn } from './names';
export type { NameTable } from './names';
export { shapesToGeoJson } from './shapes';
export type { ShapeCollection, ShapeFeature } from './shapes';
export { PAINTABLE_FLAGS, paintableOf } from './paintable';
export type { PaintableFlag } from './paintable';

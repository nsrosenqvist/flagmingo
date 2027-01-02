import type { Line } from '@flags/app';
import type { CountryName } from '@flags/countries';
import type { ColorName, LayoutKind, Level, ModeId } from '@flags/domain';
import { useGameData, type CountryNames } from './gameData';
import { currentLocale, t, tHeard, type MessageKey } from './i18n';

const upperFirst = (text: string): string => text.charAt(0).toLocaleUpperCase(currentLocale()) + text.slice(1);

export const regionLabel = (id: string): string => t(`regions.${id}` as MessageKey);

/** A color's name, as in a sentence: “red”, “dark blue”; a long one breakable, as a country's is (`SOFT_HYPHEN`). */
export const colorName = (color: ColorName): string => t(`play.colors.${color}`);

/** What a flag looks like, as in a sentence: “a cross”. */
export const layoutName = (layout: LayoutKind): string => t(`play.layouts.${layout}`);

/** A color's name as a screen reader hears it on what has the color: “Dark blue”. */
export const colorLabel = (color: ColorName): string => asLabel(forTheEar(colorName(color)));

/** A name on a button or a label: “Red”. */
export const asLabel = (text: string): string => upperFirst(text);

/**
 * Who words are for. The eye reads a long name broken at a syllable, its soft hyphens shown as a hyphen at a line's end ("Centralafri-
 * kanska"); the ear, the voice's and a screen reader's, gets the name whole: a soft hyphen is not a letter to it. The ear may also get a
 * fuller line, where a language's words are too wide for the bar (`tHeard`).
 */
type Medium = 'eye' | 'ear';

/** Where a word may break, shown as a hyphen only where it does. */
export const SOFT_HYPHEN = '\u00AD';

/** Words written for the eye, as the ear takes them: without their soft hyphens ("Flag\u00ADmingo" → "Flagmingo"). */
export const forTheEar = (text: string): string => text.replaceAll(SOFT_HYPHEN, '');

/** A country's name in the game's language, in all its forms (`CountryNames.nameOf`). */
type NameOf = (code: string) => CountryName;

/** The words of a spoken line that a language may word fuller for the ear. */
type Say = typeof tHeard;

/** A country's name in a line, in the form its medium takes: as said of the country (`name`), and as its owner (`owner`, "the Netherlands’"). */
type NamesOf = (code: string) => { readonly name: string; readonly owner: string };

const namesFor =
  (nameOf: NameOf, medium: Medium): NamesOf =>
  (code) => {
    const { sentence, possessive, hyphenatedSentence, hyphenatedPossessive } = nameOf(code);
    return medium === 'eye' ? { name: hyphenatedSentence, owner: hyphenatedPossessive } : { name: sentence, owner: possessive };
  };

/**
 * How each game is played on each level, in a short sentence or two, null where the game doesn't have the level; levels played alike share them. Every game
 * is here: a new one doesn't typecheck until its levels are.
 */
export const HOW_TO_PLAY: Readonly<Record<ModeId, Readonly<Record<Level, MessageKey | null>>>> = {
  'find-flag': { easy: 'spoken.howToPlay.find-flag.easy', medium: 'spoken.howToPlay.find-flag.easy', hard: 'spoken.howToPlay.find-flag.hard' },
  'name-flag': { easy: null, medium: 'spoken.howToPlay.name-flag.medium', hard: 'spoken.howToPlay.name-flag.hard' },
  'which-flag': { easy: 'spoken.howToPlay.which-flag.easy', medium: null, hard: null },
  'map-find': { easy: 'spoken.howToPlay.map-find.easy', medium: 'spoken.howToPlay.map-find.easy', hard: 'spoken.howToPlay.map-find.hard' },
  'name-country': { easy: null, medium: 'spoken.howToPlay.name-country.medium', hard: 'spoken.howToPlay.name-country.hard' },
  pairs: { easy: 'spoken.howToPlay.pairs.easy', medium: 'spoken.howToPlay.pairs.easy', hard: 'spoken.howToPlay.pairs.hard' },
  explore: { easy: 'spoken.howToPlay.explore.easy', medium: 'spoken.howToPlay.explore.easy', hard: 'spoken.howToPlay.explore.easy' },
  paint: { easy: 'spoken.howToPlay.paint.easy', medium: 'spoken.howToPlay.paint.medium', hard: 'spoken.howToPlay.paint.hard' },
  travel: { easy: 'spoken.howToPlay.travel.easy', medium: 'spoken.howToPlay.travel.medium', hard: 'spoken.howToPlay.travel.hard' },
};

type LineOf<K extends Line['kind']> = Extract<Line, { readonly kind: K }>;

/**
 * How each kind of line is worded: its message, the values that message takes, and where a name opens the sentence, its capital. Every
 * kind is here: a new one doesn't typecheck until it is worded.
 */
export type Wordings = { readonly [K in Line['kind']]: (line: LineOf<K>, namesOf: NamesOf, say: Say) => string };

export const WORDINGS: Wordings = {
  game: ({ mode }) => t(`spoken.games.${mode}`),
  play: () => t('spoken.play'),
  'how-to-play': ({ mode, level }) => {
    const key = HOW_TO_PLAY[mode][level];
    return key === null ? '' : t(key);
  },
  place: ({ region }) => t('spoken.place', { name: regionLabel(region) }),
  find: ({ code }, namesOf) => t('spoken.find', { name: namesOf(code).name }),
  'which-country': () => t('spoken.which-country'),
  'flag-of': ({ code }, namesOf) => t('spoken.flag-of', { name: namesOf(code).name }),
  where: () => t('spoken.where'),
  // The name opens its sentence: "Yes! The Netherlands."
  right: ({ code }, namesOf) => t('spoken.right', { name: upperFirst(namesOf(code).name) }),
  'name-yes': ({ code }, namesOf) => t('spoken.name-yes', { name: upperFirst(namesOf(code).name) }),
  yes: () => t('spoken.yes'),
  thats: ({ code }, namesOf) => t('spoken.thats', { name: namesOf(code).name }),
  twin: ({ code }, namesOf) => t('spoken.twin', { name: namesOf(code).name }),
  'not-a-country': () => t('spoken.not-a-country'),
  here: ({ code }, namesOf) => t('spoken.here', { name: namesOf(code).name }),
  name: ({ code }, namesOf) => t('spoken.name', { name: upperFirst(namesOf(code).name) }),
  'round-over': () => t('spoken.round-over'),
  'play-again': () => t('spoken.play-again'),
  paint: ({ code }, namesOf) => t('spoken.paint', { owner: namesOf(code).owner }),
  'which-layout': ({ code }, namesOf) => t('spoken.which-layout', { owner: namesOf(code).owner }),
  'other-layout': ({ layout }) => t('spoken.other-layout', { name: layoutName(layout) }),
  color: ({ color }) => t('spoken.color', { name: upperFirst(colorName(color)) }),
  'part-is': ({ color }) => t('spoken.part-is', { color: colorName(color) }),
  'pick-color': () => t('spoken.pick-color'),
  painted: ({ code }, namesOf) => t('spoken.painted', { owner: namesOf(code).owner }),
  'fly-to': ({ code }, namesOf, say) => say('spoken.fly-to', { name: namesOf(code).name }),
  'fly-back': ({ code }, namesOf, say) => say('spoken.fly-back', { name: namesOf(code).name }),
  'fly-to-flag': () => t('spoken.fly-to-flag'),
  ticket: () => t('spoken.ticket'),
  'next-stop': () => t('spoken.next-stop'),
};

/** A line in the game's language: one wording, for the screen and the voice, with the name and the words in the form its medium takes. */
function wordLine(line: Line, namesOf: NamesOf, say: Say): string {
  // The table is keyed by kind, so the entry found takes this very line; TypeScript can't follow the key to the line's type.
  const word = WORDINGS[line.kind] as (line: Line, namesOf: NamesOf, say: Say) => string;
  return word(line, namesOf, say);
}

/** Words that are both written and read out, as the question bar's are: each in the form its medium takes. */
export interface Words {
  readonly shown: string;
  readonly heard: string;
}

/** The words that name countries, in the game's language of the moment, with the names that are here. */
export function wordingOf(names: Pick<CountryNames, 'nameOf'>) {
  const nameOf: NameOf = (code) => names.nameOf(code, currentLocale());
  const wordFor = (medium: Medium) => {
    const namesOf = namesFor(nameOf, medium);
    const say: Say = medium === 'eye' ? t : tHeard;
    return (lines: readonly Line[]): string => {
      const words = lines.map((line) => wordLine(line, namesOf, say)).join(' ');
      return medium === 'eye' ? words : forTheEar(words);
    };
  };
  /** A country's name on a label or a button. */
  const countryLabel = (code: string): string => nameOf(code).label;
  /** A country's label as a narrow card shows it, its long words breakable at soft hyphens: "Central\u00ADafrikanska republiken". */
  const hyphenatedLabel = (code: string): string => nameOf(code).hyphenated;
  /** Lines as the screen writes them, a long name breakable at a syllable: “That’s Norway. Here is Sweden.” */
  const shownLines = wordFor('eye');
  /** Lines as the voice says them and a screen reader reads them: every name whole, and a line the bar had to cut short in full. */
  const heardLines = wordFor('ear');
  return {
    countryLabel,
    /** A country's name as a sentence takes it: "the Netherlands". */
    sentenceName: (code: string): string => nameOf(code).sentence,
    hyphenatedLabel,
    /** The countries' labels as a card shows them: what a card with a name on it must have room for. */
    hyphenatedLabels: (codes: readonly string[]): string[] => codes.map(hyphenatedLabel),
    /** Countries in the order their names are looked up in the game's language: Sweden's alphabet ends in Å, Ä, Ö. */
    byName(codes: readonly string[]): string[] {
      const { compare } = new Intl.Collator(currentLocale());
      return codes.toSorted((one, other) => compare(countryLabel(one), countryLabel(other)));
    },
    shownLines,
    heardLines,
    /** Lines as the screen writes them and as they are heard. */
    wordsOf: (lines: readonly Line[]): Words => ({ shown: shownLines(lines), heard: heardLines(lines) }),
  };
}

/** The words that name countries, for a component. */
export const useWording = (): ReturnType<typeof wordingOf> => wordingOf(useGameData().names);

/** A round's score, at its end: how many were right at the first try, of how many. None where nothing was, or the round isn't scored. */
export const firstTryLine = (n: number | null, total: number): string | null => (n === null || n === 0 ? null : t('play.firstTry', { n, total }));

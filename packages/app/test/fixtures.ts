import type { Country, Locale, Region } from '@flags/countries';
import type { AcceptedNames, FlagDesign, Paint } from '@flags/domain';
import type { CountryCatalog, KeyValueStore, SettingsCatalog, Line, Sound, SoundPlayer, Speaker, Timer, Voice, GamePorts } from '../src/index';

/** A seeded `Random` (mulberry32): the same seed plays the same game. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const country = (code: string, home: string): Country => ({
  code,
  tier: 1,
  rank: 1,
  continent: 'europe',
  flagRatio: 1.6,
  flagIsRectangle: true,
  lookalikes: [],
  twin: null,
  center: [0, 0],
  middle: [0, 0],
  neighbors: [],
  home,
});

/** Twelve countries of Europe. */
export const COUNTRIES: readonly Country[] = [
  ...['SE', 'NO', 'DK', 'FI', 'IS'].map((code) => country(code, 'nordics')),
  ...['IE', 'NL', 'DE', 'FR', 'AT', 'ES', 'IT'].map((code) => country(code, 'western-europe')),
];

export const EUROPE: Region = { id: 'europe', kind: 'continent', countries: COUNTRIES.map(({ code }) => code), bounds: [0, 0, 1, 1] };
export const region = (...countries: string[]): Region => ({ id: 'some', kind: 'small', countries, bounds: [0, 0, 1, 1] });
/** The player's home region in the tests: the Nordics. */
export const HOME: Region = { ...region('SE', 'NO', 'DK', 'FI', 'IS'), id: 'nordics' };

const WORLD: Region = { id: 'world', kind: 'world', countries: [...EUROPE.countries, 'US'], bounds: [0, 0, 1, 1] };
const AMERICA: Region = { ...region('US'), id: 'north-america-big' };
const WESTERN: Region = { ...region('IE', 'NL', 'DE', 'FR', 'AT', 'ES', 'IT'), id: 'western-europe' };

/** Each country's names, its label first, in the two languages whose names are here. */
const NAMES: Partial<Record<Locale, { readonly articles: readonly string[]; readonly names: Readonly<Record<string, readonly string[]>> }>> = {
  'en-US': {
    articles: ['the'],
    names: {
      SE: ['Sweden'],
      NO: ['Norway'],
      DK: ['Denmark'],
      FI: ['Finland'],
      IS: ['Iceland'],
      IE: ['Ireland'],
      NL: ['Netherlands', 'the Netherlands', 'Holland'],
      DE: ['Germany'],
      FR: ['France'],
      AT: ['Austria'],
      ES: ['Spain'],
      IT: ['Italy'],
      US: ['United States', 'the United States', 'USA'],
    },
  },
  sv: {
    articles: [],
    names: {
      SE: ['Sverige'],
      NO: ['Norge'],
      DK: ['Danmark'],
      FI: ['Finland'],
      IS: ['Island'],
      IE: ['Irland'],
      NL: ['Nederländerna', 'Holland'],
      DE: ['Tyskland'],
      FR: ['Frankrike'],
      AT: ['Österrike'],
      ES: ['Spanien'],
      IT: ['Italien'],
      US: ['USA'],
    },
  },
};

/** A country's name on a label, in a language whose names are here. */
export const nameOf = (code: string, locale: Locale): string => NAMES[locale]!.names[code]![0]!;

const SHADES: Readonly<Record<Paint, string>> = {
  red: '#dd0000',
  orange: '#ff8800',
  yellow: '#ffcc00',
  green: '#009955',
  blue: '#0055aa',
  white: '#ffffff',
  black: '#000000',
};
const shadesOf = (...colors: Paint[]) => Object.fromEntries(colors.map((color) => [color, SHADES[color]]));
const striped = (code: string, kind: 'horizontal' | 'vertical', ...colors: Paint[]): FlagDesign => ({
  code,
  size: [900, 600],
  shades: shadesOf(...colors),
  layout: { kind, stripes: colors.map((color) => ({ color, size: (kind === 'horizontal' ? 600 : 900) / colors.length })) },
});
/** A field and the crosses on it, each with the middle of its bars and their width. */
const crossed = (
  code: string,
  size: readonly [number, number],
  field: Paint,
  middle: readonly [number, number],
  ...crosses: [Paint, number][]
): FlagDesign => ({
  code,
  size,
  shades: shadesOf(field, ...crosses.map(([color]) => color)),
  layout: {
    kind: 'cross',
    field,
    crosses: crosses.map(([color, width]) => ({
      color,
      x: [middle[0] - width / 2, middle[0] + width / 2],
      y: [middle[1] - width / 2, middle[1] + width / 2],
    })),
  },
});

/** Flags to color in, of three layouts. Spain has none. */
const PAINTABLE: readonly FlagDesign[] = [
  crossed('SE', [1600, 1000], 'blue', [600, 500], ['yellow', 200]),
  crossed('NO', [1100, 800], 'red', [400, 400], ['white', 200], ['blue', 100]),
  crossed('FI', [1800, 1100], 'white', [650, 550], ['blue', 300]),
  striped('DE', 'horizontal', 'black', 'red', 'yellow'),
  striped('NL', 'horizontal', 'red', 'white', 'blue'),
  striped('AT', 'horizontal', 'red', 'white', 'red'),
  striped('FR', 'vertical', 'blue', 'white', 'red'),
  striped('IE', 'vertical', 'green', 'white', 'orange'),
  striped('IT', 'vertical', 'green', 'white', 'red'),
];

/**
 * The country catalog the use cases are tested with, instead of the real data (`packages/countries` tests that): the twelve countries
 * above, and the United States, where an unknown device is at home. It answers in English and Swedish; another language's names aren't here.
 */
export class MemoryCatalog implements CountryCatalog, SettingsCatalog {
  readonly countries: readonly Country[];
  readonly regions: readonly Region[] = [WORLD, EUROPE, HOME, WESTERN, AMERICA];
  readonly paintable = PAINTABLE;
  readonly locales: readonly Locale[] = ['de', 'el', 'en-US', 'pt-PT', 'sv'];
  readonly sourceLocale = 'en-US';
  readonly #tooLongForACard: Partial<Record<Locale, readonly string[]>>;

  /** `tooLongForACard` by language: none unless the test says so. */
  constructor({
    countries = [...COUNTRIES, country('US', AMERICA.id)],
    tooLongForACard = {},
  }: { countries?: readonly Country[]; tooLongForACard?: Partial<Record<Locale, readonly string[]>> } = {}) {
    this.countries = countries;
    this.#tooLongForACard = tooLongForACard;
  }

  acceptedNamesIn(locale: Locale): AcceptedNames {
    const { articles, names } = this.#namesIn(locale);
    return { articles, countries: names };
  }

  tooLongForACardIn(locale: Locale): readonly string[] {
    this.#namesIn(locale);
    return this.#tooLongForACard[locale] ?? [];
  }

  #namesIn(locale: Locale) {
    const names = NAMES[locale];
    if (names === undefined) throw new Error(`The names in ${locale} aren’t loaded`);
    return names;
  }
}

export class MemoryStore implements KeyValueStore {
  readonly values = new Map<string, string>();
  read = (key: string) => this.values.get(key) ?? null;
  write = (key: string, value: string) => void this.values.set(key, value);
}

/** Time that passes when told to. */
export class HandTimer implements Timer {
  #waiting: { at: number; run: () => void; cancelled: boolean }[] = [];
  #now = 0;
  after(milliseconds: number, run: () => void): () => void {
    const entry = { at: this.#now + milliseconds, run, cancelled: false };
    this.#waiting.push(entry);
    return () => {
      entry.cancelled = true;
      this.#waiting = this.#waiting.filter((other) => other !== entry);
    };
  }
  pass(milliseconds: number): void {
    this.#now += milliseconds;
    // In the order they come due, as a real clock's; one that an earlier one cancels doesn't run.
    const due = this.#waiting.filter((entry) => entry.at <= this.#now).sort((one, other) => one.at - other.at);
    this.#waiting = this.#waiting.filter((entry) => entry.at > this.#now);
    for (const entry of due) if (!entry.cancelled) entry.run();
  }
  get waiting(): number {
    return this.#waiting.length;
  }
}

/** Writes down what was heard: a sound by its name, then the lines said on its tail. */
export class HeardVoice implements Voice {
  heard: (Line | Sound)[][] = [];
  stops = 0;
  playsSounds = true;
  say = (lines: readonly Line[], sound: Sound | null = null) => void this.heard.push(sound === null ? [...lines] : [sound, ...lines]);
  stop = () => void this.stops++;
  /** What was heard since the last time asked. */
  take(): (Line | Sound)[] {
    const heard = this.heard.flat();
    this.heard = [];
    return heard;
  }
}

/** A device's speaker that writes down what it said, and in which language. */
export class HeardSpeaker implements Speaker {
  said: string[] = [];
  stops = 0;
  /** Each line's end, for the test to tell. */
  ends: (() => void)[] = [];
  speak = (text: string, locale: Locale, onOver?: () => void) => {
    this.said.push(`${locale}: ${text}`);
    this.ends.push(() => onOver?.());
  };
  stop = () => void this.stops++;
}

/** Sounds that are played in no time, and whose tail comes `lead` milliseconds after they start; 0 for one not loaded. */
export class HeardSounds implements SoundPlayer {
  played: Sound[] = [];
  stops = 0;
  constructor(readonly lead = 200) {}
  play = (sound: Sound) => {
    this.played.push(sound);
    return this.lead;
  };
  stop = () => void this.stops++;
}

export function ports(seed = 1, catalog: CountryCatalog = new MemoryCatalog()) {
  return { catalog, random: seeded(seed), timer: new HandTimer(), voice: new HeardVoice(), store: new MemoryStore() } satisfies GamePorts;
}

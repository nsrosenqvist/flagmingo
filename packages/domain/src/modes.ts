/** The modes and levels (ADR 0002). The definitions, a mode per level, are data in this folder; nothing else asks which mode it is. */

export const LEVELS = ['easy', 'medium', 'hard'] as const;
export type Level = (typeof LEVELS)[number];

/** The games, in the order home shows them: those on easy first, for a child who can't read, then those that need reading. */
export const MODES = ['find-flag', 'which-flag', 'map-find', 'pairs', 'paint', 'travel', 'explore', 'name-flag', 'name-country'] as const;
export type ModeId = (typeof MODES)[number];

/** What the question shows. The name is said and written only where it is listed: elsewhere it is the answer. */
export type Clue = 'name' | 'flag' | 'place';

/**
 * How it is answered: `flags` and `names` are options to tap; `map` is any of the region's countries; `typed` is a written name.
 */
export type AnswerKind = 'flags' | 'names' | 'map' | 'typed';

/** How well known a country is: 1 best, 3 least. */
export type Tier = 1 | 2 | 3;

/** What a region is, for which modes suit it. */
export type RegionKind = 'world' | 'continent' | 'small';

/** What the rules need to know about a country. */
export interface CountryFacts {
  readonly code: string;
  readonly tier: Tier;
  /** Where others join a level's countries, those of a tier do by this, the lowest first. Without it, as they are listed. */
  readonly rank?: number;
  /** Countries whose flags are easily taken for this one's, the likest first. */
  readonly lookalikes: readonly string[];
  /** The one whose flag can't be told from this one's by eye, if there is one. */
  readonly twin?: string | null;
}

export interface OptionRule {
  /** How many options a first round starts with. */
  readonly start: number;
  /** Larger than `start` where the options grow with the player. */
  readonly max: number;
  /**
   * The wrong options' flags: never like the answer's, fewer options where there aren't enough (`apart`); the least like it the region
   * has, so there are always enough, where all its flags look alike, as the Nordics' crosses do (`leastAlike`); the likest there are
   * (`alike`); or anyone's, where no flag tells them apart (`any`). Never the answer's twin.
   */
  readonly flags: 'apart' | 'leastAlike' | 'alike' | 'any';
}

/** How new countries join those a level asks about, in a part of the world, as the child finds them (`withJoined` in `pool.ts`). */
export interface Joining {
  /** How many join at once. */
  readonly atATime: number;
  /**
   * What has to have become of those that joined before the next do: found in any game at any level, where a game takes no knowing whose
   * flag it is; or found as the answer to an easy question, where it does.
   */
  readonly once: 'found' | 'foundOnEasy';
}

interface Definition {
  readonly mode: ModeId;
  readonly level: Level;
  /** How well known the countries are. Better-known ones run out in a small region: the next tier then fills the round. */
  readonly tiers: readonly Tier[];
  /** How others join those of `tiers`, or null where they are all there is. */
  readonly joins: Joining | null;
  /** The kinds of region it suits, the one to suggest first. */
  readonly regions: readonly RegionKind[];
  /** Whether the end says how it went in numbers: right at the first try, or turns in pairs. */
  readonly scored: boolean;
}

/**
 * How a question's map moves. `still`: it stands still, a small region's map that is answered by options. `returns`: it can be panned
 * and zoomed, and goes back to the whole region at each question, for a child who may not find the way back. `free`: it can be panned
 * and zoomed, and stays where the player left it.
 */
export type MapMotion = 'still' | 'returns' | 'free';

/** Played as a round of questions (`round.ts`). */
export interface QuestionsDefinition extends Definition {
  readonly play: 'questions';
  readonly clues: readonly Clue[];
  readonly answer: AnswerKind;
  /** Null where there is nothing to choose from: the whole map, or a written name. */
  readonly options: OptionRule | null;
  /** How many countries are asked about; `all` is every country of the region. */
  readonly questions: number | 'all';
  /** The map behind the question (`MapMotion`). Null without a map. */
  readonly map: MapMotion | null;
  /** A found country keeps its flag and is inactive for the rest of the round. */
  readonly keepsFound: boolean;
}

/** Played with cards face down (`pairs.ts`). */
export interface PairsDefinition extends Definition {
  readonly play: 'pairs';
  readonly pairs: number;
  /** What the two cards of a pair show. A card with a name leaves out the countries whose name is too long for one (`dealtInPairs`). */
  readonly faces: readonly [CardFace, CardFace];
}

/** Nothing is asked: tap a flag and hear its name. */
export interface ExploreDefinition extends Definition {
  readonly play: 'explore';
}

/** Flags colored in part by part (`paint.ts`). */
export interface PaintDefinition extends Definition {
  readonly play: 'paint';
  readonly flags: number;
  /** The most parts a flag may have: Germany has three, Thailand five. */
  readonly parts: number;
  /** The real flag is shown beside the one being colored, to copy. */
  readonly model: boolean;
  /**
   * The colors to choose from: `own` is the flag's own, in its shades, and two others; `all` is every color, each in one shade for
   * all flags, so that a shade tells nothing.
   */
  readonly palette: 'own' | 'all';
  /** Before coloring, the flag's layout (stripes across or down, a cross, a disc) is chosen among others. */
  readonly chooseLayout: boolean;
}

/** An ask of a trip: a country it hasn't been to, or back to one it has. */
export type StopKind = 'new' | 'back';

/** A trip flown from country to country on the map (`travel.ts`). */
export interface TravelDefinition extends Definition {
  readonly play: 'travel';
  /**
   * How its stops are drawn. `outward`: near its start, each close to the last, and the map follows them. `around`: anywhere in the part of
   * the world it is flown in, all of it on the map. `tickets`: as `around`, several at a time, to be flown in their order from memory.
   */
  readonly course: 'outward' | 'around' | 'tickets';
  /** What tells where to fly, by the kind of stop. A flag that isn't a clue isn't shown until the landing, as a name isn't said. */
  readonly clues: Readonly<Record<StopKind, readonly Clue[]>>;
  /** The stops in order. */
  readonly asks: readonly StopKind[];
  /** How many stops each ticket has, where there are tickets: they share out `asks`. */
  readonly tickets: readonly number[] | null;
  /** How many countries are lit up to choose from, fewer where no more fit. Null where every country can be pressed, and none is lit. */
  readonly choices: { readonly start: number; readonly max: number } | null;
  readonly map: MapMotion;
  /** Each trip finished lets the next go further from its start, among the countries it may ask about (`tiers`, `joins`). */
  readonly goesFurther: boolean;
}

export type CardFace = 'flag' | 'name';
export type ModeDefinition = QuestionsDefinition | PairsDefinition | ExploreDefinition | PaintDefinition | TravelDefinition;

type Rules<D extends ModeDefinition> = Omit<D, 'mode' | 'level' | 'tiers' | 'joins' | 'scored'> & Partial<Pick<D, 'tiers' | 'joins'>>;
type AnyRules = Rules<QuestionsDefinition> | Rules<PairsDefinition> | Rules<ExploreDefinition> | Rules<PaintDefinition> | Rules<TravelDefinition>;

export const EVERY_TIER: readonly Tier[] = [1, 2, 3];

/** What a level asks in every mode, unless the mode says otherwise. */
const PER_LEVEL: Readonly<Record<Level, { readonly tiers: readonly Tier[]; readonly scored: boolean }>> = {
  easy: { tiers: [1], scored: false },
  medium: { tiers: [1, 2], scored: true },
  hard: { tiers: EVERY_TIER, scored: true },
};

/** Two at a time: a game of five then asks about two new ones at the most, and the rest of it about some the child has met. */
const EASY = { play: 'questions', questions: 5, keepsFound: false, joins: { atATime: 2, once: 'foundOnEasy' } } as const;
/** Two flags alike are matched, and a flag with the real one beside it colored, without knowing whose it is. */
const EASY_BY_EYE = { joins: { atATime: 2, once: 'found' } } as const;
const LONGER = { play: 'questions', questions: 10, keepsFound: false } as const;
const WHOLE_REGION = { play: 'questions', questions: 'all', options: null, answer: 'map', keepsFound: true, tiers: EVERY_TIER } as const;
const EXPLORE = { play: 'explore', regions: ['world', 'continent', 'small'], tiers: EVERY_TIER } as const;
const PAINT = { play: 'paint', regions: ['world'] } as const;

/** The ADR's table. A level that a mode doesn't have isn't here. */
const RULES: Readonly<Record<ModeId, Readonly<Partial<Record<Level, AnyRules>>>>> = {
  'find-flag': {
    easy: { ...EASY, clues: ['name'], answer: 'flags', map: null, options: { start: 2, max: 4, flags: 'apart' }, regions: ['world', 'continent'] },
    medium: { ...LONGER, clues: ['name'], answer: 'flags', map: null, options: { start: 6, max: 6, flags: 'apart' }, regions: ['continent', 'world'] },
    hard: { ...LONGER, clues: ['name'], answer: 'flags', map: null, options: { start: 6, max: 6, flags: 'alike' }, regions: ['world', 'continent'] },
  },
  'name-flag': {
    medium: { ...LONGER, clues: ['flag'], answer: 'names', map: null, options: { start: 4, max: 4, flags: 'apart' }, regions: ['continent', 'world'] },
    hard: { ...LONGER, clues: ['flag'], answer: 'typed', map: null, options: null, regions: ['world', 'continent'] },
  },
  'which-flag': {
    easy: { ...EASY, clues: ['name', 'place'], answer: 'flags', map: 'still', options: { start: 2, max: 4, flags: 'leastAlike' }, regions: ['small'] },
  },
  'map-find': {
    easy: { ...WHOLE_REGION, clues: ['name', 'flag'], map: 'returns', regions: ['small'] },
    medium: { ...WHOLE_REGION, clues: ['name', 'flag'], map: 'free', regions: ['continent'] },
    hard: { ...WHOLE_REGION, clues: ['flag'], map: 'free', regions: ['world', 'continent'] },
  },
  'name-country': {
    medium: { ...LONGER, clues: ['place'], answer: 'names', map: 'free', options: { start: 4, max: 4, flags: 'any' }, regions: ['continent', 'world'] },
    hard: { ...LONGER, clues: ['place'], answer: 'typed', map: 'free', options: null, regions: ['world', 'continent'] },
  },
  pairs: {
    easy: { ...EASY_BY_EYE, play: 'pairs', pairs: 3, faces: ['flag', 'flag'], regions: ['world', 'continent'] },
    medium: { play: 'pairs', pairs: 6, faces: ['flag', 'flag'], regions: ['world', 'continent'] },
    hard: { play: 'pairs', pairs: 9, faces: ['flag', 'name'], regions: ['world', 'continent'] },
  },
  explore: { easy: EXPLORE, medium: EXPLORE, hard: EXPLORE },
  paint: {
    easy: { ...EASY_BY_EYE, ...PAINT, flags: 5, parts: 3, model: true, palette: 'own', chooseLayout: false },
    medium: { ...PAINT, flags: 10, parts: 5, model: false, palette: 'all', chooseLayout: false },
    hard: { ...PAINT, flags: 10, parts: 5, model: false, palette: 'all', chooseLayout: true },
  },
  travel: {
    easy: {
      play: 'travel',
      joins: { atATime: 2, once: 'foundOnEasy' },
      course: 'outward',
      clues: { new: ['name', 'flag'], back: ['name', 'flag'] },
      asks: ['new', 'new', 'back', 'new', 'new', 'back', 'new', 'back'],
      tickets: null,
      choices: { start: 2, max: 4 },
      map: 'returns',
      goesFurther: true,
      regions: ['world'],
    },
    medium: {
      play: 'travel',
      course: 'around',
      clues: { new: ['flag'], back: ['name'] },
      asks: ['new', 'new', 'new', 'back', 'new', 'back', 'new', 'back', 'new', 'back'],
      tickets: null,
      choices: { start: 6, max: 6 },
      map: 'returns',
      goesFurther: false,
      regions: ['continent'],
    },
    hard: {
      play: 'travel',
      course: 'tickets',
      clues: { new: ['flag'], back: ['flag'] },
      asks: Array.from({ length: 9 }, () => 'new' as const),
      tickets: [3, 3, 3],
      choices: null,
      map: 'free',
      goesFurther: false,
      regions: ['world', 'continent'],
    },
  },
};

/** The mode as it is at that level, or null where it doesn't exist. */
export function definitionOf(mode: ModeId, level: Level): ModeDefinition | null {
  const rules = RULES[mode][level];
  return rules ? { mode, level, joins: null, ...PER_LEVEL[level], ...rules } : null;
}

/** The modes a level has. */
export function modesFor(level: Level): readonly ModeId[] {
  return MODES.filter((mode) => RULES[mode][level]);
}

/** The levels a player chooses between in a game, the easiest first: those it has, but for one with the very rules of an easier one. */
export function levelsOf(mode: ModeId): readonly [Level, ...Level[]] {
  const rules = RULES[mode];
  const [easiest, ...harder] = LEVELS.filter((level, index) => rules[level] && !LEVELS.slice(0, index).some((easier) => rules[easier] === rules[level]));
  if (easiest === undefined) throw new Error(`${mode} has no level`);
  return [easiest, ...harder];
}

/** Whether there is anything to choose before a game starts: a level, or a place. A game without (Learn the flags) is opened at once. */
export function hasChoices(mode: ModeId): boolean {
  const [easiest, ...harder] = levelsOf(mode);
  return harder.length > 0 || placeOf(definitionOf(mode, easiest)!) === null;
}

/**
 * Where a game starts with no choice of place, or null where the player picks one first. On easy a game that suits the whole world is
 * played on it; at any level a game played on the whole world only is.
 */
export function placeOf({ regions, level }: ModeDefinition): RegionKind | null {
  return regions[0] === 'world' && (level === 'easy' || regions.length === 1) ? 'world' : null;
}

import type { ModeId } from './modes';
import type { PaintGame } from './paint';
import type { PairsGame } from './pairs';
import type { EarlierGames } from './pool';
import type { Round } from './round';
import type { Trip } from './travel';

/** What a player has found. Rounds are counted, never dated: nothing here says when, or how often, a child plays. */
export interface Progress {
  /** Rounds that something happened in: the clock `missed` and `met` are told by. */
  readonly rounds: number;
  readonly countries: Readonly<Record<string, CountryProgress>>;
  /** How many options each mode that grows had come to. */
  readonly options: Readonly<Partial<Record<ModeId, number>>>;
  /** Trips flown to their last stop that let the next go further from its start. */
  readonly trips: number;
}

export interface CountryProgress {
  /** Rounds it was found in. */
  readonly found: number;
  /** The round it was last missed in, until it is right at the first try in a later one; null then, or if it never was. */
  readonly missed: number | null;
  /**
   * The round that last chose it, where it was found or missed; null if none has. Whatever the mode: its flag was seen and its name heard.
   * A round that asks about all of its region chooses nothing: it leaves this as it was, or one game of it would put every country level.
   */
  readonly met: number | null;
  /**
   * It was found as the answer to a question of a level that grows (easy): what says that the child, and not a bigger one at another level
   * or by turning cards, found it. False for what was found before this was kept.
   */
  readonly foundOnEasy: boolean;
}

export const NO_PROGRESS: Progress = { rounds: 0, countries: {}, options: {}, trips: 0 };

/** Adds a round, finished or left: what was found and missed up to then counts. */
export function withRound(progress: Progress, round: Round): Progress {
  const { definition, found, missed } = round;
  const added = withCountries(
    progress,
    found.map((country) => country.code),
    missed,
    found.filter((country) => country.firstTry).map((country) => country.code),
    { chosen: definition.questions !== 'all', onEasy: definition.joins === null ? [] : found.map((country) => country.code) },
  );
  const grows = definition.options !== null && definition.options.max > definition.options.start;
  return grows && added !== progress ? { ...added, options: { ...added.options, [definition.mode]: round.optionCount } } : added;
}

/** Adds a game of pairs. Turning cards says nothing of what a player knows, so it leaves `missed` as it was. */
export function withPairs(progress: Progress, game: PairsGame): Progress {
  return withCountries(progress, game.matched, [], []);
}

/** Adds a round of coloring in: a flag finished is a flag found. A color that wasn't it says too little to count as a miss. */
export function withPaint(progress: Progress, game: PaintGame): Progress {
  return withCountries(progress, game.done, [], []);
}

/**
 * Adds a trip: a country flown to is found, and one that another was pressed for is missed. Where it was the only one to press, coming there
 * is no answer: it clears no miss, and isn't found on easy.
 */
export function withTrip(progress: Progress, { definition, stops, missed, total, optionCount }: Trip): Progress {
  const codes = stops.map(({ code }) => code);
  const answers = stops.filter(({ hadChoice }) => hadChoice);
  const answered = answers.map(({ code }) => code);
  // Known where every answer was right at the first try, whether by its flag, its name or its place on a ticket.
  const known = answered.filter((code) => answers.every((stop) => stop.code !== code || stop.firstTry) && !missed.includes(code));
  const added = withCountries(progress, codes, missed, known, { onEasy: definition.joins === null ? [] : answered });
  const { choices, goesFurther, mode } = definition;
  const grew = choices !== null && choices.max > choices.start && added !== progress ? { ...added, options: { ...added.options, [mode]: optionCount } } : added;
  return goesFurther && codes.length > 0 && codes.length === total ? { ...grew, trips: grew.trips + 1 } : grew;
}

/**
 * Adds a round's countries. `chosen`: the round drew them from those it could have asked about, so they are met. `onEasy`: those that were
 * found as the answer to an easy question.
 */
function withCountries(
  progress: Progress,
  found: readonly string[],
  missed: readonly string[],
  known: readonly string[],
  { chosen = true, onEasy = [] }: { readonly chosen?: boolean; readonly onEasy?: readonly string[] } = {},
): Progress {
  const touched = new Set([...found, ...missed]);
  if (touched.size === 0) return progress;
  const rounds = progress.rounds + 1;
  const countries = { ...progress.countries };
  for (const code of touched) {
    const before = countries[code] ?? { found: 0, missed: null, met: null, foundOnEasy: false };
    countries[code] = {
      found: before.found + (found.includes(code) ? 1 : 0),
      missed: missed.includes(code) ? rounds : known.includes(code) ? null : before.missed,
      met: chosen ? rounds : before.met,
      foundOnEasy: before.foundOnEasy || onEasy.includes(code),
    };
  }
  return { ...progress, rounds, countries };
}

/** The flags a player has collected: every country found at least once, in the order they first played it. */
export function collected(progress: Progress): readonly string[] {
  return Object.entries(progress.countries).flatMap(([code, country]) => (country.found > 0 ? [code] : []));
}

/** What a new game's countries are drawn by: what every game that draws some is started with. */
export function earlierGames(progress: Progress): EarlierGames {
  const all = Object.entries(progress.countries);
  const missed = all.flatMap(([code, country]) => (country.missed === null ? [] : [{ code, round: country.missed }]));
  return {
    missed: missed.sort((a, b) => b.round - a.round).map(({ code }) => code),
    met: Object.fromEntries(all.flatMap(([code, { met }]) => (met === null ? [] : [[code, met]]))),
    found: collected(progress),
    foundOnEasy: all.flatMap(([code, { foundOnEasy }]) => (foundOnEasy ? [code] : [])),
  };
}

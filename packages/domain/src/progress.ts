import type { ModeId } from './modes';
import type { PaintGame } from './paint';
import type { PairsGame } from './pairs';
import type { Round } from './round';
import type { Trip } from './travel';

/** What a player has found. Rounds are counted, never dated: nothing here says when, or how often, a child plays. */
export interface Progress {
  /** Rounds that something happened in: the clock `missed` is told by. */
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

/** Adds a trip: a country flown to is found, and one that another was pressed for is missed. */
export function withTrip(progress: Progress, { definition, stops, missed, total, optionCount }: Trip): Progress {
  const codes = stops.map(({ code }) => code);
  // Known where every stop there was right at the first try, whether by its flag, its name or its place on a ticket.
  const known = codes.filter((code) => stops.every((stop) => stop.code !== code || stop.firstTry) && !missed.includes(code));
  const added = withCountries(progress, codes, missed, known);
  const { choices, goesFurther, mode } = definition;
  const grew = choices !== null && choices.max > choices.start && added !== progress ? { ...added, options: { ...added.options, [mode]: optionCount } } : added;
  return goesFurther && codes.length > 0 && codes.length === total ? { ...grew, trips: grew.trips + 1 } : grew;
}

function withCountries(progress: Progress, found: readonly string[], missed: readonly string[], known: readonly string[]): Progress {
  const touched = new Set([...found, ...missed]);
  if (touched.size === 0) return progress;
  const rounds = progress.rounds + 1;
  const countries = { ...progress.countries };
  for (const code of touched) {
    const before = countries[code] ?? { found: 0, missed: null };
    countries[code] = {
      found: before.found + (found.includes(code) ? 1 : 0),
      missed: missed.includes(code) ? rounds : known.includes(code) ? null : before.missed,
    };
  }
  return { ...progress, rounds, countries };
}

/** The flags a player has collected: every country found at least once, in the order they first played it. */
export function collected(progress: Progress): readonly string[] {
  return Object.entries(progress.countries).flatMap(([code, country]) => (country.found > 0 ? [code] : []));
}

/** Countries to ask about again, the latest missed first: what `startRound` takes as `again`. Empty on a first play. */
export function toAskAgain(progress: Progress): readonly string[] {
  const missed = Object.entries(progress.countries).flatMap(([code, country]) => (country.missed === null ? [] : [{ code, round: country.missed }]));
  return missed.sort((a, b) => b.round - a.round).map((country) => country.code);
}

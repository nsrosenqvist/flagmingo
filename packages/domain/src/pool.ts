import { EVERY_TIER, type CountryFacts, type Joining, type ModeDefinition, type Tier } from './modes';
import { shuffled, type Random } from './random';

/** What a new game's countries are drawn by, from the games before it (`earlierGames` in `progress.ts`). */
export interface EarlierGames {
  /** The countries missed and not yet right at the first try since, the latest first. */
  readonly missed: readonly string[];
  /** The number of the game each country was last met in. One that isn't here was never met. */
  readonly met: Readonly<Record<string, number>>;
  /** The countries found at least once, in any game; and those found as the answer to an easy question. */
  readonly found: readonly string[];
  readonly foundOnEasy: readonly string[];
}

export const NO_GAMES_YET: EarlierGames = { missed: [], met: {}, found: [], foundOnEasy: [] };

/** Which countries a game may ask about: a definition's part. */
type Scope = Pick<ModeDefinition, 'tiers' | 'joins'>;

/**
 * The countries to ask about, in a random order: those of the tiers, and where they are fewer than `atLeast` (Oceania has few that a
 * small child knows) the best known of the others as well: in turn, or where others join, those that are first to (`withJoined`).
 */
export function askable<C extends CountryFacts>(countries: readonly C[], { tiers, joins }: Scope, atLeast: number, earlier: EarlierGames, random: Random): C[] {
  const mixed = shuffled(countries, random);
  if (joins !== null) {
    const { all } = withJoined(countries, tiers, atLeast, joins, earlier);
    return mixed.filter((country) => all.includes(country));
  }
  const pool = mixed.filter((country) => tiers.includes(country.tier));
  for (const tier of EVERY_TIER.filter((other) => !tiers.includes(other))) {
    const short = Math.max(0, atLeast - pool.length);
    const others = mixed.filter((country) => country.tier === tier);
    pool.push(...inTurn(others, short, earlier, random).slice(0, short));
  }
  return pool;
}

/**
 * Those of `askable` that have yet to be found before others join them: what a game that draws its own way must go on asking about, or no
 * more would ever come. None where none joins, or where all have.
 */
export function awaited<C extends CountryFacts>(countries: readonly C[], { tiers, joins }: Scope, atLeast: number, earlier: EarlierGames): readonly C[] {
  return joins === null ? [] : withJoined(countries, tiers, atLeast, joins, earlier).awaited;
}

/**
 * The countries of a level that grows with the child: those of its tiers, or the best known up to `atLeast`, until each has been found in
 * some game; then `atATime` more, the best known first, and the next when those have been found as `once` says. So no more than `atATime` of
 * them are new at once. In a tier they join by their `rank`. The order is always the same, so none leaves again.
 */
function withJoined<C extends CountryFacts>(
  countries: readonly C[],
  tiers: readonly Tier[],
  atLeast: number,
  { atATime, once }: Joining,
  earlier: EarlierGames,
): { readonly all: readonly C[]; readonly awaited: readonly C[] } {
  const inOrder = countries.toSorted((a, b) => a.tier - b.tier || (a.rank ?? 0) - (b.rank ?? 0));
  const first = Math.max(atLeast, inOrder.filter((country) => tiers.includes(country.tier)).length);
  const startsWith = inOrder.slice(0, first);
  const unfound = startsWith.filter(({ code }) => !earlier.found.includes(code));
  if (unfound.length > 0) return { all: startsWith, awaited: unfound };
  const joining = inOrder.slice(first);
  const next = joining.findIndex(({ code }) => !earlier[once].includes(code));
  const joined = next < 0 ? joining : joining.slice(0, atATime * (Math.floor(next / atATime) + 1));
  return { all: [...startsWith, ...joined], awaited: joined.filter(({ code }) => !earlier[once].includes(code)) };
}

/**
 * A game's countries out of a `pool` in random order, each of them once: up to a third that were missed before, the rest in turn, in any order. Two that `clash` share a
 * game only where there are too few others, or it asks about all: two flags that can't be told apart would read as the same one twice.
 */
export function asked<C extends CountryFacts>(
  pool: readonly C[],
  wanted: number,
  earlier: EarlierGames,
  random: Random,
  clash: (a: C, b: C) => boolean = areTwins,
): C[] {
  const missedBefore = [...new Set(earlier.missed)].flatMap((code) => pool.find((country) => country.code === code) ?? []);
  const missed = clashingLast(missedBefore, clash).slice(0, Math.max(1, Math.floor(wanted / 3)));
  const others = pool.filter((country) => !missed.includes(country));
  const turns = inTurn(others, wanted - missed.length, earlier, random);
  return shuffled(clashingLast([...missed, ...turns], clash).slice(0, wanted), random);
}

/**
 * Countries in the order they are due, for a game that takes the first `wanted`: those never met, then those met longest ago. Each of the
 * latter may fall back by chance, by less than a game's worth of places, or the same ones would come together for ever. It falls back less
 * where it would bring in one of the latest game that has others to go before it. Those equally due stay in the order given: one of chance.
 */
function inTurn<C extends CountryFacts>(countries: readonly C[], wanted: number, { met }: EarlierGames, random: Random): C[] {
  const lastMet = ({ code }: C) => met[code] ?? -1;
  const inOrder = countries.toSorted((a, b) => lastMet(a) - lastMet(b));
  const latest = Math.max(...countries.map(lastMet));
  const beforeLatest = inOrder.filter((country) => lastMet(country) < latest).length;
  const fallsBack = Math.min(wanted, Math.max(0, beforeLatest - wanted + 1));
  const due = new Map(inOrder.map((country, place) => [country, lastMet(country) < 0 ? place : place + random() * fallsBack]));
  return inOrder.sort((a, b) => due.get(a)! - due.get(b)!);
}

/**
 * The countries as well known as a player finds them: those of their home region (ADR 0003) are tier 1, as the best known in the
 * world are, wherever the world has them. The rest are as the world knows them.
 */
export function atHome<C extends CountryFacts>(countries: readonly C[], home: readonly string[]): C[] {
  return countries.map((country) => (country.tier !== 1 && home.includes(country.code) ? { ...country, tier: 1 } : country));
}

/** Whether one's flag is easily taken for the other's, whichever of them says so. */
export function lookAlike(a: CountryFacts, b: CountryFacts): boolean {
  return a.lookalikes.includes(b.code) || b.lookalikes.includes(a.code);
}

/** Whether the eye can't tell the two flags apart, whichever of them says so. */
export function areTwins(a: CountryFacts, b: CountryFacts): boolean {
  return a.twin === b.code || b.twin === a.code;
}

/** Those that don't `clash` with one before them, in order, then the rest: the first of two that clash is taken before the other. */
export function clashingLast<C>(countries: readonly C[], clash: (a: C, b: C) => boolean): C[] {
  const apart: C[] = [];
  const rest: C[] = [];
  for (const country of countries) (apart.some((other) => clash(other, country)) ? rest : apart).push(country);
  return [...apart, ...rest];
}

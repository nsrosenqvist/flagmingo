import { EVERY_TIER, type CountryFacts, type Tier } from './modes';
import { shuffled, type Random } from './random';

/** What a new game's countries are drawn by, from the games before it (`earlierGames` in `progress.ts`). */
export interface EarlierGames {
  /** The countries missed and not yet right at the first try since, the latest first. */
  readonly missed: readonly string[];
  /** The number of the game each country was last met in. One that isn't here was never met. */
  readonly met: Readonly<Record<string, number>>;
}

export const NO_GAMES_YET: EarlierGames = { missed: [], met: {} };

/**
 * The countries to ask about, in a random order: those of the tiers, and where they are fewer than `atLeast` (Oceania has few that a
 * small child knows) the best known of the others as well, in turn.
 */
export function askable<C extends CountryFacts>(countries: readonly C[], tiers: readonly Tier[], atLeast: number, earlier: EarlierGames, random: Random): C[] {
  const mixed = shuffled(countries, random);
  const pool = mixed.filter((country) => tiers.includes(country.tier));
  for (const tier of EVERY_TIER.filter((other) => !tiers.includes(other))) {
    const short = Math.max(0, atLeast - pool.length);
    const others = mixed.filter((country) => country.tier === tier);
    pool.push(...inTurn(others, short, earlier, random).slice(0, short));
  }
  return pool;
}

/**
 * A game's countries, each of them once: up to a third that were missed before, the rest in turn, in any order. Two that `clash` share a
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

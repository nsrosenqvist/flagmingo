import type { CountryFacts, Tier } from './modes';
import { shuffled, type Random } from './random';

/**
 * The countries to ask about, in a random order: those of the tiers, and where they are fewer than `atLeast` (Oceania has few that a
 * small child knows) the best known of the others as well.
 */
export function askable<C extends CountryFacts>(countries: readonly C[], tiers: readonly Tier[], atLeast: number, random: Random): C[] {
  const mixed = shuffled(countries, random);
  const known = mixed.filter((country) => tiers.includes(country.tier));
  const others = mixed.filter((country) => !tiers.includes(country.tier)).sort((a, b) => a.tier - b.tier);
  return [...known, ...others.slice(0, Math.max(0, atLeast - known.length))];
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

/**
 * A game's countries, each of them once: up to a third that were missed before, the rest by chance, in any order. Two whose flags
 * can't be told apart would read as the same one twice: they share a game only where there are too few others, or it asks about all.
 */
export function asked<C extends CountryFacts>(pool: readonly C[], wanted: number, again: readonly string[], random: Random): C[] {
  const missedBefore = [...new Set(again)].flatMap((code) => pool.find((country) => country.code === code) ?? []);
  const missed = clashingLast(missedBefore, areTwins).slice(0, Math.max(1, Math.floor(wanted / 3)));
  const others = pool.filter((country) => !missed.includes(country));
  return shuffled(clashingLast([...missed, ...others], areTwins).slice(0, wanted), random);
}

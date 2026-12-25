import type { CountryFacts, Random, Tier } from '../src/index';

/** A seeded `Random` (mulberry32): the same seed plays the same round. */
export function seeded(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` countries, AA, AB…: tiers 1, 2 and 3 in turn. In each nine, those of a tier look alike, as the earlier one of them says. */
export function countries(count: number): CountryFacts[] {
  const code = (index: number) => String.fromCharCode(65 + Math.floor(index / 26), 65 + (index % 26));
  return Array.from({ length: count }, (_, index) => ({
    code: code(index),
    tier: ((index % 3) + 1) as Tier,
    lookalikes: [index + 3, index + 6].filter((other) => other < count && Math.floor(other / 9) === Math.floor(index / 9)).map(code),
  }));
}

export const codesOf = (list: readonly { readonly code: string }[]) => list.map((item) => item.code);

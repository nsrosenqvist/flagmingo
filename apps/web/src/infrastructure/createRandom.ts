import type { Random } from '@flags/domain';

/** Chance. In the e2e build alone a test can give a seed, to play a round it knows; `vite.config.ts` refuses a build that ships it. */
export function createRandom(): Random {
  if (import.meta.env.VITE_TEST_HOOKS === 'true' && window.flagsSeed !== undefined) return seeded(window.flagsSeed);
  return Math.random;
}

/** The same numbers every time (mulberry32). */
function seeded(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

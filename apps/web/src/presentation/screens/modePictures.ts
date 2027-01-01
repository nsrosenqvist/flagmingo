import type { ModeId } from '@flags/domain';

/** A point in the picture, and how large what stands there is. */
interface Spot {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

/**
 * What a game's picture on its home card is drawn from, for someone who can't read the game's name: each part is drawn where it is given,
 * in this order, one over the other.
 */
export interface Picture {
  /**
   * Five made-up countries, those at `lit`'s indexes lit up; `at`, where the map is smaller than the picture, which gives it its own sea.
   * A whole picture's map lies on the card's color.
   */
  readonly map?: { readonly lit: readonly number[]; readonly at?: string };
  /** Four cards in pairs, two up showing the same flag. */
  readonly cards?: true;
  readonly flags?: readonly { readonly code: string; readonly x: number; readonly y: number; readonly width: number }[];
  /** A question mark: which country, or whose flag. */
  readonly question?: { readonly x: number; readonly y: number };
  /** A flag being colored in, its paints and a brush. */
  readonly paint?: true;
  /** A globe, and the red dot on its way over it (`map/maplibre/TravelerMark.ts`). */
  readonly trip?: true;
  /** A speaker: the flags are said by their names. */
  readonly speaker?: Spot;
  /** The hand that taps the answer. */
  readonly hand?: Spot;
}

/** Every game's picture: a new game doesn't typecheck until it has one, which on easy is how a child who can't read picks it. */
export const PICTURES: Readonly<Record<ModeId, Picture>> = {
  'find-flag': {
    flags: [
      { code: 'JP', x: 18, y: 17, width: 54 },
      { code: 'SE', x: 88, y: 17, width: 54 },
      { code: 'FR', x: 18, y: 66, width: 54 },
      { code: 'DK', x: 88, y: 66, width: 54 },
    ],
    hand: { x: 112, y: 36, size: 36 },
  },
  'name-flag': { flags: [{ code: 'JP', x: 18, y: 28, width: 96 }], question: { x: 134, y: 78 } },
  'which-flag': {
    map: { lit: [1], at: 'translate(40 8) scale(0.5)' },
    flags: [
      { code: 'FR', x: 8, y: 70, width: 44 },
      { code: 'SE', x: 58, y: 70, width: 44 },
      { code: 'JP', x: 108, y: 70, width: 44 },
    ],
    hand: { x: 74, y: 84, size: 32 },
  },
  'map-find': { map: { lit: [] }, flags: [{ code: 'IT', x: 101, y: 47, width: 34 }], hand: { x: 112, y: 62, size: 36 } },
  'name-country': { map: { lit: [3] }, question: { x: 89, y: 74 } },
  pairs: { cards: true },
  explore: { flags: [{ code: 'FR', x: 18, y: 22, width: 92 }], speaker: { x: 116, y: 42, size: 38 } },
  paint: { paint: true },
  travel: { trip: true },
};

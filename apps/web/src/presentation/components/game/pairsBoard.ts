import { TARGET, insetOf, type Cards, type Size } from './boardGrid';

/**
 * A pairs board's spacing, in pixels, and the shapes its cards may take: the one source for them. The board lays its cards out by
 * them (`pairsCards`) and draws them with them (`TileBoard`).
 */
export const PAIRS = { gap: 8, padding: 6, border: 2, shape: { min: 0.7, max: 1.6 } } as const;
/** How far in from a card's edge its flag or name is drawn. */
export const PAIRS_INSET = insetOf(PAIRS);
/** The type of a name on a card, and of the sample that measures it. */
export const NAME_TYPE = 'text-body leading-5 font-semibold';
/** The most lines a name on a card breaks into: "Central-", "afrikanska", "republiken". */
export const NAME_LINES = 3;

/** A pairs board of `count` cards, each at least `least`. */
export function pairsCards(count: number, least: Size = TARGET): Cards {
  return { ...PAIRS, count, least };
}

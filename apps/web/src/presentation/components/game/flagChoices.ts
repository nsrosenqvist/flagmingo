import { TARGET, type Cards } from './boardGrid';

/**
 * A board of flags to choose from, or of blank ones: its spacing, in pixels, the one source for them. The board lays its flags out by
 * them (`flagCards`), and `TileBoard` draws them with the same.
 */
export const FLAG_CHOICES = { gap: 12, padding: 12, border: 2 } as const;
/** The shape the board makes largest: most flags are 3 wide for 2 high. */
const FLAG_SHAPE = 3 / 2;
/** A column of four flags or more reads as a list, not as pictures to choose from. */
const MOST_ROWS = 3;

/**
 * A flag's card on a large board, its shorter side at least `from` pixels (a tablet's, a desk's): the shape its flag needs, a flag 3 wide
 * for 2 high and under it room for the name a wrong one shows. Taking its whole share of a large board, a card would stand with empty
 * white over and under its flag, or beside it. A phone's board is narrower than that however tall the phone (the widest phones are
 * about 440 px wide, their board 32 px less; the smallest tablet's is about 570), and its cards take their whole share.
 */
const LARGE_SHAPE = { min: 4 / 3, max: 4 / 3, from: 480 } as const;

/**
 * A board of `count` flags: each tile takes its whole share of the board, in the rows and columns that make a flag on it largest, three
 * rows at most; three stand two over one where that makes them largest. In a large share a card is the shape its flag needs
 * (`LARGE_SHAPE`), and the board's cards stand centered on it.
 */
export function flagCards(count: number): Cards {
  return { ...FLAG_CHOICES, count, least: TARGET, picture: { shape: FLAG_SHAPE }, mostRows: MOST_ROWS, shortRow: true, shape: LARGE_SHAPE };
}

/**
 * A board of `count` blank flags of one shape (`ratio`, width over height): laid out as flags are, each card in that shape, and the
 * picture on it the same shape.
 */
export function blankCards(count: number, ratio: number): Cards {
  return { ...flagCards(count), shape: { min: ratio, max: ratio }, picture: { shape: ratio } };
}

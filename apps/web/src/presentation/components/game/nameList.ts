import { FINGER_TARGET_PX, LOW_NAME_PX } from '@flags/domain';

/**
 * How a list of names to choose from stands where it is taller than its room (a phone held sideways, a large system font). Its gaps give
 * way first, then its buttons' height, as far as a finger allows; last, it scrolls, and the edge cuts a name in two, so that it is seen
 * that there are more.
 */
export interface NamesLayout {
  /** Between two buttons, in pixels, of which a button's ledge takes `ledge`. */
  readonly gap: number;
  readonly ledge: number;
  /** A button's least height, and the padding over and under its words. */
  readonly least: number;
  readonly padding: number;
  /** The words' lines closer together, for names on more than one. */
  readonly tight: boolean;
  readonly scrolls: boolean;
}

/** What a list has: the height of its place on the board, and the screen's margin under that, which it may use. In pixels. */
export interface NamesRoom {
  readonly room: number;
  readonly margin: number;
}

/** What a full list keeps to. A gap of 12 px over a ledge of 4 leaves 8 clear between two buttons, so that a finger tells them apart. */
export const NAMES = { gap: 12, ledge: 4, least: { from: FINGER_TARGET_PX, to: LOW_NAME_PX }, padding: { from: 6, to: 0 }, border: 2, tight: 0.88 } as const;
/** What stays clear of the screen's margin, under the last button's ledge. */
export const CLEAR = 4;
/** How much of the name at the edge shows at least, and how much of it is hidden, in pixels: the edge goes through its words. */
const CUT = { shown: 20, hidden: 16 } as const;
/** The widest gap a list that scrolls takes, to bring a name to the edge. */
const WIDEST_GAP = 24;
const STEPS = 16;
/** For a list that scrolls: lower first, then higher than its buttons are where there is room, for a name of many lines. */
const SCROLLING_STEPS = [...Array(STEPS + 1).keys(), ...Array.from({ length: 3 * STEPS }, (_, step) => -step - 1)];

/** The list lower by `step` of `STEPS`. */
function lowered(step: number, tight: boolean, gap: number, scrolls: boolean): NamesLayout {
  const between = ({ from, to }: { from: number; to: number }): number => from + ((to - from) * step) / STEPS;
  return { gap, ledge: NAMES.ledge, least: between(NAMES.least), padding: between(NAMES.padding), tight, scrolls };
}

/** What a row of buttons holds: how high its highest name's words are, and its highest badge. */
export interface NameRow {
  readonly words: number;
  readonly badge: number;
}

/** How high each row of buttons is. */
export const rowsIn = (names: readonly NameRow[], { least, padding, tight }: NamesLayout): readonly number[] =>
  names.map(({ words, badge }) => Math.max(least, Math.max(words * (tight ? NAMES.tight : 1), badge) + 2 * (padding + NAMES.border)));

const heightOf = (names: readonly NameRow[], layout: NamesLayout): number =>
  rowsIn(names, layout).reduce((sum, height) => sum + height, layout.gap * (names.length - 1));

/** How far the edge, `edge` pixels down the list, is from going through a name's words: 0 where it does, null past the last name. */
function offCut(names: readonly NameRow[], layout: NamesLayout, edge: number): number | null {
  let top = 0;
  for (const height of rowsIn(names, layout)) {
    if (edge < top + height) return Math.max(0, CUT.shown - (edge - top), CUT.hidden - (top + height - edge));
    top += height + layout.gap;
  }
  return null;
}

/**
 * The layout of a list of rows of names in its room; null where it has the room
 * for the `natural` height its styles give it.
 */
export function namesIn({ room, margin }: NamesRoom, natural: number, names: readonly NameRow[]): NamesLayout | null {
  const within = room + margin - CLEAR;
  if (natural + NATURAL_LEDGE <= within) return null;
  for (const tight of [false, true])
    for (let step = 0; step <= STEPS; step++) {
      const layout = lowered(step, tight, NAMES.gap, false);
      if (heightOf(names, layout) + layout.ledge <= within) return layout;
    }
  const edge = room + margin;
  let best = { layout: lowered(0, false, NAMES.gap, true), off: Infinity };
  for (let gap: number = NAMES.gap; gap <= WIDEST_GAP; gap += 2)
    for (const step of SCROLLING_STEPS) {
      const layout = lowered(step, false, gap, true);
      const off = offCut(names, layout, edge);
      if (off === 0) return layout;
      if (off !== null && off < best.off) best = { layout, off };
    }
  return best.layout;
}

/** A card's ledge (`.press-card`'s `--depth`). */
const NATURAL_LEDGE = 6;

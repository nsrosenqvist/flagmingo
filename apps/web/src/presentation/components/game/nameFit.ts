import { SOFT_HYPHEN } from '../../wording';
import type { Size } from './boardGrid';

/** A line as it is drawn: a soft hyphen it ends at shows as a hyphen, the others not at all, and a space at its end takes no room. */
export const drawn = (line: string): string => (line.endsWith(SOFT_HYPHEN) ? `${line.slice(0, -1)}-` : line.trimEnd()).replaceAll(SOFT_HYPHEN, '');

/** The pieces a text may break between, as the browser breaks it: after a space, a soft hyphen or a hyphen ("Guinea-Bissau"). */
export const piecesOf = (text: string): string[] => text.split(/(?<=[ \u00AD-])/);

/**
 * The narrowest a name fits in on at most `lines` lines, broken as the browser breaks it: between words, after a hyphen
 * ("Guinea-Bissau") and at its soft hyphens ("Central\u00ADafrikanska"), never elsewhere. `measure` gives the width of a piece of
 * text in the board's type.
 */
export function nameWidth(name: string, lines: number, measure: (text: string) => number): number {
  const pieces = piecesOf(name);
  const line = (from: number, to: number): number => measure(drawn(pieces.slice(from, to).join('')));
  const narrowest = (from: number, left: number): number => {
    let width = line(from, pieces.length);
    for (let to = from + 1; left > 1 && to < pieces.length; to++) {
      const first = line(from, to);
      if (first >= width) break;
      width = Math.min(width, Math.max(first, narrowest(to, left - 1)));
    }
    return width;
  };
  return narrowest(0, lines);
}

/** Text widths in an element's type, for `nameWidth`. */
export function measureIn(element: HTMLElement): (text: string) => number {
  const context = document.createElement('canvas').getContext('2d');
  if (context === null) return () => 0;
  const { fontWeight, fontSize, fontFamily } = getComputedStyle(element);
  context.font = `${fontWeight} ${fontSize} ${fontFamily}`;
  return (text) => Math.ceil(context.measureText(text).width);
}

/**
 * The smallest card each of `names` fits on, on at most `lines` lines `lineHeight` high, measured by `measure`, its content `inset`
 * from its edge. A pixel to spare on each side: the page sets type a little differently from the canvas that measures it.
 */
export function leastCard(
  names: readonly string[],
  { lines, lineHeight, inset }: { lines: number; lineHeight: number; inset: number },
  measure: (text: string) => number,
): Size {
  const widest = Math.max(0, ...names.map((name) => nameWidth(name, lines, measure)));
  return { width: widest + 2 + 2 * inset, height: lines * lineHeight + 2 * inset };
}

/** The smallest card each of `names` fits on (`leastCard`), in the type of `sample` (an element styled as a card's name). */
export function namesLeast(sample: HTMLElement, names: readonly string[], lines: number, inset: number): Size {
  const lineHeight = Number.parseFloat(getComputedStyle(sample).lineHeight) || 24;
  return leastCard(names, { lines, lineHeight, inset }, measureIn(sample));
}

import { describe, expect, it } from 'vitest';
import { CLEAR, NAMES, namesIn, rowsIn, type NameRow, type NamesLayout } from '../../src/presentation/components/game/nameList';

const LINE = 22.5;
const rows = (...lines: readonly number[]): NameRow[] => lines.map((count) => ({ words: count * LINE, badge: 0 }));
/** As the list's styles alone draw it: 56 px a button at least, 6 px over and under its words, 12 between two. */
const natural = (names: readonly NameRow[]): number =>
  names.reduce((sum, { words, badge }) => sum + Math.max(56, Math.max(words, badge) + 16), 12 * (names.length - 1));
/** The screen's margin, at the normal font. */
const MARGIN = 16;
const fitted = (room: number, names: readonly NameRow[], margin = MARGIN): NamesLayout | null => namesIn({ room, margin }, natural(names), names);
const heightOf = (names: readonly NameRow[], layout: NamesLayout): number =>
  rowsIn(names, layout).reduce((sum, height) => sum + height, layout.gap * (names.length - 1));
/** How much of the name at the screen's edge shows, and how much is hidden. */
function cutIn(room: number, names: readonly NameRow[], layout: NamesLayout): { shown: number; hidden: number } | null {
  let top = 0;
  for (const height of rowsIn(names, layout)) {
    const edge = room + MARGIN;
    if (edge < top + height) return { shown: edge - top, hidden: top + height - edge };
    top += height + layout.gap;
  }
  return null;
}

describe('a list of names in its room', () => {
  it('is as its styles draw it where it has the room', () => {
    expect(fitted(260, rows(1, 1, 1, 1))).toBeNull();
    expect(fitted(600, rows(1, 2, 3, 1))).toBeNull();
  });

  it('gives way with its gaps first, then with its buttons, never under 48 px or 8 clear between two', () => {
    const gaps = fitted(253, rows(1, 1, 1, 1))!;
    expect(gaps).toMatchObject({ gap: 12, ledge: 4, least: 56, padding: 6, scrolls: false });
    const lower = fitted(235, rows(1, 1, 1, 1))!;
    expect(lower.least).toBeLessThan(56);
    for (let room = 221; room < 254; room++) {
      const layout = fitted(room, rows(1, 1, 1, 1))!;
      expect(layout.scrolls).toBe(false);
      expect(Math.min(...rowsIn(rows(1, 1, 1, 1), layout))).toBeGreaterThanOrEqual(48);
      expect(layout.gap - layout.ledge).toBeGreaterThanOrEqual(8);
      expect(heightOf(rows(1, 1, 1, 1), layout) + layout.ledge).toBeLessThanOrEqual(room + MARGIN - CLEAR);
    }
  });

  it('uses the screen’s margin, which grows with the font', () => {
    expect(fitted(253, rows(1, 1, 1, 1), 23)).toBeNull();
    expect(fitted(214, rows(1, 1, 1, 1), 23)?.scrolls).toBe(false);
    expect(fitted(214, rows(1, 1, 1, 1))?.scrolls).toBe(true);
  });

  it('holds four names on two lines on the smallest phone held sideways, their lines closer', () => {
    expect(fitted(221, rows(2, 2, 2, 2))).toMatchObject({ tight: true, scrolls: false });
    expect(rowsIn([{ words: 2 * LINE, badge: 32 }], fitted(221, rows(2, 2, 2, 2))!)).toEqual([48]);
  });

  // 200 % text: 36 px letters, 45 px a line. Never a last name ending at the edge, as if there were no more.
  it.each([
    ['short names', [1, 1, 1, 1]],
    ['long ones', [3, 2, 2, 4]],
    ['one of many lines', [5, 4, 3, 3]],
  ])('scrolls where it can’t fit, a name cut in two by the edge: %s', (_case, lines) => {
    const names = lines.map((count) => ({ words: count * 45, badge: 0 }));
    for (let room = 120; room < 420; room += 7) {
      const layout = fitted(room, names);
      if (!layout?.scrolls) continue;
      const cut = cutIn(room, names, layout)!;
      expect(cut, `${room}`).not.toBeNull();
      expect(cut.shown, `${room}`).toBeGreaterThanOrEqual(20);
      expect(cut.hidden, `${room}`).toBeGreaterThanOrEqual(16);
      expect(layout.gap - layout.ledge).toBeGreaterThanOrEqual(NAMES.gap - NAMES.ledge);
    }
  });
});

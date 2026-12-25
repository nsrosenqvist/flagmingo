import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, useTemplateRef } from 'vue';
import { TARGET, columnOf, gridFor, tracksOf, useBoardGrid, useSize, type Cards, type Size } from '../../src/presentation/components/game/boardGrid';
import { FLAG_CHOICES, blankCards, flagCards } from '../../src/presentation/components/game/flagChoices';
import { PAIRS, PAIRS_INSET, pairsCards as pairs } from '../../src/presentation/components/game/pairsBoard';

/** The longest name on three lines needs a card 100 × 88. */
const names = { width: 100, height: 88 };
const small = { width: 328, height: 572 };
const phone = { width: 380, height: 707 };
const sideways = { width: 883, height: 296 };
const tablet = { width: 1024, height: 628 };
const layout = (board: { width: number; height: number }, count: number, least?: { width: number; height: number }) => {
  const { columns, rows } = gridFor(board, pairs(count, least));
  return `${columns}×${rows}`;
};

describe('the board’s rule', () => {
  it('lays the cards out in as many columns as keep them closest to square', () => {
    for (const board of [small, phone]) expect([6, 12, 18].map((count) => layout(board, count))).toEqual(['2×3', '3×4', '3×6']);
    expect([6, 12, 18].map((count) => layout(sideways, count))).toEqual(['3×2', '6×2', '6×3']);
    expect([6, 12, 18].map((count) => layout(tablet, count))).toEqual(['3×2', '4×3', '6×3']);
  });

  it('keeps a card between a playing card’s shape and a flag’s, as large as its share of the board', () => {
    for (const board of [small, phone, sideways, tablet])
      for (const count of [6, 12, 18]) {
        const { card } = gridFor(board, pairs(count));
        expect(card!.width / card!.height).toBeGreaterThan(0.7 - 1e-9);
        expect(card!.width / card!.height).toBeLessThan(1.6 + 1e-9);
      }
    expect(gridFor(small, pairs(18, names)).card).toEqual({ width: (328 - 2 * 8) / 3, height: (572 - 5 * 8) / 6 });
  });

  it('leaves out a layout whose cards are too small for the longest name', () => {
    const low = { width: 748, height: 244 };
    expect(layout(low, 18)).toBe('6×3');
    expect(layout(low, 18, { width: 60, height: 88 })).toBe('9×2');
  });

  it('fills only full rows', () => {
    for (const count of [6, 12, 18]) expect(count % gridFor(tablet, pairs(count)).columns).toBe(0);
  });

  it('fits hard’s longest name on a 360 px phone, measured: Bosnia and Herze-/govina, 85 px wide in Inter, with the card around it', () => {
    const bosnia = { width: 85 + 2 + 2 * PAIRS_INSET, height: 88 };
    const { columns, rows, card } = gridFor(small, pairs(18, bosnia));
    expect(`${columns}×${rows}`).toBe('3×6');
    expect(card!.width).toBeGreaterThanOrEqual(bosnia.width);
  });

  it('takes the layout that comes closest when none is large enough', () => {
    expect(layout(small, 18, { width: 120, height: 88 })).toBe('3×6');
  });

  it('has rows and columns and no card on a board too small to measure, or not measured yet', () => {
    expect(gridFor({ width: 1, height: 1 }, pairs(16))).toEqual({ columns: 4, rows: 4, last: 4, card: null });
    expect(gridFor(null, pairs(12))).toEqual({ columns: 4, rows: 3, last: 4, card: null });
    expect(gridFor(null, pairs(18))).toEqual({ columns: 6, rows: 3, last: 6, card: null });
  });
});

describe('a short last row and the most rows, whatever the board holds', () => {
  const square = { width: 600, height: 600 };
  const cards = (count: number, more: object = {}) => ({ count, gap: 0, padding: 0, border: 0, least: { width: 1, height: 1 }, ...more });

  it('takes full rows only, unless the last may be short', () => {
    expect(gridFor(square, cards(5))).toMatchObject({ columns: 1, rows: 5 });
    expect(gridFor(square, cards(5, { shortRow: true }))).toMatchObject({ columns: 2, rows: 3, last: 1 });
  });

  it('takes a short last row only with as few columns as its rows need: seven in two rows of four and three, not five and two', () => {
    expect(gridFor({ width: 1000, height: 400 }, cards(7, { shortRow: true }))).toMatchObject({ columns: 4, rows: 2, last: 3 });
  });

  it('takes no more rows than it may', () => {
    expect(gridFor(square, cards(5, { shortRow: true, mostRows: 2 }))).toMatchObject({ columns: 3, rows: 2, last: 2 });
    expect(gridFor({ width: 100, height: 900 }, cards(4))).toMatchObject({ columns: 1, rows: 4 });
    expect(gridFor({ width: 100, height: 900 }, cards(4, { mostRows: 2 }))).toMatchObject({ columns: 2, rows: 2 });
  });
});

// Cards of a picture at 4:3 over a 24 px name, a 2 px border, at least 160 px wide.
const captioned = (count: number, scroll = false): Cards => ({
  count,
  gap: 12,
  padding: 0,
  border: 2,
  caption: 24,
  picture: { shape: 4 / 3 },
  least: { width: 160, height: 0 },
  shortRow: true,
  scroll,
});

describe('a board that may scroll', () => {
  it('lays its cards out as any board where they fit', () => {
    const board = { width: 800, height: 600 };
    expect(gridFor(board, captioned(6, true))).toEqual(gridFor(board, captioned(6)));
  });

  it('stands them at their least width at most, as many to a row as the width holds, in rows past its height where they don’t fit', () => {
    const board = { width: 700, height: 400 };
    const grid = gridFor(board, captioned(30, true));
    expect(grid.columns).toBe(Math.floor((700 + 12) / (160 + 12)));
    expect(grid.rows).toBe(Math.ceil(30 / grid.columns));
    expect(grid.card!.width).toBeGreaterThanOrEqual(160);
    expect(grid.rows * grid.card!.height).toBeGreaterThan(400);
    // The same board that may not scroll takes the closest layout, its cards under the least.
    expect(gridFor(board, captioned(30)).card!.width).toBeLessThan(160);
  });

  it('stands one to a row on a board narrower than a card', () => {
    expect(gridFor({ width: 100, height: 50 }, captioned(3, true))).toMatchObject({ columns: 1, rows: 3, last: 1 });
  });
});

describe('a board drawn', () => {
  it('shares the board in half columns, two to a card, where its cards take their whole share or it is not measured yet', () => {
    const tracks = { gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gridAutoRows: 'minmax(0, 1fr)' };
    const whole = { ...flagCards(3), shape: undefined };
    expect(tracksOf(gridFor({ width: 600, height: 400 }, whole), whole)).toEqual(tracks);
    expect(tracksOf(gridFor(null, flagCards(3)), flagCards(3))).toEqual(tracks);
    expect(tracksOf(gridFor(null, pairs(6)), pairs(6))).toEqual({ ...tracks, gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' });
  });

  it('draws a card with a name under its picture as high as the name needs, its picture at its shape', () => {
    const grid = gridFor({ width: 800, height: 600 }, captioned(4));
    const { width, height } = grid.card!;
    expect((width - 4) / (height - 4 - 24)).toBeCloseTo(4 / 3);
    expect(tracksOf(grid, captioned(4))).toEqual({
      gridTemplateColumns: `repeat(${2 * grid.columns}, ${(Math.floor(width) - 12) / 2}px)`,
      gridAutoRows: 'auto',
    });
  });

  it('draws cards of a shape in whole pixels, a card two half columns and the gap between them', () => {
    const grid = gridFor(phone, pairs(12));
    const { width, height } = grid.card!;
    expect(tracksOf(grid, pairs(12))).toEqual({
      gridTemplateColumns: `repeat(${2 * grid.columns}, ${(Math.floor(width) - PAIRS.gap) / 2}px)`,
      gridAutoRows: `${Math.floor(height)}px`,
    });
  });
});

describe('a board of flags', () => {
  const flags = (board: { width: number; height: number }, count: number) => {
    const { columns, rows, last } = gridFor(board, flagCards(count));
    return last === columns ? `${columns}×${rows}` : `${columns}×${rows}, ${last} last`;
  };
  const upright = { width: 380, height: 600 };
  const sideways = { width: 880, height: 250 };

  it('stands in the rows and columns that make the flags largest, by the board’s shape', () => {
    expect([2, 3, 4, 6].map((count) => flags(upright, count))).toEqual(['1×2', '1×3', '2×2', '2×3']);
    expect([2, 3, 4, 6].map((count) => flags(sideways, count))).toEqual(['2×1', '3×1', '4×1', '3×2']);
  });

  it('lays three flags out two over one where that makes them largest: a board a little wider than high', () => {
    const boards = [0.9, 1.1, 1.5, 2.1, 2.4].map((ratio) => ({ width: 400 * ratio, height: 400 }));
    expect(boards.map((board) => flags(board, 3))).toEqual(['1×3', '2×2, 1 last', '2×2, 1 last', '2×2, 1 last', '3×1']);
  });

  it('never stands in more than three rows: four flags are two over two where a column would make them a little larger', () => {
    const { gap, padding, border } = FLAG_CHOICES;
    const flagOn = ({ width, height }: { width: number; height: number }) => Math.min(width - 2 * (padding + border), 1.5 * (height - 2 * (padding + border)));
    expect(flagOn({ width: upright.width, height: (upright.height - 3 * gap) / 4 })).toBeGreaterThan(flagOn(gridFor(upright, flagCards(4)).card!));
    expect(flags(upright, 4)).toBe('2×2');
  });

  it('draws blank flags of one shape as flags are laid out, each card in that shape', () => {
    const blanks = gridFor({ width: 600, height: 400 }, blankCards(3, 2));
    expect(blanks).toMatchObject({ columns: 2, rows: 2, last: 1 });
    expect(blanks.card!.width / blanks.card!.height).toBeCloseTo(2);
    expect(gridFor({ width: 380, height: 600 }, blankCards(3, 1.5))).toMatchObject({ columns: 1, rows: 3 });
  });

  it('takes the whole of its share of the board, whatever its shape', () => {
    const { gap } = FLAG_CHOICES;
    expect(gridFor(upright, flagCards(2)).card).toEqual({ width: 380, height: (600 - gap) / 2 });
  });

  it('stands in the shape its flag needs on a large board, side by side where that draws the flags largest', () => {
    const desk = { width: 1000, height: 690 };
    const two = gridFor(desk, flagCards(2));
    expect(two).toMatchObject({ columns: 2, rows: 1, card: { width: (1000 - FLAG_CHOICES.gap) / 2 } });
    // A desk's board, and the smallest tablet's held upright.
    for (const board of [desk, { width: 568, height: 830 }])
      for (const count of [2, 3, 4, 6]) {
        const { card } = gridFor(board, flagCards(count));
        expect(card!.width / card!.height).toBeCloseTo(4 / 3);
      }
  });

  it('keeps the whole of a share on a phone’s board, held sideways or upright however tall', () => {
    const { gap } = FLAG_CHOICES;
    expect(gridFor({ width: 880, height: 300 }, flagCards(2)).card).toEqual({ width: (880 - gap) / 2, height: 300 });
    // A 412 × 915 phone's board: its shares are as high as a desk's, but the phone keeps its cards.
    const tall = { width: 380, height: 723 };
    expect(gridFor(tall, flagCards(2)).card).toEqual({ width: 380, height: (723 - gap) / 2 });
    expect(gridFor(tall, flagCards(4)).card).toEqual({ width: (380 - gap) / 2, height: (723 - gap) / 2 });
    for (const count of [3, 6]) {
      const { columns, rows, card } = gridFor(tall, flagCards(count));
      expect(card).toEqual({ width: (380 - gap * (columns - 1)) / columns, height: (723 - gap * (rows - 1)) / rows });
    }
  });

  it('centers a short last row: its first flag starts half a flag in, and the others take two half columns each', () => {
    const grid = gridFor({ width: 600, height: 400 }, flagCards(3));
    expect([0, 1, 2].map((index) => columnOf(grid, index))).toEqual(['span 2', 'span 2', '2 / span 2']);
    const full = gridFor(upright, flagCards(4));
    expect([0, 1, 2, 3].map((index) => columnOf(full, index))).toEqual(['span 2', 'span 2', 'span 2', 'span 2']);
    expect([3, 4].map((index) => columnOf({ columns: 3, rows: 2, last: 2, card: null }, index))).toEqual(['2 / span 2', 'span 2']);
  });

  it('has rows and columns before it is measured, the last row short where it must be', () => {
    expect(gridFor(null, flagCards(3))).toEqual({ columns: 2, rows: 2, last: 1, card: null });
    expect(gridFor(null, flagCards(6))).toEqual({ columns: 3, rows: 2, last: 3, card: null });
  });
});

describe('the smallest boards in play', () => {
  /**
   * The boards a 360 × 640 phone gives, upright and sideways, as measured in the browser: the board alone (flags, blanks, pairs), and the
   * flags' share beside a map (Which flag? on easy: two fifths under it, or half beside it).
   */
  const upright = { width: 328, height: 431 };
  const sideways = { width: 608, height: 227 };
  const underMap = { width: 328, height: 166 };
  const besideMap = { width: 296, height: 227 };
  const bosnia = { width: 85 + 2 + 2 * PAIRS_INSET, height: 88 };
  const boards: readonly (readonly [string, Size, Cards])[] = [
    ...[upright, sideways].map((board) => ['six flags', board, flagCards(6)] as const),
    ...[underMap, besideMap].map((board) => ['four flags by the map', board, flagCards(4)] as const),
    ...[1, 1.5, 2].flatMap((ratio) => [upright, sideways].map((board) => [`three blanks ${ratio} wide`, board, blankCards(3, ratio)] as const)),
    ...[upright, sideways].map((board) => ['twelve cards of flags', board, pairs(12)] as const),
    ...[upright, sideways].map((board) => ['eighteen cards of flags and names', board, pairs(18, bosnia)] as const),
  ];

  it.each(boards)('draws %s a finger’s target at least, on %o', (_name, board, cards) => {
    const { card } = gridFor(board, cards);
    expect(card!.width).toBeGreaterThanOrEqual(TARGET.width);
    expect(card!.height).toBeGreaterThanOrEqual(TARGET.height);
  });
});

describe('a board measured', () => {
  afterEach(() => vi.unstubAllGlobals());

  const Board = defineComponent({
    setup() {
      const grid = useBoardGrid(useTemplateRef<HTMLElement>('board'), pairs(18, names));
      return () => h('div', { ref: 'board', 'data-columns': grid.value.columns, 'data-card': grid.value.card?.width });
    },
  });

  it('follows the board’s size', async () => {
    let resized: ResizeObserverCallback = () => {};
    const observer = { observe: vi.fn(), disconnect: vi.fn() };
    vi.stubGlobal(
      'ResizeObserver',
      vi.fn(function (callback: ResizeObserverCallback) {
        resized = callback;
        return observer;
      }),
    );
    const board = mount(Board);
    expect(board.attributes('data-columns')).toBe('6');
    expect(board.attributes('data-card')).toBeUndefined();
    expect(observer.observe).toHaveBeenCalledWith(board.element, { box: 'content-box' });
    resized([{ contentRect: phone } as ResizeObserverEntry], observer as unknown as ResizeObserver);
    await board.vm.$nextTick();
    expect(board.attributes('data-columns')).toBe('3');
    expect(board.attributes('data-card')).toBe(String((380 - 2 * 8) / 3));
    board.unmount();
    expect(observer.disconnect).toHaveBeenCalled();
  });

  it('measures an element’s border box where asked', async () => {
    let resized: ResizeObserverCallback = () => {};
    const observer = { observe: vi.fn(), disconnect: vi.fn() };
    vi.stubGlobal(
      'ResizeObserver',
      vi.fn(function (callback: ResizeObserverCallback) {
        resized = callback;
        return observer;
      }),
    );
    const Sized = defineComponent({
      setup() {
        const size = useSize(useTemplateRef<HTMLElement>('box'), 'border');
        return () => h('div', { ref: 'box', 'data-size': size.value ? `${size.value.width}×${size.value.height}` : undefined });
      },
    });
    const sized = mount(Sized);
    expect(observer.observe).toHaveBeenCalledWith(sized.element, { box: 'border-box' });
    const entry = { contentRect: { width: 90, height: 40 }, borderBoxSize: [{ inlineSize: 100, blockSize: 50 }] };
    resized([entry as unknown as ResizeObserverEntry], observer as unknown as ResizeObserver);
    await sized.vm.$nextTick();
    expect(sized.attributes('data-size')).toBe('100×50');
    // A browser without the border box's size gives the content box.
    resized([{ contentRect: { width: 90, height: 40 } } as ResizeObserverEntry], observer as unknown as ResizeObserver);
    await sized.vm.$nextTick();
    expect(sized.attributes('data-size')).toBe('90×40');
  });

  it('keeps its rows and columns where nothing can measure it', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    expect(mount(Board).attributes('data-columns')).toBe('6');
  });
});

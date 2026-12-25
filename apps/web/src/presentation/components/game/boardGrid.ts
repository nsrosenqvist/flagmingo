import { FINGER_TARGET_PX } from '@flags/domain';
import { computed, onMounted, onScopeDispose, shallowRef, toValue, type MaybeRefOrGetter, type Ref, type ShallowRef } from 'vue';

/** Width and height, in pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** A finger's target, the least a card is (docs/ui.md). */
export const TARGET: Size = { width: FINGER_TARGET_PX, height: FINGER_TARGET_PX };

/**
 * What a board holds and how it draws it: `count` cards, kept apart by `gap`, each with its border and its padding inside it (`TileBoard`
 * draws them with these). Its content is drawn that far in from the card's edge (`insetOf`).
 */
export interface Cards {
  readonly count: number;
  readonly gap: number;
  readonly padding: number;
  readonly border: number;
  /**
   * A card's narrowest and widest shape, width over height, where the board's shorter side is at least `from` pixels (always, without
   * it). Without a shape, or on a smaller board, a card takes its whole share of the board.
   */
  readonly shape?: { readonly min: number; readonly max: number; readonly from?: number };
  /**
   * Under its picture, the card's name, this many pixels high: a card is then its picture (`picture.shape`) over its name, as wide as its
   * share of the board and its height let it be.
   */
  readonly caption?: number;
  /** The smallest card its content fits in: a finger's target, or the longest name on its lines. */
  readonly least: Size;
  /**
   * What is drawn on every card: its shape (width over height). With it, the board takes the layout that draws it largest; without it,
   * the one whose cells are closest to square.
   */
  readonly picture?: { readonly shape: number };
  /** The most rows the cards may stand in. */
  readonly mostRows?: number;
  /** Whether the last row may hold fewer cards than the others, centered under them. Without it every row is full. */
  readonly shortRow?: boolean;
  /**
   * Whether the cards may run past the board's height, which then scrolls: where no layout draws them at least `least`, they stand that
   * wide at least, as many to a row as the board's width holds. Without it the layout that comes closest is taken.
   */
  readonly scroll?: boolean;
}

/** How far in from a card's edge its content is drawn: its border and its padding. */
export const insetOf = ({ padding, border }: Pick<Cards, 'padding' | 'border'>): number => padding + border;

/** The rows and columns the cards are laid out in, and each card's size: null until the board has been measured. */
export interface Grid {
  readonly columns: number;
  readonly rows: number;
  /** How many cards the last row holds: `columns` where it is full. */
  readonly last: number;
  readonly card: Size | null;
}

/** The rows `columns` take, or null where they make a layout the board doesn't take. */
function rowsOf(count: number, columns: number, cards: Cards): number | null {
  const rows = Math.ceil(count / columns);
  if (cards.shortRow ? columns > 1 && Math.ceil(count / (columns - 1)) === rows : count % columns !== 0) return null;
  return rows > (cards.mostRows ?? Infinity) ? null : rows;
}

/**
 * How good a layout is, the larger the better: short of `least`, how near its cards come to it; else how large it draws the picture, or
 * how near to square its cells are where the cards have none.
 */
function scoreOf(card: Size, cell: Size, fits: boolean, cards: Cards): number {
  const { least, picture, caption = 0 } = cards;
  if (!fits) return Math.min(card.width / least.width, card.height / least.height);
  const inset = insetOf(cards);
  if (picture) return Math.min(card.width - 2 * inset, (card.height - 2 * inset - caption) * picture.shape);
  return -Math.abs(Math.log(cell.width / cell.height));
}

/**
 * The board's one rule: the cards in rows, as many columns as keep them closest to square in the board, or as make their picture
 * largest where they have one; each card as large as its share of the board, in a shape between `shape.min` and `shape.max`, or its
 * picture over its name (`caption`). Every row is full, or only the last may be short where the board allows it (`shortRow`), and then
 * with as few columns as its rows need. A layout whose cards are smaller than `least` is taken only when none is large enough, and then
 * the one that comes closest; or, on a board that scrolls (`scroll`), the cards stand at least that wide and run past its height. Of two
 * equally good, the one with fewer columns. The same board and count always give the same rows and columns, whatever the round holds.
 * A board not measured yet (`null`) has its rows and columns and no card size.
 */
export function gridFor(board: Size | null, cards: Cards): Grid {
  const { count, gap, least } = cards;
  let best: { grid: Grid; fits: boolean; score: number } | null = null;
  for (let columns = 1; board !== null && columns <= count; columns++) {
    const rows = rowsOf(count, columns, cards);
    if (rows === null) continue;
    const cell = { width: (board.width - gap * (columns - 1)) / columns, height: (board.height - gap * (rows - 1)) / rows };
    if (cell.width <= 0 || cell.height <= 0) continue;
    const card = cardIn(cell, board, cards);
    const fits = card.width >= least.width && card.height >= least.height;
    const score = scoreOf(card, cell, fits, cards);
    if (best === null || (fits && !best.fits) || (fits === best.fits && score > best.score))
      best = { grid: { columns, rows, last: count - columns * (rows - 1), card }, fits, score };
  }
  if (board !== null && cards.scroll && !best?.fits) return scrolling(board, cards);
  if (best) return best.grid;
  let columns = Math.max(Math.ceil(Math.sqrt(count)), Math.ceil(count / (cards.mostRows ?? Infinity)));
  while (rowsOf(count, columns, cards) === null) columns++;
  const rows = rowsOf(count, columns, cards)!;
  return { columns, rows, last: count - columns * (rows - 1), card: null };
}

/**
 * A card's place on a board drawn in half columns (`tracksOf`): two of them wide, and the first card of a short last row set in by half a
 * card for each one it lacks, so that the row stands centered.
 */
export function columnOf(grid: Grid, index: number): string {
  const lacks = grid.columns - grid.last;
  return lacks > 0 && index === grid.columns * (grid.rows - 1) ? `${lacks + 1} / span 2` : 'span 2';
}

/**
 * How a board draws its grid: in half columns, two to a card (`columnOf`), so that a short last row can stand centered. Cards of a shape
 * (`shape`) or with a name under their picture (`caption`) are drawn in whole pixels once the board is measured, the grid centered on it;
 * a name's row is as high as its longest name needs. Otherwise the cards share the board equally.
 */
export function tracksOf(grid: Grid, { gap, shape, caption }: Cards): { readonly gridTemplateColumns: string; readonly gridAutoRows: string } {
  const { columns, card } = grid;
  if (card === null || !(shape || caption !== undefined))
    return { gridTemplateColumns: `repeat(${2 * columns}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)' };
  const half = Math.max(0, (Math.floor(card.width) - gap) / 2);
  return { gridTemplateColumns: `repeat(${2 * columns}, ${half}px)`, gridAutoRows: caption === undefined ? `${Math.floor(card.height)}px` : 'auto' };
}

/**
 * The cards of a board that scrolls where none of its layouts draws them at least `least` wide: as many to a row as the board's width
 * holds at that width, one at least, each its share of the width.
 */
function scrolling(board: Size, cards: Cards): Grid {
  const { count, gap, least } = cards;
  const columns = Math.min(count, Math.max(1, Math.floor((board.width + gap) / (least.width + gap))));
  const rows = Math.ceil(count / columns);
  const card = cardIn({ width: (board.width - gap * (columns - 1)) / columns, height: Infinity }, board, cards);
  return { columns, rows, last: count - columns * (rows - 1), card };
}

/** The card a board draws in a cell: its picture over its name (`caption`), or of its shape (`shape`), or the whole cell. */
function cardIn(cell: Size, board: Size, cards: Cards): Size {
  const { shape, caption, picture } = cards;
  if (caption !== undefined && picture) {
    const inset = 2 * insetOf(cards);
    const width = Math.min(cell.width, (cell.height - inset - caption) * picture.shape + inset);
    return { width, height: (width - inset) / picture.shape + caption + inset };
  }
  return shape && Math.min(board.width, board.height) >= (shape.from ?? 0) ? shaped(cell, shape) : cell;
}

/** The largest card of the allowed shapes in a cell. */
function shaped(cell: Size, shape: NonNullable<Cards['shape']>): Size {
  const ratio = Math.min(shape.max, Math.max(shape.min, cell.width / cell.height));
  return ratio * cell.height <= cell.width ? { width: ratio * cell.height, height: cell.height } : { width: cell.width, height: cell.width / ratio };
}

/**
 * An element's size, as it changes: its content box, or its border box (`border`), in pixels; null until it has been measured, and where
 * the element isn't there.
 */
export function useSize(element: Readonly<ShallowRef<HTMLElement | null>>, box: 'content' | 'border' = 'content'): Readonly<Ref<Size | null>> {
  const size = shallowRef<Size | null>(null);
  if (typeof ResizeObserver === 'undefined') return size;
  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return;
    const border = entry.borderBoxSize?.[0];
    size.value =
      box === 'border' && border
        ? { width: border.inlineSize, height: border.blockSize }
        : { width: entry.contentRect.width, height: entry.contentRect.height };
  });
  onMounted(() => {
    if (element.value) observer.observe(element.value, { box: box === 'border' ? 'border-box' : 'content-box' });
  });
  onScopeDispose(() => observer.disconnect());
  return size;
}

/** `gridFor` on a board element, as its size changes. Before the first measure it has its rows and columns, and no card size. */
export function useBoardGrid(board: Readonly<ShallowRef<HTMLElement | null>>, cards: MaybeRefOrGetter<Cards>): Readonly<Ref<Grid>> {
  const size = useSize(board);
  return computed(() => gridFor(size.value, toValue(cards)));
}

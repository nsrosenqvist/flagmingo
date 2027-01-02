/**
 * A flag drawn in parts, as coloring in sees it: its colors, the shapes of its parts, which part a finger meant, and the blank outlines
 * of other layouts. Each kind of layout says its own once, in `KINDS`. The game itself is in `paint.ts`.
 */

import { FINGER_REACH_PX } from './touch';

/** The colors a child knows by name, in the order the palette shows them. */
export const PAINTS = ['red', 'orange', 'yellow', 'green', 'blue', 'white', 'black'] as const;
export type Paint = (typeof PAINTS)[number];

/** Each color's one shade where the palette must not tell one flag's from another's. */
export const PAINT_SHADES: Readonly<Record<Paint, string>> = {
  red: '#d52b1e',
  orange: '#f77f00',
  yellow: '#fcd116',
  green: '#009e49',
  blue: '#0052b4',
  white: '#ffffff',
  black: '#000000',
};

/** A color as the game tells it: a very dark blue by a name of its own, as it is taken for purple or black where it is called blue. */
export type ColorName = Paint | 'dark-blue';

/**
 * A blue darker than this is dark blue, in relative luminance (0 black, 1 white; WCAG 2's formula): between Thailand's #2d2a4a (0.027)
 * and Romania's #002b7f (0.033), from which on a flag's blue is plainly blue.
 */
const DARK_BLUE_UNDER = 0.03;

/** What a color is called in the shade it is shown in: the shade tells, never the flag. */
export const nameOfColor = (color: Paint, shade: string): ColorName => (color === 'blue' && luminanceOf(shade) < DARK_BLUE_UNDER ? 'dark-blue' : color);

/** The relative luminance of a shade, `#rrggbb`. */
function luminanceOf(shade: string): number {
  const channel = (at: number) => {
    const value = parseInt(shade.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/**
 * A flag described part by part, in its own units: those of its SVG's viewBox. The country data's paintable flags are written in this
 * shape, and the country catalog (`CountryCatalog.paintable`, packages/app) hands them over as these.
 */
export interface FlagDesign {
  readonly code: string;
  /** `[width, height]`. */
  readonly size: readonly [number, number];
  /** The flag's own shade of each color it has, as `#rrggbb`: Sweden's blue isn't Estonia's. */
  readonly shades: Readonly<Partial<Record<Paint, string>>>;
  readonly layout: DesignLayout;
}

/** Stripes from top to bottom, or from left to right; each one's `size` is its height, or its width. */
interface Stripes {
  readonly kind: 'horizontal' | 'vertical';
  readonly stripes: readonly { readonly color: Paint; readonly size: number }[];
}

/** A field and crosses on it, the one behind first (Norway's white, then its blue). */
interface Crosses {
  readonly kind: 'cross';
  readonly field: Paint;
  readonly crosses: readonly {
    readonly color: Paint;
    /** Where the bar down is, from left to right. */
    readonly x: readonly [number, number];
    /** Where the bar across is, from top to bottom. */
    readonly y: readonly [number, number];
    /** `[left, top, right, bottom]`: where the bars end (Switzerland's). The flag's edges without it. */
    readonly box?: readonly [number, number, number, number];
  }[];
}

/** A field with a disc on it. */
interface Disc {
  readonly kind: 'disc';
  readonly field: Paint;
  readonly disc: { readonly color: Paint; readonly cx: number; readonly cy: number; readonly r: number };
}

export type DesignLayout = Stripes | Crosses | Disc;
export type LayoutKind = DesignLayout['kind'];
export const LAYOUT_KINDS: readonly LayoutKind[] = ['horizontal', 'vertical', 'cross', 'disc'];

type Size = readonly [number, number];

/** A part to draw, in the flag's units. A cross's part is its bars, drawn over the field: the part shows where nothing is over it. */
export type PartShape =
  | { readonly kind: 'rect'; readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  | { readonly kind: 'polygon'; readonly points: readonly (readonly [number, number])[] }
  | { readonly kind: 'circle'; readonly cx: number; readonly cy: number; readonly r: number };

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** What each kind of layout says of itself. */
interface Kind<L extends DesignLayout> {
  /** Each part's color, the one behind first. */
  colors(layout: L): readonly Paint[];
  shapes(layout: L, size: Size): readonly PartShape[];
  /** A point on each part where it shows: where a mark put there is seen to be on it. */
  anchors(layout: L, size: Size): readonly Point[];
  /** The kind's outline at a flag's proportions, blank: the flag's own where it is of this kind. */
  outline(from: DesignLayout, size: Size): readonly PartShape[];
}

type Rect = Extract<PartShape, { kind: 'rect' }>;

/** Stripes one way. Their outline the other way keeps the flag's stripes' widths; from another layout it is in thirds. */
const stripesOfKind = (kind: Stripes['kind']): Kind<Stripes> => ({
  colors: ({ stripes }) => stripes.map((stripe) => stripe.color),
  shapes: (layout, size) => stripesOf(layout.kind, layout.stripes, size),
  anchors: (layout, size) => stripesOf(layout.kind, layout.stripes, size).map(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 })),
  outline: (from, size) => {
    const across = (of: Stripes['kind']) => size[of === 'horizontal' ? 1 : 0];
    if (from.kind !== 'horizontal' && from.kind !== 'vertical')
      return stripesOf(
        kind,
        [1, 2, 3].map(() => ({ size: across(kind) / 3 })),
        size,
      );
    return stripesOf(
      kind,
      from.stripes.map((stripe) => ({ size: (stripe.size * across(kind)) / across(from.kind) })),
      size,
    );
  },
});

function stripesOf(kind: Stripes['kind'], stripes: readonly { readonly size: number }[], [width, height]: Size): readonly Rect[] {
  let edge = 0;
  return stripes.map(({ size }) => {
    const at = edge;
    edge += size;
    return kind === 'horizontal' ? { kind: 'rect', x: 0, y: at, width, height: size } : { kind: 'rect', x: at, y: 0, width: size, height };
  });
}

const CROSSES: Kind<Crosses> = {
  colors: ({ field, crosses }) => [field, ...crosses.map((cross) => cross.color)],
  shapes: ({ crosses }, [width, height]) => [
    { kind: 'rect', x: 0, y: 0, width, height },
    ...crosses.map(({ x: [x0, x1], y: [y0, y1], box: [left, top, right, bottom] = [0, 0, width, height] }): PartShape => ({
      kind: 'polygon',
      points: [
        [x0, top],
        [x1, top],
        [x1, y0],
        [right, y0],
        [right, y1],
        [x1, y1],
        [x1, bottom],
        [x0, bottom],
        [x0, y1],
        [left, y1],
        [left, y0],
        [x0, y0],
      ],
    })),
  ],
  // The field in the corner by the hoist; a bar on the arm above the crossing, between its edge and the next bar's, or at the
  // crossing where it is the top one.
  anchors: ({ crosses }, [width, height]) => [
    { x: crosses[0]!.x[0] / 2, y: crosses[0]!.y[0] / 2 },
    ...crosses.map(({ x, y, box: [, top] = [0, 0, width, height] }, layer) => {
      const over = crosses[layer + 1];
      return over ? { x: (x[0] + over.x[0]) / 2, y: (top + y[0]) / 2 } : { x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2 };
    }),
  ],
  outline: (from, size) => {
    const [width, height] = size;
    const bars: Crosses = {
      kind: 'cross',
      field: 'white',
      crosses: [{ color: 'white', x: [width * 0.3, width * 0.3 + height * 0.2], y: [height * 0.4, height * 0.6] }],
    };
    return CROSSES.shapes(from.kind === 'cross' ? from : bars, size);
  },
};

const DISC: Kind<Disc> = {
  colors: ({ field, disc }) => [field, disc.color],
  shapes: ({ disc: { cx, cy, r } }, [width, height]) => [
    { kind: 'rect', x: 0, y: 0, width, height },
    { kind: 'circle', cx, cy, r },
  ],
  // The field on the wider side of the disc.
  anchors: ({ disc: { cx, cy, r } }, [width]) => [
    { x: cx - r > width - cx - r ? (cx - r) / 2 : (cx + r + width) / 2, y: cy },
    { x: cx, y: cy },
  ],
  outline: (from, size) =>
    DISC.shapes(
      from.kind === 'disc' ? from : { kind: 'disc', field: 'white', disc: { color: 'white', cx: size[0] / 2, cy: size[1] / 2, r: size[1] * 0.3 } },
      size,
    ),
};

const KINDS: { readonly [K in LayoutKind]: Kind<Extract<DesignLayout, { kind: K }>> } = {
  horizontal: stripesOfKind('horizontal'),
  vertical: stripesOfKind('vertical'),
  cross: CROSSES,
  disc: DISC,
};

/** The kind's own entry: it is given only layouts of its kind. */
const kindOf = (layout: DesignLayout) => KINDS[layout.kind] as Kind<DesignLayout>;

/** Each part's color, in the order of `shapesOf`. */
export const colorsOf = ({ layout }: FlagDesign): readonly Paint[] => kindOf(layout).colors(layout);

/** The parts' shapes, the one behind first. */
export const shapesOf = ({ layout, size }: FlagDesign): readonly PartShape[] => kindOf(layout).shapes(layout, size);

/** A point on each part where it shows, in the order of `shapesOf`. */
export const anchorsOf = ({ layout, size }: FlagDesign): readonly Point[] => kindOf(layout).anchors(layout, size);

/** A layout's blank outline at the flag's proportions: the flag's own where it is the flag's kind. */
export const outlineOf = (kind: LayoutKind, { layout, size }: FlagDesign): readonly PartShape[] => KINDS[kind].outline(layout, size);

/** The flag's own shade of a color it has; the common shade of one it doesn't. */
export const shadeOf = ({ shades }: FlagDesign, color: Paint): string => shades[color] ?? PAINT_SHADES[color];

/** The part drawn at a point, the topmost; null outside the flag. */
export function drawnAt(design: FlagDesign, x: number, y: number): number | null {
  return drawnIn(shapesOf(design), design.size, x, y);
}

function drawnIn(shapes: readonly PartShape[], [width, height]: Size, x: number, y: number): number | null {
  if (x < 0 || y < 0 || x > width || y > height) return null;
  for (let index = shapes.length - 1; index >= 0; index--) if (contains(shapes[index]!, x, y)) return index;
  return null;
}

function contains(shape: PartShape, x: number, y: number): boolean {
  if (shape.kind === 'rect') return x >= shape.x && x <= shape.x + shape.width && y >= shape.y && y <= shape.y + shape.height;
  if (shape.kind === 'circle') return Math.hypot(x - shape.cx, y - shape.cy) <= shape.r;
  // Even-odd: a line from the point to the right crosses the outline an odd number of times when the point is inside.
  let inside = false;
  shape.points.forEach(([x1, y1], index) => {
    const [x2, y2] = shape.points[(index + 1) % shape.points.length]!;
    if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) inside = !inside;
  });
  return inside;
}

/** How finely a tap's reach is searched: rings out to it, and directions on each. */
const RINGS = 7;
const DIRECTIONS = 16;

/**
 * The part a tap at a point meant, in the flag's units, with the flag drawn at `unitsPerPx`; null where it meant none. A part `wanted`
 * (one of the color picked, not yet colored) takes a tap within a finger's reach of it (`FINGER_REACH_PX`), the nearest first, so that a thin bar is as easy
 * to hit as a thick one. Elsewhere a tap is on the part drawn there.
 */
export function partAt(design: FlagDesign, x: number, y: number, unitsPerPx: number, wanted: (part: number) => boolean = () => false): number | null {
  const shapes = shapesOf(design);
  const reach = FINGER_REACH_PX * unitsPerPx;
  for (let ring = 0; ring <= RINGS; ring++) {
    const radius = (reach * ring) / RINGS;
    for (let direction = 0; direction < (ring === 0 ? 1 : DIRECTIONS); direction++) {
      const angle = (2 * Math.PI * direction) / DIRECTIONS;
      const part = drawnIn(shapes, design.size, x + radius * Math.cos(angle), y + radius * Math.sin(angle));
      if (part !== null && wanted(part)) return part;
    }
  }
  return drawnIn(shapes, design.size, x, y);
}

/**
 * The smallest a flag is drawn to be colored in, in pixels: on a phone held upright, 360 px wide, above the palette. It is the
 * coloring screen's (`PaintPlay.vue`, docs/features/game-modes.md): a change to that layout that draws the board smaller must change
 * this too.
 */
export const SMALLEST_BOARD: Size = [320, 200];
/** How finely `fitsAt` looks at the flag, in pixels. */
const CELL_PX = 7;

const least = new WeakMap<FlagDesign, number | null>();

/** Whether a finger finds every part of the flag drawn at its smallest (`SMALLEST_BOARD`). */
export const fitsAFinger = (design: FlagDesign): boolean => leastHeightOf(design) !== null;

/**
 * The least height, in pixels, at which a finger finds every part of the flag: what a screen with less room than `SMALLEST_BOARD` (a
 * large system font, a small phone held sideways) keeps for it. Null for a flag with a part too thin even on that board.
 */
export function leastHeightOf(design: FlagDesign): number | null {
  const known = least.get(design);
  if (known !== undefined) return known;
  const [width, height] = design.size;
  let found: number | null = null;
  for (let px = Math.min(SMALLEST_BOARD[1], (SMALLEST_BOARD[0] * height) / width); px > 0 && fitsAt(design, px); px -= CELL_PX) found = Math.ceil(px);
  least.set(design, found);
  return found;
}

/**
 * Whether every part, with its own color picked, takes every tap on a disc a finger wide somewhere on the flag drawn `px` high, with the
 * reach `partAt` gives it. Another part of its color takes some of its taps while both are blank, which is as right: so each part is
 * looked at as the last of its color.
 */
function fitsAt(design: FlagDesign, px: number): boolean {
  const [width, height] = design.size;
  const pxPerUnit = px / height;
  // Cells about that many pixels on a side, across the whole flag.
  const [columns, rows] = [Math.round((width * pxPerUnit) / CELL_PX), Math.round((height * pxPerUnit) / CELL_PX)];
  const shapes = shapesOf(design);
  const drawn = Array.from({ length: columns * rows }, (_, cell) =>
    drawnIn(shapes, design.size, (((cell % columns) + 0.5) * width) / columns, ((Math.floor(cell / columns) + 0.5) * height) / rows),
  );
  // The cells within half a finger of one, as steps across and down.
  const radius = Math.floor(FINGER_REACH_PX / CELL_PX);
  const near: [number, number][] = [];
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) if (Math.hypot(dx, dy) <= radius) near.push([dx, dy]);
  return shapes.every((_, part) => {
    // The taps that go to the part with its color picked: those within reach of it.
    const goes = new Uint8Array(drawn.length);
    drawn.forEach((own, cell) => {
      if (own !== part) return;
      const [column, row] = [cell % columns, Math.floor(cell / columns)];
      for (const [dx, dy] of near) if (column + dx >= 0 && column + dx < columns && row + dy >= 0 && row + dy < rows) goes[cell + dy * columns + dx] = 1;
    });
    for (let row = radius; row < rows - radius; row++) {
      for (let column = radius; column < columns - radius; column++) {
        const cell = row * columns + column;
        if (near.every(([dx, dy]) => goes[cell + dy * columns + dx])) return true;
      }
    }
    return false;
  });
}

import { describe, expect, it } from 'vitest';
import {
  anchorsOf,
  colorsOf,
  drawnAt,
  fitsAFinger,
  leastHeightOf,
  nameOfColor,
  outlineOf,
  PAINT_SHADES,
  PAINTS,
  partAt,
  shadeOf,
  shapesOf,
  SMALLEST_BOARD,
  FINGER_REACH_PX,
  type FlagDesign,
} from '../src/index';
import { BW, CH, DE, DESIGNS, FR, JP, NO, SE } from './designs';

/** Norway at 800 units across 400 pixels: two units to a pixel, so a finger's reach is 56 units each way. */
const HALF = 2;
const reach = FINGER_REACH_PX * HALF;

describe('a flag drawn in parts', () => {
  it('draws stripes, crosses and discs as parts, the one behind first', () => {
    expect(shapesOf(DE)).toEqual([
      { kind: 'rect', x: 0, y: 0, width: 5, height: 1 },
      { kind: 'rect', x: 0, y: 1, width: 5, height: 1 },
      { kind: 'rect', x: 0, y: 2, width: 5, height: 1 },
    ]);
    expect(shapesOf(FR)[2]).toEqual({ kind: 'rect', x: 2, y: 0, width: 1, height: 2 });
    expect(shapesOf(JP)).toEqual([
      { kind: 'rect', x: 0, y: 0, width: 900, height: 600 },
      { kind: 'circle', cx: 450, cy: 300, r: 180 },
    ]);
    const [field, cross] = shapesOf(SE);
    expect(field).toEqual({ kind: 'rect', x: 0, y: 0, width: 16, height: 10 });
    expect(cross).toEqual({
      kind: 'polygon',
      points: [
        [5, 0],
        [7, 0],
        [7, 4],
        [16, 4],
        [16, 6],
        [7, 6],
        [7, 10],
        [5, 10],
        [5, 6],
        [0, 6],
        [0, 4],
        [5, 4],
      ],
    });
    expect(shapesOf(CH)[1]).toMatchObject({
      points: expect.arrayContaining([
        [130, 60],
        [260, 130],
        [60, 190],
      ]),
    });
    expect(colorsOf(NO)).toEqual(['red', 'white', 'blue']);
  });

  it('finds the part drawn at a point, the topmost', () => {
    expect(drawnAt(SE, 1, 1)).toBe(0);
    expect(drawnAt(SE, 6, 1)).toBe(1);
    expect(drawnAt(SE, 12, 5)).toBe(1);
    expect(drawnAt(SE, -1, 5)).toBeNull();
    expect(drawnAt(SE, 5, 11)).toBeNull();
    expect([0.5, 1.5, 2.5].map((y) => drawnAt(DE, 2, y))).toEqual([0, 1, 2]);
    expect([0.5, 1.5, 2.9].map((x) => drawnAt(FR, x, 1))).toEqual([0, 1, 2]);
    expect(drawnAt(JP, 450, 300)).toBe(1);
    expect(drawnAt(JP, 50, 50)).toBe(0);
    expect(drawnAt(CH, 160, 80)).toBe(1);
    expect(drawnAt(CH, 160, 30)).toBe(0);
    expect(drawnAt(CH, 30, 160)).toBe(0);
    expect(drawnAt(NO, 400, 400)).toBe(2);
  });

  it.each(DESIGNS)('has a point on each part of $code where that part shows', (design) => {
    const anchors = anchorsOf(design);
    expect(anchors).toHaveLength(shapesOf(design).length);
    anchors.forEach(({ x, y }, part) => expect(drawnAt(design, x, y)).toBe(part));
  });

  it('takes a tap where it is drawn when nothing near is wanted', () => {
    expect(partAt(NO, 290, 100, HALF)).toBe(0);
    expect(partAt(NO, 310, 100, HALF)).toBe(1);
    expect(partAt(NO, -1, 100, HALF)).toBeNull();
  });

  it('takes a tap within half a finger of a wanted part for it, the nearest first', () => {
    const white = (part: number) => part === 1;
    // Norway's white is 50 units each side of the blue: a tap on the red within reach of it is the white's.
    expect(partAt(NO, 300 - reach + 1, 100, HALF, white)).toBe(1);
    expect(partAt(NO, 300 - reach - 1, 100, HALF, white)).toBe(0);
    expect(partAt(NO, 400, 100, HALF, white)).toBe(1);
    // At the blue's crossing the white is farther than that.
    expect(partAt(NO, 400, 400, HALF, white)).toBe(2);
    // A tap outside the flag, by its edge, is the wanted part's too.
    expect(partAt(NO, 310, -10, HALF, white)).toBe(1);
    // Where both are wanted, the one under the finger.
    expect(partAt(NO, 400, 400, HALF, (part) => part > 0)).toBe(2);
    // Drawn smaller, the reach is wider in the flag's units.
    expect(partAt(NO, 300 - reach - 1, 100, HALF * 2, white)).toBe(1);
  });

  it('fits a finger on each part of a flag drawn at its smallest, and not a part thinner than its edge can hold', () => {
    for (const design of DESIGNS) expect(fitsAFinger(design), design.code).toBe(true);
    const sliver: FlagDesign = {
      code: 'XX',
      size: [100, 100],
      shades: {},
      layout: {
        kind: 'horizontal',
        stripes: [
          { color: 'red', size: 1 },
          { color: 'white', size: 99 },
        ],
      },
    };
    expect(fitsAFinger(sliver)).toBe(false);
    expect(leastHeightOf(sliver)).toBeNull();
    expect(leastHeightOf(sliver)).toBeNull();
  });

  it('knows how small each flag may be drawn: the more parts, the larger, and a finger wide at least', () => {
    const [two, three, five] = [JP, DE, BW].map((design) => leastHeightOf(design)!);
    expect(two).toBeGreaterThanOrEqual(2 * FINGER_REACH_PX);
    expect(three).toBeGreaterThan(two!);
    expect(five).toBeGreaterThan(three!);
    expect(five).toBeLessThanOrEqual(SMALLEST_BOARD[1]);
  });

  it('gives a color it has its own shade, and another the common one', () => {
    expect(shadeOf(SE, 'blue')).toBe('#006aa7');
    expect(shadeOf(SE, 'red')).toBe('#d52b1e');
  });

  it('calls a very dark blue dark blue, and no other color', () => {
    expect(nameOfColor('blue', '#2d2a4a')).toBe('dark-blue');
    expect(nameOfColor('blue', '#002b7f')).toBe('blue');
    expect(nameOfColor('black', '#000000')).toBe('black');
    for (const color of PAINTS) expect(nameOfColor(color, PAINT_SHADES[color])).toBe(color);
  });

  it('outlines a layout at the flag’s proportions: its own where it is the flag’s kind, stripes the other way with the flag’s widths', () => {
    expect(outlineOf('cross', SE)).toEqual(shapesOf(SE));
    expect(outlineOf('vertical', BW).map((shape) => (shape.kind === 'rect' ? shape.width : 0))).toEqual([13.5, 1.5, 6, 1.5, 13.5]);
    expect(outlineOf('horizontal', JP)).toHaveLength(3);
    for (const shape of outlineOf('horizontal', JP)) expect(shape).toMatchObject({ kind: 'rect', width: 900, height: 200 });
    expect(outlineOf('disc', DE)).toEqual([
      { kind: 'rect', x: 0, y: 0, width: 5, height: 3 },
      { kind: 'circle', cx: 2.5, cy: 1.5, r: expect.closeTo(0.9) },
    ]);
    expect(outlineOf('cross', FR)[1]).toMatchObject({ kind: 'polygon' });
  });
});

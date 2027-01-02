import { readFileSync } from 'node:fs';
import { anchorsOf, colorsOf as partColorsOf, definitionOf, drawnAt, fitsAFinger, nameOfColor, type FlagDesign } from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { countryOf, PAINTABLE_FLAGS, paintableOf } from '../src/index';

/** The flags as the game reads them: a description out of the game's shape doesn't typecheck. */
const DESIGNS: readonly FlagDesign[] = PAINTABLE_FLAGS;

/** A description as this test reads it, on its own. */
type Range = readonly [number, number];
type Described = {
  code: string;
  size: Range;
  shades: Readonly<Record<string, string>>;
  layout:
    | { kind: 'horizontal' | 'vertical'; stripes: readonly { color: string; size: number }[] }
    | { kind: 'cross'; field: string; crosses: readonly { color: string; x: Range; y: Range; box?: readonly [number, number, number, number] }[] }
    | { kind: 'disc'; field: string; disc: { color: string; cx: number; cy: number; r: number } };
};
const DESCRIBED: readonly Described[] = PAINTABLE_FLAGS;

const folder = new URL('../generated/flags/', import.meta.url);

/** A shape of the real flag: a union of rectangles (the flags here are drawn with nothing else) or a circle, and its fill. */
type Shape = { fill: string; rects: { x0: number; y0: number; x1: number; y1: number }[] } | { fill: string; circle: { cx: number; cy: number; r: number } };

const full = (color: string) => (color.length === 4 ? `#${Array.from(color.slice(1), (digit) => digit + digit).join('')}` : color).toLowerCase();

/** The rectangles a path of `M`, `H`, `V`, `h`, `v` and `z` draws, each subpath one. */
function rectsOf(d: string, dy: number) {
  const rects = [];
  for (const sub of d.split(/(?=[Mm])/)) {
    const points: [number, number][] = [];
    let [x, y] = [0, 0];
    for (const [, command, value] of sub.matchAll(/([MmHhVvLlZz])\s*([-\d.,\s]*)/g)) {
      const numbers = value!.trim()
        ? value!
            .trim()
            .split(/[\s,]+/)
            .map(Number)
        : [];
      if (command === 'M' || command === 'L') [x, y] = [numbers[0]!, numbers[1]!];
      else if (command === 'm' || command === 'l') [x, y] = [x + numbers[0]!, y + numbers[1]!];
      else if (command === 'H') x = numbers[0]!;
      else if (command === 'h') x += numbers[0]!;
      else if (command === 'V') y = numbers[0]!;
      else if (command === 'v') y += numbers[0]!;
      else continue;
      points.push([x, y + dy]);
    }
    const xs = points.map(([px]) => px);
    const ys = points.map(([, py]) => py);
    rects.push({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
  }
  return rects;
}

function shapesOf(svg: string): Shape[] {
  return [...svg.matchAll(/<(path|circle)\s([^>]*)\/>/g)].map(([, tag, attributes]) => {
    const attribute = (name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes!)?.[1];
    const fill = full(attribute('fill') ?? /fill:(#[0-9a-f]+)/i.exec(attribute('style') ?? '')?.[1] ?? '#000000');
    if (tag === 'circle') return { fill, circle: { cx: Number(attribute('cx')), cy: Number(attribute('cy')), r: Number(attribute('r')) } };
    const dy = Number(/translate\(\s*[-\d.]+[\s,]+([-\d.]+)\s*\)/.exec(attribute('transform') ?? '')?.[1] ?? 0);
    return { fill, rects: rectsOf(attribute('d')!, dy) };
  });
}

/** The real flag's color at a point: the topmost shape there. */
function realAt(shapes: readonly Shape[], x: number, y: number): string | undefined {
  let found: string | undefined;
  for (const shape of shapes) {
    const inside =
      'circle' in shape
        ? Math.hypot(x - shape.circle.cx, y - shape.circle.cy) < shape.circle.r
        : shape.rects.some((rect) => x > rect.x0 && x < rect.x1 && y > rect.y0 && y < rect.y1);
    if (inside) found = shape.fill;
  }
  return found;
}

/** The described flag's color at a point, worked out here on its own so that a mistake in the game's drawing can't hide one in the data. */
function describedAt({ layout, size: [width, height] }: Described, x: number, y: number): string {
  if (layout.kind === 'disc') return Math.hypot(x - layout.disc.cx, y - layout.disc.cy) < layout.disc.r ? layout.disc.color : layout.field;
  if (layout.kind === 'cross') {
    let color = layout.field;
    for (const {
      color: crossColor,
      x: [x0, x1],
      y: [y0, y1],
      box: [left, top, right, bottom] = [0, 0, width, height],
    } of layout.crosses) {
      if ((x > x0 && x < x1 && y > top && y < bottom) || (y > y0 && y < y1 && x > left && x < right)) color = crossColor;
    }
    return color;
  }
  let edge = 0;
  const along = layout.kind === 'horizontal' ? y : x;
  for (const stripe of layout.stripes) {
    edge += stripe.size;
    if (along < edge) return stripe.color;
  }
  return layout.stripes.at(-1)!.color;
}

const colorsOf = ({ layout }: Described): string[] =>
  layout.kind === 'disc'
    ? [layout.field, layout.disc.color]
    : layout.kind === 'cross'
      ? [layout.field, ...layout.crosses.map((cross) => cross.color)]
      : layout.stripes.map((stripe) => stripe.color);

const flags = DESCRIBED.map((flag) => ({ ...flag, svg: readFileSync(new URL(`${flag.code.toLowerCase()}.svg`, folder), 'utf8') }));

describe('the flags to color in', () => {
  it('are each a country once, with no two that only their shades tell apart', () => {
    const codes = DESCRIBED.map((flag) => flag.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(countryOf(code).twin === null || !codes.includes(countryOf(code).twin!), code).toBe(true);
    expect(codes.length).toBeGreaterThanOrEqual(20);
    expect(paintableOf('SE')?.layout.kind).toBe('cross');
    expect(paintableOf('BR')).toBeUndefined();
  });

  it('are told as dark blue where their blue is very dark', () => {
    const dark = DESIGNS.filter(({ shades }) => shades.blue !== undefined && nameOfColor('blue', shades.blue) === 'dark-blue');
    expect(dark.map(({ code }) => code).sort()).toEqual(['MU', 'NO', 'TH']);
  });

  it('have parts a finger reaches on the smallest board, and a point on each where it shows', () => {
    const { parts } = definitionOf('paint', 'medium') as { parts: number };
    expect(DESIGNS.filter((design) => partColorsOf(design).length <= parts).length).toBeGreaterThanOrEqual(30);
    for (const design of DESIGNS) {
      expect(fitsAFinger(design), design.code).toBe(true);
      anchorsOf(design).forEach(({ x, y }, part) => expect(drawnAt(design, x, y), `${design.code} ${part}`).toBe(part));
    }
  });

  it.each(flags)('$code has the proportions of its flag', ({ code, svg, size: [width, height] }) => {
    const [, , boxWidth, boxHeight] = /viewBox="([^"]*)"/.exec(svg)![1]!.split(' ').map(Number);
    expect([width, height]).toEqual([boxWidth, boxHeight]);
    expect(width / height).toBeCloseTo(countryOf(code).flagRatio, 3);
  });

  it.each(flags)('$code has a shade for each of its colors and no other', (flag) => {
    const used = new Set(colorsOf(flag));
    expect(Object.keys(flag.shades).sort()).toEqual([...used].sort());
    for (const shade of Object.values(flag.shades)) expect(shade).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(Object.values(flag.shades)).size).toBe(used.size);
  });

  it.each(flags)('$code has its parts where the flag has them, and none the same color as the part beside it', (flag) => {
    const {
      layout,
      size: [width, height],
    } = flag;
    if (layout.kind === 'horizontal' || layout.kind === 'vertical') {
      expect(layout.stripes.reduce((sum, stripe) => sum + stripe.size, 0)).toBe(layout.kind === 'horizontal' ? height : width);
      expect(layout.stripes.every((stripe, index) => index === 0 || stripe.color !== layout.stripes[index - 1]!.color)).toBe(true);
    }
    const shapes = shapesOf(flag.svg);
    const wrong: string[] = [];
    const steps = 57;
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < steps; j++) {
        const x = ((i + 0.31) / steps) * width;
        const y = ((j + 0.29) / steps) * height;
        const real = realAt(shapes, x, y);
        const described = flag.shades[describedAt(flag, x, y)];
        if (real !== described) wrong.push(`${x.toFixed(2)},${y.toFixed(2)}: ${real} not ${described}`);
      }
    }
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it.each(flags)('$code has the colors its drawing is filled with, and no more parts than its shapes can make', (flag) => {
    const shapes = shapesOf(flag.svg);
    expect(Object.values(flag.shades).sort()).toEqual([...new Set(shapes.map((shape) => shape.fill))].sort());
    const parts = flag.layout.kind === 'disc' ? 2 : flag.layout.kind === 'cross' ? 1 + flag.layout.crosses.length : flag.layout.stripes.length;
    const pieces = shapes.reduce((sum, shape) => sum + ('circle' in shape ? 1 : shape.rects.length), 0);
    expect(parts).toBeGreaterThanOrEqual(new Set(colorsOf(flag)).size);
    // A shape laid over the ones under it splits at most one part into three: the stripes of a flag drawn as bands on a field.
    expect(parts).toBeLessThanOrEqual(2 * pieces - 1);
  });
});

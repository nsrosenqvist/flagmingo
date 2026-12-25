import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { optimize } from 'svgo';
import type { CustomPlugin, XastElement } from 'svgo';
import { simplifyPath } from './simplifyPath.ts';

const require = createRequire(import.meta.url);

/** Flags `svg-country-flags` has outdated, kept in `overrides/`. */
const OVERRIDDEN: readonly string[] = ['KG', 'SY'];

/** Coordinates are rounded to this many steps across the flag. */
const STEPS_ACROSS = 10_000;

/** Coats of arms still over this many bytes get their curves thinned too. */
const HEAVY = 40_000;

/** How far an edge may move when thinned, as a part of the flag's width: a fifth of a pixel at 600 px, or a third. */
const THINNING = [1 / 3000, 1 / 1800];

export function sourceFlag(code: string): string {
  const file = `${code.toLowerCase()}.svg`;
  return readFileSync(OVERRIDDEN.includes(code) ? new URL(`../overrides/${file}`, import.meta.url) : require.resolve(`svg-country-flags/svg/${file}`), 'utf8');
}

/**
 * The flag made small, its ids made its own (several flags share a page), and its width divided by its height. Its root says its size,
 * the viewBox's: drawn on a canvas without one (the map's found flags), Firefox takes it for 300 by 150 and draws it too narrow.
 */
export function buildFlag(code: string, source: string): { svg: string; ratio: number } {
  const width = viewBoxOf(source)[2];
  const precision = Math.max(0, Math.ceil(Math.log10((STEPS_ACROSS / width) * largestScale(source))));
  const light = optimize(source, {
    multipass: true,
    floatPrecision: precision,
    plugins: [
      {
        name: 'preset-default',
        params: { overrides: { convertTransform: { transformPrecision: 6, floatPrecision: precision + 2 }, inlineStyles: { onlyMatchedOnce: false } } },
      },
      'removeTitle',
      rootWithoutSize,
      'removeScripts',
      { name: 'prefixIds', params: { prefix: code.toLowerCase(), delim: '-' } },
    ],
  }).data;
  let svg = light;
  for (const part of THINNING) if (svg.length > HEAVY) svg = optimize(light, { plugins: [joinOutlines, thinPaths(width * part), joinOutlines] }).data;
  const [, , w, h] = viewBoxOf(svg);
  return { svg: svg.replace('<svg', `<svg width="${w}" height="${h}"`), ratio: Number((w / h).toFixed(4)) };
}

/**
 * The root gets a viewBox in place of the source's width and height, which may be of another shape or unit. svgo's `removeDimensions`
 * does that to an `<svg>` inside the flag too, which throws Slovenia's coat of arms across it.
 */
const rootWithoutSize: CustomPlugin = {
  name: 'rootWithoutSize',
  fn: () => ({
    element: {
      enter: (node, parent) => {
        if (node.name !== 'svg' || parent.type !== 'root') return;
        const { width, height, ...rest } = node.attributes;
        node.attributes = { ...rest, viewBox: rest.viewBox ?? `0 0 ${Number.parseFloat(width ?? '')} ${Number.parseFloat(height ?? '')}` };
      },
    },
  }),
};

/** Some flags draw a star one unit wide and scale it up: its coordinates need the more decimals. */
function largestScale(svg: string): number {
  const scales = [...svg.matchAll(/transform="([^"]*)"/g)].map((match) => scaleOf(match[1]!));
  return Math.max(1, ...scales);
}

/** How much a transform enlarges. */
function scaleOf(transform: string): number {
  let scale = 1;
  for (const [, name, values] of transform.matchAll(/(scale|matrix)\(([^)]*)\)/g)) {
    const [a, b = a, c = 0, d = 1] = values!
      .trim()
      .split(/[\s,]+/)
      .map(Number) as [number, number?, number?, number?];
    scale *= Math.sqrt(Math.abs(name === 'scale' ? a * b : a * d - b * c));
  }
  return scale;
}

/** A shape drawn twice, filled and then outlined, becomes one path with both: half of El Salvador and Bolivia. */
const joinOutlines: CustomPlugin = {
  name: 'joinOutlines',
  fn: () => ({
    element: {
      exit: (parent) => {
        const kept: typeof parent.children = [];
        for (const node of parent.children) {
          const below = kept.at(-1);
          if (below?.type === 'element' && node.type === 'element' && outlines(node, below)) {
            const { fill: _none, ...outline } = node.attributes;
            below.attributes = { ...below.attributes, ...outline };
          } else kept.push(node);
        }
        parent.children = kept;
      },
    },
  }),
};

/** Whether `top` is nothing but the outline of the filled path right below it. */
function outlines(top: XastElement, below: XastElement): boolean {
  if (top.name !== 'path' || below.name !== 'path' || top.attributes.fill !== 'none' || top.attributes.stroke === undefined) return false;
  const plain = Object.keys(below.attributes).every((name) => ['d', 'fill', 'fill-rule'].includes(name)) && below.attributes.fill !== 'none';
  const simple = Object.keys(top.attributes).every((name) => ['d', 'fill'].includes(name) || /^stroke(-|$)/.test(name));
  const shape = (node: XastElement) => node.attributes.d?.replace(/z$/i, '');
  return plain && simple && shape(top) === shape(below);
}

/** Thins every path by a tolerance in the flag's own units, whatever its group is scaled by. */
function thinPaths(tolerance: number): CustomPlugin {
  return {
    name: 'thinPaths',
    fn: () => {
      const open: { scale: number; stroked: boolean }[] = [{ scale: 1, stroked: false }];
      const gone = new Set<XastElement>();
      return {
        element: {
          enter: (node: XastElement) => {
            const outer = open.at(-1)!;
            const { transform, stroke, d } = node.attributes;
            const here = { scale: outer.scale * scaleOf(transform ?? ''), stroked: stroke === undefined ? outer.stroked : stroke !== 'none' };
            open.push(here);
            if (node.name !== 'path' || d === undefined) return;
            const own = tolerance / here.scale;
            const thinned = simplifyPath(d, own, here.stroked ? 0 : own * 3);
            if (thinned === '') gone.add(node);
            else if (thinned.length < d.length) node.attributes.d = thinned;
          },
          exit: (node: XastElement) => {
            open.pop();
            node.children = node.children.filter((child) => child.type !== 'element' || !gone.has(child));
          },
        },
      };
    },
  };
}

function viewBoxOf(svg: string): readonly [number, number, number, number] {
  const tag = /<svg[^>]*>/.exec(svg)?.[0] ?? '';
  const box = /viewBox="([^"]+)"/
    .exec(tag)?.[1]
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (box?.length === 4 && box.every(Number.isFinite)) return box as unknown as readonly [number, number, number, number];
  const side = (name: string) => Number.parseFloat(new RegExp(`\\s${name}="([^"]+)"`).exec(tag)?.[1] ?? 'NaN');
  const [width, height] = [side('width'), side('height')];
  if (!(width > 0 && height > 0)) throw new Error('A flag without a viewBox or a size');
  return [0, 0, width, height];
}

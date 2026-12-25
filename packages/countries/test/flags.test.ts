import { readFileSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { NOT_RECTANGLES } from '../scripts/curated.ts';
import { buildFlag } from '../scripts/flags.ts';
import { COUNTRIES, countryOf } from '../src/index';

const folder = new URL('../generated/flags/', import.meta.url);
const flags = COUNTRIES.map((country) => ({ ...country, svg: readFileSync(new URL(`${country.code.toLowerCase()}.svg`, folder), 'utf8') }));

/** What could run, load or leak something in an SVG shown in the page. */
const UNSAFE = [/<script/i, /<image/i, /<foreignObject/i, /<style[^>]*>[^<]*@import/i, /\son\w+\s*=/i, /<!/, /<\?/, /javascript:/i, /data:/i];

describe('flags', () => {
  it('are one file per country', () => {
    expect(readdirSync(folder).sort()).toEqual(COUNTRIES.map((country) => `${country.code.toLowerCase()}.svg`).sort());
  });

  it.each(flags)('$code is safe to show and refers only to itself', ({ code, svg }) => {
    expect(UNSAFE.filter((pattern) => pattern.test(svg))).toEqual([]);
    expect(svg.replaceAll(/\sxmlns(:\w+)?="[^"]*"/g, '')).not.toMatch(/\/\//);
    const ids = [...svg.matchAll(/\sid="([^"]*)"/g)].map((match) => match[1]!);
    expect(ids.filter((id) => !id.startsWith(`${code.toLowerCase()}-`))).toEqual([]);
    const used = [...svg.matchAll(/href="([^"]*)"|url\(["']?([^"')]*)/g)].map((match) => match[1] ?? match[2]!);
    expect(used.filter((link) => !link.startsWith('#') || !ids.includes(link.slice(1)))).toEqual([]);
  });

  it.each(flags)('$code keeps its own proportions', ({ svg, flagRatio }) => {
    const root = /^<svg[^>]*>/.exec(svg)![0];
    expect(root).not.toMatch(/\spreserveAspectRatio=/);
    const [, , width, height] = /viewBox="([^"]*)"/.exec(root)![1]!.split(' ').map(Number);
    // Firefox draws a flag that doesn't say its size too narrow on the map.
    expect(root).toMatch(new RegExp(`^<svg width="${width}" height="${height}" `));
    expect(flagRatio).toBeCloseTo(width! / height!, 3);
  });

  it('have the proportions of the real ones', () => {
    const ratios = { SE: 1.6, CH: 1, VA: 1, GB: 2, DK: 37 / 28, US: 1.9, QA: 28 / 11, NP: 0.82 };
    for (const [code, ratio] of Object.entries(ratios)) expect(countryOf(code).flagRatio, code).toBeCloseTo(ratio, 1);
  });

  // Drawn small, a flag that isn't a rectangle shows through at a corner: Nepal's two pennants at the right. A new shape is caught here.
  it('are rectangles, but for those that are known not to be', async () => {
    const seeThrough: string[] = [];
    for (const { code, svg, flagRatio } of flags) {
      const sized = svg.replace(/^<svg width="[^"]*" height="[^"]*"/, `<svg width="60" height="${Math.round(60 / flagRatio)}"`);
      const { data, info } = await sharp(Buffer.from(sized)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const alphaAt = (x: number, y: number) => data[(y * info.width + x) * 4 + 3]!;
      const [right, bottom] = [info.width - 2, info.height - 2];
      if ([alphaAt(1, 1), alphaAt(right, 1), alphaAt(1, bottom), alphaAt(right, bottom)].some((alpha) => alpha < 128)) seeThrough.push(code);
    }
    expect(seeThrough).toEqual(NOT_RECTANGLES);
    expect(flags.filter((flag) => !flag.flagIsRectangle).map((flag) => flag.code)).toEqual(NOT_RECTANGLES);
  });

  it('are small enough to load a round of', () => {
    expect(flags.filter((flag) => flag.svg.length > 40_000).map((flag) => flag.code)).toEqual(['AF', 'BO', 'EC', 'MX', 'RS', 'SM', 'SV']);
    expect(Math.max(...flags.map((flag) => flag.svg.length))).toBeLessThan(100 * 1024);
  });
});

describe('buildFlag', () => {
  it('drops scripts, makes ids its own and gives the root a viewBox and the same size', () => {
    const source =
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><script>1</script><defs><clipPath id="a"><path d="M0 0h150v150H0z"/></clipPath></defs><circle cx="150" cy="100" r="90" fill="red" clip-path="url(#a)"/></svg>';
    const { svg, ratio } = buildFlag('SE', source);
    expect(ratio).toBe(1.5);
    expect(svg).toMatch(/^<svg width="300" height="200" [^>]*viewBox="0 0 300 200"/);
    expect(svg).toContain('id="se-a"');
    expect(svg).toContain('url(#se-a)');
    expect(svg).not.toContain('script');
  });

  it('refuses a flag whose proportions it cannot know', () => {
    expect(() => buildFlag('SE', '<svg xmlns="http://www.w3.org/2000/svg"/>')).toThrow('without a viewBox');
  });
});

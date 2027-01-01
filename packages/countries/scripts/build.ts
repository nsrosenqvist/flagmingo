import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import type { ContinentId, Country, Region } from '../src/index.ts';
import { CENTERS, CONTINENT_COUNTRIES, FIT, HOMES, LOOKALIKES, NOT_RECTANGLES, SMALL_REGIONS, TIERS, TWINS } from './curated.ts';
import { buildFlag, sourceFlag } from './flags.ts';
import { largest, middleOf, polygonArea, visualCenter } from './geometry.ts';
import type { Point, Polygon } from './geometry.ts';
import { readLand, toShapes } from './land.ts';
import type { Land } from './land.ts';
import { homesOf } from './homes.ts';
import { allNames, checkCurated, codeOfNumber, storedNames } from './names.ts';
import { LOCALES } from '../src/locales.ts';

/** Writes `generated/` from the sources and the hand-made choices. Run by `pnpm --filter @flags/countries data`. */

/** Steps across the world the shapes are rounded to: about 400 m. */
const QUANTIZATION = 1e5;
/** What the map shows of the whole world: Antarctica and the empty Arctic left out, Russia's far east in one piece. */
const WORLD: Region['bounds'] = [-170, -56, 190, 78];

const out = new URL('../generated/', import.meta.url);
const continentOf = new Map(Object.entries(CONTINENT_COUNTRIES).flatMap(([id, codes]) => codes.map((code) => [code, id as ContinentId] as const)));
const codes = [...continentOf.keys()].sort();

const { land, neighbors } = readLand((numeric) => {
  const code = codeOfNumber(numeric);
  return code !== undefined && continentOf.has(code) ? code : undefined;
});
const landOf = new Map(land.flatMap((piece) => (piece.code === null ? [] : [[piece.code, piece.polygons] as const])));

function polygonsOf(code: string): Land['polygons'] {
  const polygons = landOf.get(code);
  if (polygons === undefined) throw new Error(`${code} has no shape`);
  return polygons;
}

function lookalikesOf(code: string): string[] {
  const own = LOOKALIKES[code] ?? [];
  return [...new Set([...own, ...codes.filter((other) => LOOKALIKES[other]?.includes(code))])];
}

/** How much land a country has, as the map draws it. */
const areaOf = (code: string): number => polygonsOf(code).reduce((sum, polygon) => sum + polygonArea(polygon), 0);

const centerOf = (code: string) => placeIn(code, visualCenter);

/** A place in a country's largest part, or the curated one, for the data. */
function placeIn(code: string, pick: (polygon: Polygon) => Point): [number, number] {
  const [x, y] = CENTERS[code] ?? pick(largest(polygonsOf(code)));
  const round = (value: number) => Number(value.toFixed(3));
  return [round(x > 180 ? x - 360 : x), round(y)];
}

/** A box around the countries' main parts, to the nearest tenth of a degree outward. Across the antimeridian, east passes 180. */
function boundsOf(members: readonly string[]): [number, number, number, number] {
  const shown: Point[] = members.flatMap((code) => {
    const [west, south, east, north] = FIT[code] ?? [-180, -90, 540, 90];
    return polygonsOf(code).flatMap((polygon) => polygon[0]!.filter(([x, y]) => x >= west && x <= east && y >= south && y <= north));
  });
  const crosses = shown.some(([x]) => x > 170) && shown.some(([x]) => x < -150);
  const xs = shown.map(([x]) => (crosses && x < 0 ? x + 360 : x));
  const ys = shown.map(([, y]) => y);
  const min = (values: number[]) => Math.floor(values.reduce((a, b) => Math.min(a, b)) * 10) / 10;
  const max = (values: number[]) => Math.ceil(values.reduce((a, b) => Math.max(a, b)) * 10) / 10;
  return [min(xs), min(ys), max(xs), max(ys)];
}

for (const locale of LOCALES) checkCurated(locale, codes);
const names = allNames(codes);

rmSync(out, { recursive: true, force: true });
mkdirSync(new URL('flags/', out), { recursive: true });
mkdirSync(new URL('names/', out), { recursive: true });

const placed = codes.map((code) => ({ code, continent: continentOf.get(code)!, center: centerOf(code) }));
const homes = homesOf(placed, SMALL_REGIONS, HOMES);

const bySize = codes.toSorted((a, b) => areaOf(b) - areaOf(a));
const countries: Country[] = codes.map((code) => {
  const { svg, ratio } = buildFlag(code, sourceFlag(code));
  writeFileSync(new URL(`flags/${code.toLowerCase()}.svg`, out), `${svg}\n`);
  return {
    code,
    tier: TIERS[1].includes(code) ? 1 : TIERS[2].includes(code) ? 2 : 3,
    rank: bySize.indexOf(code) + 1,
    continent: continentOf.get(code)!,
    flagRatio: ratio,
    flagIsRectangle: !NOT_RECTANGLES.includes(code),
    lookalikes: lookalikesOf(code),
    twin: TWINS.find((pair) => pair.includes(code))?.find((other) => other !== code) ?? null,
    center: centerOf(code),
    middle: placeIn(code, middleOf),
    neighbors: neighbors.get(code) ?? [],
    home: homes.get(code)!,
  };
});

const regions: Region[] = [
  { id: 'world', kind: 'world', countries: codes, bounds: WORLD },
  ...Object.entries(CONTINENT_COUNTRIES).map(([id, members]): Region => ({ id, kind: 'continent', countries: members, bounds: boundsOf(members) })),
  ...Object.entries(SMALL_REGIONS).map(([id, members]): Region => ({ id, kind: 'small', countries: members, bounds: boundsOf(members) })),
];

const shapes = JSON.stringify(toShapes(land, QUANTIZATION));
writeFileSync(new URL('shapes.json', out), `${shapes}\n`);
// One file of names per language, so the app loads only the player's.
const tables = {
  'countries.json': countries,
  'regions.json': regions,
  ...Object.fromEntries(Object.entries(names).map(([locale, table]) => [`names/${locale}.json`, storedNames(table)])),
};
for (const [file, rows] of Object.entries(tables)) writeFileSync(new URL(file, out), JSON.stringify(rows));
execFileSync('pnpm', ['exec', 'oxfmt', ...Object.keys(tables).map((file) => fileURLToPath(new URL(file, out)))], {
  cwd: fileURLToPath(new URL('../../../', import.meta.url)),
  stdio: 'inherit',
});
console.log(
  `${countries.length} countries in ${LOCALES.length} languages, ${regions.length} regions, shapes ${Math.round(gzipSync(shapes).length / 1024)} KB gzipped`,
);

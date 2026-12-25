import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature, mergeArcs, neighbors } from '#topojson-client';
import { topology } from 'topojson-server';
import { boxOf, inPolygon, largest, unwrapRing } from './geometry.ts';
import type { Point, Polygon, Ring } from './geometry.ts';

const require = createRequire(import.meta.url);

interface Geometry {
  readonly type: 'Polygon' | 'MultiPolygon';
  readonly arcs: unknown[];
  readonly id?: string;
  readonly properties: { readonly name: string };
}
interface Atlas {
  readonly objects: { readonly countries: { readonly geometries: Geometry[] } };
}

/** A piece of land: a country, or scenery (`code: null`). */
export interface Land {
  readonly code: string | null;
  readonly polygons: readonly Polygon[];
}

/** Natural Earth's entries that belong to a country of ours under another name or id (ADR 0002, docs/data-sources.md). */
const PART_OF: Readonly<Record<string, string>> = {
  Kosovo: 'XK',
  Somaliland: 'SO',
  'N. Cyprus': 'CY',
  Åland: 'FI',
  'Hong Kong': 'CN',
  Macao: 'CN',
};

/** Drawn with Russia in Natural Earth; ours is Ukraine's. A point well inside finds the polygon. */
const CRIMEA: Point = [34.1, 45.2];

/**
 * Natural Earth draws Morocco down to the line of control. Western Sahara starts at 27°40′ north: what is south of it in
 * Morocco's shape is joined to Natural Earth's "W. Sahara", which is scenery.
 */
const WESTERN_SAHARA_NORTH = 27.67;
const WESTERN_SAHARA = 'W. Sahara';

/** Borders that exist only through a part far from the country (French Guiana) or an enclave (Ceuta, Melilla). */
const NOT_NEIGHBORS: readonly (readonly [string, string])[] = [
  ['FR', 'BR'],
  ['FR', 'SR'],
  ['ES', 'MA'],
];

/** A real border too short for the 1:50m shapes: 150 m at Kazungula. */
const ALSO_NEIGHBORS: readonly (readonly [string, string])[] = [['BW', 'ZM']];

const read = (file: string): Atlas => JSON.parse(readFileSync(require.resolve(`world-atlas/${file}`), 'utf8')) as Atlas;

export interface LandData {
  readonly land: readonly Land[];
  readonly neighbors: ReadonlyMap<string, readonly string[]>;
}

/** Every piece of land, with the disputed areas as ADR 0002 has them, and who borders whom. `codeOf` takes an ISO number. */
export function readLand(codeOf: (numeric: string) => string | undefined): LandData {
  const atlas = read('countries-50m.json');
  const parts = new Map<string, unknown[]>();
  const scenery: Geometry[] = [];
  const add = (code: string, geometry: unknown) => parts.set(code, [...(parts.get(code) ?? []), geometry]);

  for (const geometry of atlas.objects.countries.geometries) {
    const code = PART_OF[geometry.properties.name] ?? codeOf(geometry.id ?? '');
    if (code === undefined) scenery.push(geometry);
    else if (code === 'RU') {
      const polygons = polygonsOf(atlas, geometry);
      const crimea = polygons.findIndex((polygon) => inPolygon(CRIMEA, polygon));
      if (crimea < 0 || boxOf(polygons[crimea]![0]!)[2] > 37) throw new Error('Crimea is no longer a polygon of its own in Russia: cut it at the isthmus.');
      add('RU', { type: 'MultiPolygon', arcs: geometry.arcs.filter((_, i) => i !== crimea) });
      add('UA', { type: 'Polygon', arcs: geometry.arcs[crimea] });
    } else add(code, geometry);
  }

  const codes = [...parts.keys()].sort();
  const merged = codes.map((code) => (parts.get(code)!.length === 1 ? parts.get(code)![0] : mergeArcs(atlas, parts.get(code)!)));
  const pairOf = (pairs: typeof NOT_NEIGHBORS, code: string) => pairs.flatMap(([a, b]) => (a === code ? [b] : b === code ? [a] : []));
  const borders = new Map(
    neighbors(merged).map((found, i) => {
      const code = codes[i]!;
      const apart = pairOf(NOT_NEIGHBORS, code);
      return [code, [...found.map((j) => codes[j]!).filter((other) => !apart.includes(other)), ...pairOf(ALSO_NEIGHBORS, code)].sort()];
    }),
  );

  const fine = read('countries-10m.json');
  const tuvalu = fine.objects.countries.geometries.find((geometry) => codeOf(geometry.id ?? '') === 'TV');
  if (tuvalu === undefined) throw new Error('Tuvalu is missing from countries-10m.json');
  borders.set('TV', []);

  const [morocco, southOfIt] = cutMorocco(polygonsOf(atlas, merged[codes.indexOf('MA')]));
  const land: Land[] = [
    ...codes.map((code, i) => ({ code, polygons: code === 'MA' ? morocco : polygonsOf(atlas, merged[i]) })),
    { code: 'TV', polygons: polygonsOf(fine, tuvalu) },
    ...scenery.map((geometry) => {
      const polygons = polygonsOf(atlas, geometry);
      return { code: null, polygons: geometry.properties.name === WESTERN_SAHARA ? joined([...polygons, southOfIt]) : polygons };
    }),
  ];
  return { land: land.map((piece) => ({ ...piece, polygons: together(piece.polygons.map(drawable)) })), neighbors: borders };
}

/** Morocco itself, and the part of its shape that is Western Sahara. The line between them joins the last points on each side. */
function cutMorocco(polygons: readonly Polygon[]): [Polygon[], Polygon] {
  const main = largest(polygons);
  const ring = main[0]!;
  const isSouth = ([, y]: Point) => y < WESTERN_SAHARA_NORTH;
  const from = ring.findIndex(isSouth);
  const to = ring.findLastIndex(isSouth);
  if (from < 1 || !ring.slice(from, to + 1).every(isSouth)) throw new Error("Morocco's shape no longer crosses into Western Sahara once: look at it again.");
  const north: Polygon = [[...ring.slice(0, from + 1), ...ring.slice(to)]];
  return [polygons.map((polygon) => (polygon === main ? north : polygon)), [[...ring.slice(from, to + 1), ring[from]!]]];
}

/** Polygons that share a border as one, without the border. */
function joined(polygons: readonly Polygon[]): Polygon[] {
  const together = topology({ parts: { type: 'GeometryCollection', geometries: polygons.map((coordinates) => ({ type: 'Polygon', coordinates })) } }) as {
    objects: { parts: { geometries: unknown[] } };
  };
  return polygonsOf(together as unknown as Atlas, mergeArcs(together, together.objects.parts.geometries));
}

function polygonsOf(atlas: Atlas, geometry: unknown): Polygon[] {
  const { geometry: found } = feature(atlas, geometry) as { geometry: { type: string; coordinates: unknown } };
  return found.type === 'Polygon' ? [found.coordinates as Polygon] : (found.coordinates as Polygon[]);
}

/** Natural Earth closes Antarctica with a ring of its own along the pole: a line without an area, which tears the shape. */
const alongPole = (ring: Ring): boolean => ring.every(([, y]) => y < -89.9);

/** No jump at the antimeridian, and a ring around the pole (Antarctica) closed along the bottom of the map. */
function drawable(polygon: Polygon): Polygon {
  return polygon
    .filter((ring) => !alongPole(ring))
    .map((ring) => {
      const points = unwrapRing(ring);
      const first = points[0]!;
      const last = points.at(-1)!;
      if (Math.abs(last[0] - first[0]) > 180) points.push([last[0], -90], [first[0], -90], first);
      return boxOf(points)[0] < -180 ? moved(points) : points;
    });
}

const moved = (ring: Ring): Ring => ring.map(([x, y]) => [x + 360, y] as const);

/** Parts just past the antimeridian go on the side of the largest part: Fiji's eastern islands, Russia's Chukotka. */
function together(polygons: readonly Polygon[]): Polygon[] {
  const [main] = boxOf(largest(polygons)[0]!);
  return polygons.map((polygon) => (main - boxOf(polygon[0]!)[2] > 180 ? polygon.map(moved) : polygon));
}

/** The file the map loads: TopoJSON, where a shared border is stored once. */
export function toShapes(land: readonly Land[], quantization: number): object {
  const features = land.map(({ code, polygons }) => ({
    type: 'Feature',
    ...(code === null ? {} : { id: code }),
    properties: { code },
    geometry: polygons.length === 1 ? { type: 'Polygon', coordinates: polygons[0] } : { type: 'MultiPolygon', coordinates: polygons },
  }));
  return topology({ shapes: { type: 'FeatureCollection', features } }, quantization) as object;
}

import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { boxOf, inPolygon, inShape, largest, polygonArea } from '../scripts/geometry.ts';
import type { Point, Polygon } from '../scripts/geometry.ts';
import { CONTINENTS, COUNTRIES, countryOf, REGIONS, regionOf, shapesToGeoJson } from '../src/index';
import type { ShapeFeature } from '../src/index';

const file = readFileSync(new URL('../generated/shapes.json', import.meta.url));
const { features } = shapesToGeoJson(JSON.parse(file.toString()) as Parameters<typeof shapesToGeoJson>[0]);
const polygonsOf = ({ geometry }: ShapeFeature): readonly Polygon[] => (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates);
const shapeOf = new Map(features.flatMap((shape) => (shape.properties.code === null ? [] : [[shape.properties.code, polygonsOf(shape)] as const])));

/** The code of the country at a place; `null` for scenery, `undefined` for the sea. */
function at(longitude: number, latitude: number): string | null | undefined {
  const found = features.filter((shape) => inShape([longitude, latitude], polygonsOf(shape)));
  expect(found.length).toBeLessThanOrEqual(1);
  return found[0]?.properties.code;
}

describe('shapes', () => {
  it('are one per country, named by its code, and scenery without one', () => {
    const own = features.filter((shape) => shape.properties.code !== null);
    expect(own.map((shape) => shape.properties.code).sort()).toEqual(COUNTRIES.map((country) => country.code));
    expect(own.filter((shape) => shape.id !== shape.properties.code)).toEqual([]);
    expect(features.filter((shape) => shape.properties.code === null && shape.id !== undefined)).toEqual([]);
  });

  it('load fast enough for a phone', () => {
    expect(gzipSync(file).length).toBeLessThan(300 * 1024);
  });

  it.each([
    ['Simferopol', 34.1, 44.95, 'UA'],
    ['Hargeisa', 44.06, 9.56, 'SO'],
    ['Kyrenia', 33.3, 35.3, 'CY'],
    ['Laayoune', -13.2, 27.15, null],
    ['Dakhla, inland', -15, 23.7, null],
    ['Tarfaya', -12.8, 27.9, 'MA'],
    ['Pristina', 21.17, 42.66, 'XK'],
    ['Taipei', 121.5, 25.0, 'TW'],
    ['Ramallah', 35.2, 31.9, 'PS'],
    ['Nuuk, inland', -49, 64.5, null],
    ['Antarctica', 0, -80, null],
    ['Cayenne, inland', -53, 4, 'FR'],
    ['Anadyr, past the antimeridian', -175, 66.5, 'RU'],
    ['The Baltic Sea', 19, 56.5, undefined],
  ] as const)('have %s where it belongs', (_, longitude, latitude, code) => expect(at(longitude, latitude)).toBe(code));

  it('have no streaks across the map', () => {
    for (const [code, polygons] of shapeOf) {
      for (const [ring] of polygons) {
        const [west, , east] = boxOf(ring!);
        expect(east - west, code).toBeLessThan(180);
      }
    }
  });

  it('have Antarctica in one piece along the bottom of the map', () => {
    const south = features.flatMap((shape) => (shape.properties.code === null ? polygonsOf(shape) : [])).filter((polygon) => boxOf(polygon[0]!)[1] < -80);
    const [mainland] = south.filter((polygon) => boxOf(polygon[0]!)[1] === -90);
    expect(mainland).toHaveLength(1);
    const [west, , east, north] = boxOf(mainland![0]!);
    expect(east - west).toBeCloseTo(360, 0);
    expect(north).toBeCloseTo(-63.2, 0);
    // The line along the pole is drawn once, from one side to the other.
    expect(mainland![0]!.filter(([, y]) => y === -90)).toHaveLength(2);
    for (const longitude of [-175, -120, -60, 60, 120, 175]) expect(at(longitude, -86), String(longitude)).toBeNull();
  });

  it('are closed rings with an area, however small the country', () => {
    for (const [code, polygons] of shapeOf) {
      for (const ring of polygons.flat()) {
        expect(ring.at(-1), code).toEqual(ring[0]);
        expect(ring.length, code).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it("hold each country's center and its middle inside its largest part", () => {
    for (const { code, center, middle } of COUNTRIES) {
      const main = largest(shapeOf.get(code)!);
      for (const [x, y] of [center, middle]) expect(inPolygon([x, y], main) || inPolygon([x + 360, y], main), code).toBe(true);
    }
  });

  it('have the middle where the eye does: Chile’s half way down, not in the roomy desert up north', () => {
    const middleOf = (code: string) => countryOf(code).middle;
    expect(middleOf('CL')[1]).toBeLessThan(-35);
    expect(middleOf('IT')[1]).toBeLessThan(43.5);
    // Russia's own, in Siberia, would be off a map of Europe.
    expect(middleOf('RU')).toEqual(countryOf('RU').center);
  });
});

describe('regions', () => {
  const small = REGIONS.filter((region) => region.kind === 'small');

  it('are the world, the continents and small ones', () => {
    expect(REGIONS.map((region) => region.id).slice(0, 7)).toEqual(['world', ...CONTINENTS]);
    expect(REGIONS.slice(0, 7).map((region) => region.kind)).toEqual(['world', ...CONTINENTS.map(() => 'continent')]);
    expect(new Set(REGIONS.map((region) => region.id)).size).toBe(REGIONS.length);
    expect(REGIONS.filter((region) => !/^[a-z]+(-[a-z]+)*$/.test(region.id))).toEqual([]);
    expect(regionOf('nordics').countries).toEqual(['SE', 'NO', 'DK', 'FI', 'IS']);
    expect(() => regionOf('atlantis')).toThrow(RangeError);
  });

  it('rank the countries by their land, the largest first', () => {
    const ranked = [...COUNTRIES].sort((a, b) => a.rank - b.rank);
    expect(ranked.map(({ rank }) => rank)).toEqual(COUNTRIES.map((_, index) => index + 1));
    const areas = ranked.map(({ code }) => shapeOf.get(code)!.reduce((sum, polygon) => sum + polygonArea(polygon), 0));
    // The shapes are rounded to a grid: two countries as good as equally large may come out the other way round.
    for (const [index, area] of areas.slice(1).entries()) expect(area, ranked[index + 1]!.code).toBeLessThan(areas[index]! * 1.01 + 0.001);
  });

  it('put every country in the world and on its own continent', () => {
    expect([...regionOf('world').countries].sort()).toEqual(COUNTRIES.map((country) => country.code));
    for (const id of CONTINENTS) {
      expect([...regionOf(id).countries].sort(), id).toEqual(COUNTRIES.filter((country) => country.continent === id).map((country) => country.code));
    }
  });

  it('show each of their countries', () => {
    for (const { id, countries, bounds } of REGIONS) {
      const [west, south, east, north] = bounds;
      expect(west < east && south < north && east - west <= 360, id).toBe(true);
      for (const { code, center } of COUNTRIES.filter((country) => countries.includes(country.code))) {
        const x = center[0] < west ? center[0] + 360 : center[0];
        expect(x > west && x < east && center[1] > south && center[1] < north, `${code} in ${id}`).toBe(true);
      }
    }
  });

  const mercator = (latitude: number) => (Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360)) * 180) / Math.PI;

  it.each(small)('$id has four to nine countries, whole and big enough for a finger on a phone', ({ countries, bounds }) => {
    const [west, south, east, north] = bounds;
    expect(countries.length).toBeGreaterThanOrEqual(4);
    expect(countries.length).toBeLessThanOrEqual(9);
    expect(new Set(countries).size).toBe(countries.length);
    // A map 412 by 560 pixels.
    const scale = Math.min(412 / (east - west), 560 / (mercator(north) - mercator(south)));
    for (const code of countries) {
      const box = boxOf(largest(shapeOf.get(code)!)[0] as readonly Point[]);
      expect(box[0] >= west && box[1] >= south && box[2] <= east && box[3] <= north, code).toBe(true);
      const size = scale * Math.max(box[2] - box[0], mercator(box[3]) - mercator(box[1]));
      expect(size, code).toBeGreaterThanOrEqual(28);
    }
  });
});

// @vitest-environment node
import type { ShapeCollection } from '@flags/countries';
import { toPlane } from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { shareIn, isOn, placesOf } from '../../src/presentation/map/shapes';

const { countryOf, loadShapes } = catalog;

type Ring = [number, number][];
const box = (west: number, south: number, east: number, north: number): Ring => [
  [west, south],
  [east, south],
  [east, north],
  [west, north],
  [west, south],
];
const shapesOf = (code: string, ...polygons: Ring[][]): ShapeCollection => ({
  type: 'FeatureCollection',
  features: [{ type: 'Feature', properties: { code }, geometry: { type: 'MultiPolygon', coordinates: polygons } }],
});

describe('a place', () => {
  it('is as large as the part its flag sits on, its other parts kept for taps', () => {
    const [fiji] = placesOf(shapesOf('FJ', [box(177, -19, 180, -16)], [box(-180, -17, -179.8, -16)]), () => [178, -17.8]);
    expect(fiji!.width).toBeCloseTo(3 / 360);
    expect(fiji!.parts).toHaveLength(2);
  });

  it('measures the land a player sees by its area, and how far it reaches by the box round it', () => {
    // A long thin coast with the flag on it, and an island with a larger box.
    const coastal = shapesOf('NO', [box(0, 0, 1, 10)], [box(20, 0, 32, 1)]);
    const [norway] = placesOf(coastal, () => [0.5, 5]);
    const coast = { width: 1 / 360, height: toPlane(0, 0).y - toPlane(0, 10).y };
    expect(norway!.width).toBeCloseTo(coast.width);
    expect(norway!.height).toBeCloseTo(coast.height);
    expect(norway!.landSide).toBeCloseTo(Math.sqrt(coast.width * coast.height));
  });

  it('finds its flag on a part past 180°', () => {
    const [russia] = placesOf(shapesOf('RU', [box(170, 60, 190, 70)], [box(30, 50, 31, 51)]), () => [-175, 65]);
    expect(russia!.width).toBeCloseTo(20 / 360);
  });

  it('has its flag on its largest part, as the country data puts it', async () => {
    const places = placesOf(await loadShapes(), (code) => countryOf(code).center);
    const norway = places.find(({ code }) => code === 'NO')!;
    expect(norway.height).toBeLessThan(toPlane(0, 57).y - toPlane(0, 72).y);
    for (const { code, center, parts } of places) {
      const on = parts.some(({ rings }) => isOn(center, rings) || isOn({ x: center.x + 1, y: center.y }, rings));
      expect(on, code).toBe(true);
    }
  });

  it('lies on the plane as a web map draws it', () => {
    expect(toPlane(0, 0).x).toBe(0.5);
    expect(toPlane(0, 0).y).toBeCloseTo(0.5);
  });
});

describe('how much of a country lies in a box', () => {
  const square = (x: number, y: number, side: number) => [
    { x, y },
    { x: x + side, y },
    { x: x + side, y: y + side },
    { x, y: y + side },
  ];
  const part = (x: number, y: number, side: number, ...holes: ReturnType<typeof square>[]) => ({
    box: { minX: x, minY: y, maxX: x + side, maxY: y + side },
    rings: [square(x, y, side), ...holes],
  });

  it('is its land’s share, islands and holes too', () => {
    const country = { parts: [part(0, 0, 0.2), part(0.4, 0, 0.1)] };
    expect(shareIn(country, { minX: 0.5, minY: 0.5, maxX: 0.6, maxY: 0.6 })).toBe(0);
    expect(shareIn(country, { minX: 0.1, minY: 0.05, maxX: 0.3, maxY: 1 })).toBeCloseTo(0.3);
    expect(shareIn(country, { minX: -0.1, minY: -1, maxX: 0.6, maxY: 2 })).toBeCloseTo(1);
    const holed = { parts: [part(0, 0, 0.2, square(0.1, 0.1, 0.1))] };
    expect(shareIn(holed, { minX: 0.1, minY: 0, maxX: 0.2, maxY: 0.2 })).toBeCloseTo(1 / 3);
  });

  it('is so on whichever copy of the world it is drawn', () => {
    expect(shareIn({ parts: [part(1.1, 0, 0.2)] }, { minX: 0.1, minY: 0, maxX: 0.2, maxY: 1 })).toBeCloseTo(0.5);
  });
});

// @vitest-environment node
import type { ShapeCollection } from '@flags/countries';
import { FINGER_REACH_PX, toPlane } from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { pickCountry, SLIP } from '../../src/presentation/map/pickCountry';
import { placesOf } from '../../src/presentation/map/shapes';
import { worldSize } from '../../src/presentation/map/sizes';

type Ring = [number, number][];
const box = (west: number, south: number, east: number, north: number): Ring => [
  [west, south],
  [east, south],
  [east, north],
  [west, north],
  [west, south],
];
const country = (code: string | null, ...rings: Ring[]) => ({
  type: 'Feature' as const,
  properties: { code },
  geometry: { type: 'Polygon' as const, coordinates: rings },
});

/** Italy round San Marino (a hole) and Vatican City (no hole: too small for one), Malta alone at sea, Fiji on both sides of 180°. */
const SHAPES: ShapeCollection = {
  type: 'FeatureCollection',
  features: [
    country('IT', box(10, 40, 14, 46), box(12, 43.5, 12.5, 44)),
    country('SM', box(12, 43.5, 12.5, 44)),
    country('VA', box(12.45, 41.9, 12.455, 41.905)),
    country('MT', box(14.3, 35.8, 14.6, 36.1)),
    country(null, box(0, 30, 9, 34)),
    {
      type: 'Feature',
      properties: { code: 'FJ' },
      geometry: { type: 'MultiPolygon', coordinates: [[box(177, -19, 180, -16)], [box(-180, -17, -179.8, -16)]] },
    },
  ],
};
const VATICAN = [12.4525, 41.9025] as const;
const CENTERS: Readonly<Record<string, readonly [number, number]>> = {
  IT: [12, 42.5],
  SM: [12.25, 43.75],
  VA: VATICAN,
  MT: [14.45, 35.95],
  FJ: [178, -17.8],
};
const PLACES = placesOf(SHAPES, (code) => CENTERS[code]!);
/** South Africa round Lesotho (a hole). */
const LESOTHO = [28.25, -29.6] as const;
const AFRICA = placesOf(
  { type: 'FeatureCollection', features: [country('ZA', box(16, -35, 33, -22), box(27, -30.7, 29.5, -28.6)), country('LS', box(27, -30.7, 29.5, -28.6))] },
  (code) => (code === 'ZA' ? [22, -30] : LESOTHO),
);
const everyone = () => true;

/** A tap that many pixels from a place, at a zoom. */
function tapAt([lng, lat]: readonly [number, number], zoom: number, dx = 0, dy = 0) {
  const { x, y } = toPlane(lng, lat);
  return { x: x + dx / worldSize(zoom), y: y + dy / worldSize(zoom) };
}

describe('the country a tap means', () => {
  it('is the one under the finger', () => {
    expect(pickCountry(tapAt([11, 45], 5), 5, PLACES, everyone)).toBe('IT');
    expect(pickCountry(tapAt([12.25, 43.75], 8), 8, PLACES, everyone)).toBe('SM');
  });

  it('is the nearest within a finger’s reach, and no further', () => {
    expect(pickCountry(tapAt([14.6, 36], 5, FINGER_REACH_PX - 2), 5, PLACES, everyone)).toBe('MT');
    expect(pickCountry(tapAt([14.6, 36], 5, FINGER_REACH_PX + 2), 5, PLACES, everyone)).toBeNull();
    expect(pickCountry(tapAt([10, 45], 5, -20), 5, PLACES, everyone)).toBe('IT');
  });

  it('is the small one inside a large one from a finger’s reach round its middle, as at sea, where the large one has land to spare', () => {
    expect(pickCountry(tapAt(VATICAN, 4, FINGER_REACH_PX - 2), 4, PLACES, everyone)).toBe('VA');
    expect(pickCountry(tapAt(VATICAN, 4, 0, -(FINGER_REACH_PX - 2)), 4, PLACES, everyone)).toBe('VA');
    expect(pickCountry(tapAt(VATICAN, 4, FINGER_REACH_PX + 2), 4, PLACES, everyone)).toBe('IT');
    expect(pickCountry(tapAt(LESOTHO, 3, FINGER_REACH_PX - 4), 3, AFRICA, everyone)).toBe('LS');
    expect(pickCountry(tapAt(LESOTHO, 3, 0, FINGER_REACH_PX - 2), 3, AFRICA, everyone)).toBe('LS');
    expect(pickCountry(tapAt(LESOTHO, 3, FINGER_REACH_PX + 6), 3, AFRICA, everyone)).toBe('ZA');
  });

  it('is the land round a small one on a map where that land is small too: the player zooms in for the small one', () => {
    expect(pickCountry(tapAt(VATICAN, 2, 4), 2, PLACES, everyone)).toBe('IT');
    expect(pickCountry(tapAt(LESOTHO, 1.5, 12), 1.5, AFRICA, everyone)).toBe('ZA');
    expect(pickCountry(tapAt(LESOTHO, 1.5), 1.5, AFRICA, everyone)).toBe('LS');
  });

  it('is a tiny one alone at sea from a finger’s reach round it, however small it is drawn', () => {
    expect(pickCountry(tapAt([14.45, 35.95], 1, FINGER_REACH_PX - 2), 1, PLACES, everyone)).toBe('MT');
  });

  it('is the one in reach that can be tapped rather than the one under the finger that can’t', () => {
    expect(pickCountry(tapAt([14.6, 36], 5, 10), 5, PLACES, (code) => code === 'MT')).toBe('MT');
    expect(pickCountry(tapAt(VATICAN, 4), 4, PLACES, (code) => code !== 'VA')).toBe('IT');
    expect(pickCountry(tapAt([11, 42], 8), 8, PLACES, (code) => code === 'SM')).toBe('IT');
  });

  it('is not a large neighbor when the finger is well inside another country, but still a small one', () => {
    const neighbors = placesOf({ type: 'FeatureCollection', features: [country('NO', box(0, 60, 10, 70)), country('SE', box(10, 60, 20, 70))] }, (code) =>
      code === 'NO' ? [5, 65] : [15, 65],
    );
    const onlySweden = (code: string) => code === 'SE';
    expect(pickCountry(tapAt([10, 65], 4, -(SLIP - 2)), 4, neighbors, onlySweden)).toBe('SE');
    expect(pickCountry(tapAt([10, 65], 4, -(SLIP + 2)), 4, neighbors, onlySweden)).toBe('NO');
    const onlyTheSmall = (code: string) => code === 'SM' || code === 'VA';
    expect(pickCountry(tapAt([12, 43.75], 5, -(SLIP + 2)), 5, PLACES, onlyTheSmall)).toBe('SM');
    expect(pickCountry(tapAt(VATICAN, 5, 0, 24), 5, PLACES, onlyTheSmall)).toBe('VA');
  });

  it('is none at sea and on land nobody asks about', () => {
    expect(pickCountry(tapAt([-30, 45], 4), 4, PLACES, everyone)).toBeNull();
    expect(pickCountry(tapAt([4, 32], 4), 4, PLACES, everyone)).toBeNull();
  });

  it('reaches across the date line, and on the world’s next copy', () => {
    expect(pickCountry(tapAt([180.1, -16.5], 5), 5, PLACES, everyone)).toBe('FJ');
    expect(pickCountry(tapAt([-182, -17], 5), 5, PLACES, everyone)).toBe('FJ');
    expect(pickCountry(tapAt([371, 45], 5), 5, PLACES, everyone)).toBe('IT');
  });
});

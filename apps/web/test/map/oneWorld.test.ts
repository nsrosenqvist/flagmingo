// @vitest-environment node
import type { ShapeCollection } from '@flags/countries';
import { expect, it } from 'vitest';
import { middleOf, turned, turnedShapes, turnedTo } from '../../src/presentation/map/oneWorld';

const OCEANIA = [112, -48, 210, 16] as const;

it('puts the region’s middle in the map’s, and 180° wherever that leaves it', () => {
  const middle = middleOf(OCEANIA);
  expect(middle).toBe(161);
  expect([turned(161, middle), turned(-175, middle), turned(112, middle), turned(-20, middle)]).toEqual([0, 24, -49, 179]);
});

it('puts a country in the middle of the whole world, and leaves a part of it alone', () => {
  const world = turnedTo([-170, -56, 190, 78], 15);
  expect([world, middleOf(world)]).toEqual([[-165, -56, 195, 78], 15]);
  expect(turnedTo(OCEANIA, 15)).toEqual(OCEANIA);
});

it('turns a polygon in one piece, its holes with it, also one drawn past 180°', () => {
  const square = (west: number): [number, number][] => [
    [west, 0],
    [west + 10, 0],
    [west + 10, 10],
    [west, 0],
  ];
  const shapes = {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { code: 'FJ' }, geometry: { type: 'MultiPolygon', coordinates: [[square(-180)], [square(175), square(176)]] } },
      { type: 'Feature', properties: { code: 'AU' }, geometry: { type: 'Polygon', coordinates: [square(120)] } },
    ],
  } as unknown as ShapeCollection;
  const west = turnedShapes(shapes, 161).features.map(({ geometry }) => {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    return polygons.map((rings) => rings.map((ring) => ring[0]![0]));
  });
  expect(west).toEqual([[[19], [14, 15]], [[-41]]]);
});

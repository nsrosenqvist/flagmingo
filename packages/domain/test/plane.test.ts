import { expect, it } from 'vitest';
import { frameOf, nearestTwo, smallestWorld, toPlane } from '../src/index';

it('puts the world on a plane one wide, the equator in its middle', () => {
  expect(toPlane(0, 0)).toEqual({ x: 0.5, y: 0.5 });
  expect(toPlane(-180, 90).x).toBe(0);
  // The poles are off a web map: it ends short of them.
  expect(toPlane(0, 90).y).toBeCloseTo(0);
  expect(toPlane(0, 60).y).toBeLessThan(toPlane(0, 30).y);
});

it('frames countries with room round each, the same round one alone', () => {
  const one = frameOf([{ x: 0.5, y: 0.5 }]);
  const room = 0.5 - one.minX;
  expect(room).toBeGreaterThan(0);
  const two = frameOf([
    { x: 0.5, y: 0.5 },
    { x: 0.6, y: 0.4 },
  ]);
  expect(two.minX).toBeCloseTo(0.5 - room);
  expect(two.maxX).toBeCloseTo(0.6 + room);
  expect(two.minY).toBeCloseTo(0.4 - room);
  expect(two.maxY).toBeCloseTo(0.5 + room);
});

it('says how large the world is on the smallest map that shows a frame, by its tighter side', () => {
  expect(smallestWorld({ minX: 0, minY: 0, maxX: 1, maxY: 0.1 })).toBe(296);
  expect(smallestWorld({ minX: 0, minY: 0, maxX: 0.1, maxY: 1 })).toBe(416);
});

it('tells how far apart the nearest two of some places are', () => {
  expect(
    nearestTwo([
      { x: 0, y: 0 },
      { x: 0.3, y: 0.4 },
      { x: 0.3, y: 0.5 },
    ]),
  ).toBeCloseTo(0.1);
  expect(nearestTwo([{ x: 0, y: 0 }])).toBe(Infinity);
});

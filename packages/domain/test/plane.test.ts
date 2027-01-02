import { describe, expect, it } from 'vitest';
import { fitOn, fitTrip, frameOf, nearestTwo, toPlane } from '../src/index';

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

describe('a map that shows a box', () => {
  const map = { width: 324, height: 424 };
  const at = (x: number, y: number) => ({ x, y });

  it('has all of it as close as its tighter side lets it, in its middle', () => {
    expect(fitOn(map, { minX: 0, minY: 0, maxX: 1, maxY: 0.1 }, [])).toEqual({ center: { x: 0.5, y: expect.closeTo(0.05) }, world: 300 });
    expect(fitOn(map, { minX: 0, minY: 0, maxX: 0.1, maxY: 1 }, [])).toEqual({ center: { x: expect.closeTo(0.05), y: 0.5 }, world: 400 });
  });

  it('has room for the ring round a country near its edge, and takes it from that edge alone', () => {
    const box = { minX: 0, minY: 0, maxX: 1, maxY: 0.1 };
    expect(fitOn(map, box, [at(0.5, 0.05)]).world).toBe(300);
    const { center, world } = fitOn(map, box, [at(0.5, 0.05), at(1, 0.05)]);
    expect(world).toBe(324 - 12 - 36);
    // The far edge is where it was.
    expect((0 - center.x) * world + 324 / 2).toBeCloseTo(12);
    expect((1 - center.x) * world + 324 / 2).toBeCloseTo(324 - 36);
  });

  it('comes no closer on a trip than shows where the countries are, however large it is', () => {
    const shown = [at(0.5, 0.5), at(0.505, 0.5)];
    expect(Math.log2(fitTrip({ width: 760, height: 800 }, shown, shown).world / 512)).toBeCloseTo(4.25);
    expect(fitTrip(map, shown, shown).world).toBeLessThan(7000);
  });

  it('shows what it can where there is no room for the rings', () => {
    expect(fitOn({ width: 60, height: 60 }, { minX: 0, minY: 0, maxX: 1, maxY: 1 }, [at(0, 0), at(1, 1)]).world).toBe(15);
  });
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

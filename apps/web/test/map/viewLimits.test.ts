// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { toPlane } from '../../src/presentation/map/shapes';
import { keepInFrame, limitsOf, withOpening } from '../../src/presentation/map/viewLimits';

describe('where the player may look', () => {
  const WORLD = [-180, -85, 180, 85] as const;
  const NORDICS = [4, 54, 32, 71.5] as const;

  it('is the region and a little round it, on the turned map', () => {
    const limits = limitsOf(NORDICS);
    const region = { west: toPlane(-14, 71.5), east: toPlane(14, 54) };
    const margin = 0.1 * (region.east.y - region.west.y);
    expect(limits.minX).toBeCloseTo(region.west.x - margin);
    expect(limits.maxX).toBeCloseTo(region.east.x + margin);
    expect(limits.minY).toBeCloseTo(region.west.y - margin);
    expect(limits.maxY).toBeCloseTo(region.east.y + margin);
  });

  it('stays in the world', () => {
    expect(limitsOf(WORLD)).toEqual({ minX: 0, minY: expect.closeTo(0, 2), maxX: 1, maxY: expect.closeTo(1, 2) });
    const oceania = limitsOf([112, -48, 210, 16]);
    expect((oceania.minX + oceania.maxX) / 2).toBeCloseTo(0.5);
  });
});

describe('the frame', () => {
  const wide = { width: 2000, height: 400 };
  const world = limitsOf([-180, -85, 180, 85]);
  const nordics = limitsOf([4, 54, 32, 71.5]);

  it('stays inside the world, and where the player put it when it can', () => {
    const [longitude, latitude] = keepInFrame([100, 40], 4, wide, world);
    expect([longitude, latitude]).toEqual([expect.closeTo(100), expect.closeTo(40)]);
    expect(keepInFrame([179, 85], 4, wide, world)[0]).toBeLessThan(140);
    expect(keepInFrame([179, 85], 4, wide, world)[1]).toBeLessThan(84.9);
    expect(keepInFrame([-179, -85], 4, wide, world)[0]).toBeGreaterThan(-140);
  });

  it('keeps its edges near the region', () => {
    const phone = { width: 400, height: 700 };
    const [longitude, latitude] = keepInFrame([0, 63], 6, phone, nordics);
    expect([longitude, latitude]).toEqual([expect.closeTo(0), expect.closeTo(63)]);
    const east = keepInFrame([60, 63], 6, phone, nordics)[0];
    expect(toPlane(east, 0).x + phone.width / 2 / (512 * 2 ** 6)).toBeCloseTo(nordics.maxX);
    const south = keepInFrame([0, 20], 6, phone, nordics)[1];
    expect(toPlane(0, south).y + phone.height / 2 / (512 * 2 ** 6)).toBeCloseTo(nordics.maxY);
  });

  it('may go wherever the map opened on, so a pinch at the region’s edge stays under the fingers', () => {
    const phone = { width: 380, height: 700 };
    const region = limitsOf([-24.5, 54.6, 31.6, 71.2]);
    const opening = { center: [0, 64] as const, zoom: 2.24 };
    const reach = withOpening(region, opening.center, opening.zoom, phone);
    const half = phone.height / 2 / (512 * 2 ** opening.zoom);
    expect(reach).toMatchObject({
      minX: region.minX,
      maxX: region.maxX,
      minY: expect.closeTo(toPlane(0, 64).y - half),
      maxY: expect.closeTo(toPlane(0, 64).y + half),
    });
    expect(keepInFrame(opening.center, opening.zoom, phone, reach)).toEqual([expect.closeTo(0), expect.closeTo(64)]);
    const denmark = [-14, 56] as const;
    expect(keepInFrame(denmark, opening.zoom + 1, phone, reach)).toEqual([expect.closeTo(-14), expect.closeTo(56)]);
    expect(keepInFrame(denmark, opening.zoom + 1, phone, region)[1]).toBeGreaterThan(60);
  });

  it('has a region smaller than it in its middle', () => {
    expect(keepInFrame([100, 40], 0, wide, world)[0]).toBeCloseTo(0);
    const [, latitude] = keepInFrame([0, 70], 0, { width: 300, height: 2000 }, world);
    expect(latitude).toBeCloseTo(0);
    expect(keepInFrame([10, 80], 1, wide, nordics)).toEqual([expect.closeTo(0), expect.closeTo(keepInFrame([0, 0], 1, wide, nordics)[1])]);
  });
});

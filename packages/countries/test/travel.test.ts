import { atHome, FINGER_TARGET_PX, frameOf, smallestWorld, startTrip, toPlane, type MapPoint } from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { COUNTRIES, countryOf, REGIONS, regionOf } from '../src/index';

/** A fixed order for each trip (mulberry32). */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
const SEEDS = Array.from({ length: 40 }, (_, seed) => seed);
const inRegion = (id: string) => COUNTRIES.filter(({ code }) => regionOf(id).countries.includes(code));
/** A country's middle on a map turned until `middle` is in its own. */
function pointOn(middle: number, code: string): MapPoint {
  const [longitude, latitude] = countryOf(code).center;
  const { x, y } = toPlane(longitude - middle, latitude);
  return { x: x - Math.floor(x), y };
}
/** The nearest two of some countries, in pixels, where the world is `world` wide. */
const nearest = (middle: number, codes: readonly string[], world: number): number =>
  Math.min(
    ...codes.flatMap((one, index) =>
      codes.slice(index + 1).map((other) => {
        const [a, b] = [pointOn(middle, one), pointOn(middle, other)];
        return Math.hypot(a.x - b.x, a.y - b.y) * world;
      }),
    ),
  );

/** What a finger needs between two countries to choose from; where a small or a crowded part of the world has less room, what it has. */
const ROOM: Readonly<Record<string, number>> = { balkans: 48, 'central-america': 36, 'caribbean-big': 48, 'north-america': 32, 'south-america': 48 };
const roomIn = (region: string): number => ROOM[region] ?? FINGER_TARGET_PX - 4;

describe('the countries to choose from on the smallest phone', () => {
  it.each(REGIONS.filter(({ kind }) => kind === 'small').map(({ id }) => id))('on an easy trip from %s lie a finger apart', (id) => {
    for (const trips of [0, 1, 4, 20]) {
      for (const seed of SEEDS) {
        const { start, leg, ahead } = startTrip({
          level: 'easy',
          countries: atHome(COUNTRIES, regionOf(id).countries),
          bounds: regionOf('world').bounds,
          home: inRegion(id),
          own: null,
          trips,
          random: seeded(seed),
        });
        const middle = countryOf(start).center[0];
        const legs = [leg!, ...ahead];
        expect(legs).toHaveLength(8);
        legs.forEach(({ choices, recall }, index) => {
          if (!recall) return;
          const shown = [legs[index - 1]!.code, ...choices].map((code) => pointOn(middle, code));
          expect(nearest(middle, choices, smallestWorld(frameOf(shown))), `${trips} ${seed} ${choices}`).toBeGreaterThanOrEqual(roomIn(id));
        });
      }
    }
  });

  it.each(REGIONS.filter(({ kind }) => kind === 'continent').map(({ id }) => id))('on a medium trip in %s are four at least, a finger apart', (id) => {
    const { bounds } = regionOf(id);
    const [west, south, east, north] = bounds;
    const middle = (west + east) / 2;
    const [topLeft, bottomRight] = [toPlane(west - middle, north), toPlane(east - middle, south)];
    const world = smallestWorld({ minX: topLeft.x, minY: topLeft.y, maxX: bottomRight.x, maxY: bottomRight.y });
    for (const seed of SEEDS) {
      const { leg, ahead } = startTrip({ level: 'medium', countries: inRegion(id), bounds, home: inRegion('nordics'), own: 'SE', random: seeded(seed) });
      expect([leg!, ...ahead]).toHaveLength(10);
      for (const { choices } of [leg!, ...ahead]) {
        expect(choices.length).toBeGreaterThanOrEqual(4);
        expect(nearest(middle, choices, world), `${seed} ${choices}`).toBeGreaterThanOrEqual(roomIn(id));
      }
    }
  });
});

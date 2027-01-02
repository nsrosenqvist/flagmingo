import {
  atHome,
  FINGER_TARGET_PX,
  fitOn,
  flyTo,
  frameOf,
  goOnFrom,
  land,
  startTrip,
  toPlane,
  turnTicket,
  viewOfTrip,
  type MapPoint,
  type Trip,
} from '@flags/domain';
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

/** Every ask of a trip as it is asked, each flown right. */
function asksOf(trip: Trip, seed: number): Trip[] {
  const asks: Trip[] = [];
  const random = seeded(seed);
  let now = trip;
  while (now.ask !== null) {
    asks.push(now);
    now = goOnFrom(land(flyTo(now.stage === 'ticket' ? turnTicket(now) : now, now.ask.code).trip).trip, random);
  }
  return asks;
}
const choicesIn = (trip: Trip): string[] =>
  viewOfTrip(trip)
    .places.filter(({ state }) => state === 'open')
    .map(({ code }) => code);

/**
 * A finger's target, but in North America, where only Canada and Mexico lie that far from Cuba, Jamaica and Haiti: four there are
 * as far apart as they come. So are two near a small region as a first trip starts, on the low map of a phone held sideways.
 */
/** How wide the world is at the closest an easy trip's map comes, MapLibre's zoom 4.25, however large the map. */
const CLOSEST = 512 * 2 ** 4.25;
const MAPS = [
  { on: 'the smallest phone', map: { width: 320, height: 440 }, nearer: { 'north-america': 36 } },
  { on: 'a tablet', map: { width: 760, height: 800 }, nearer: {} },
  { on: 'a desk', map: { width: 1400, height: 800 }, nearer: {} },
  { on: 'a phone held sideways', map: { width: 692, height: 190 }, nearer: { balkans: 32, 'central-america': 46 } },
] as const;

describe.each(MAPS)('the countries to choose from on $on', ({ map, nearer }) => {
  const roomIn = (region: string): number => (nearer as Readonly<Record<string, number>>)[region] ?? FINGER_TARGET_PX;

  // A test for each count: where no trip has the room (the Balkans, sideways), the game draws each again and again, and all of them in one
  // test are seconds of work.
  const easyTrips = REGIONS.filter(({ kind }) => kind === 'small').flatMap(({ id }) =>
    [0, 1, 4, 20].flatMap((trips) => [2, 4].map((options) => ({ id, trips, options }))),
  );
  it.each(easyTrips)('on an easy trip from $id after $trips others, among $options, lie a finger apart', ({ id, trips, options }) => {
    for (const seed of SEEDS) {
      const trip = startTrip({
        level: 'easy',
        countries: atHome(COUNTRIES, regionOf(id).countries),
        bounds: regionOf('world').bounds,
        home: inRegion(id),
        own: null,
        map,
        trips,
        options,
        random: seeded(seed),
      });
      const middle = countryOf(trip.start).center[0];
      const asks = asksOf(trip, seed);
      expect(asks).toHaveLength(8);
      for (const ask of asks.slice(1)) {
        const choices = choicesIn(ask);
        const shown = [ask.at, ...choices].map((code) => pointOn(middle, code));
        expect(choices.length).toBeGreaterThanOrEqual(2);
        expect(
          nearest(middle, choices, Math.min(CLOSEST, fitOn(map, frameOf(shown), shown.slice(1)).world)),
          `${trips} ${seed} ${choices}`,
        ).toBeGreaterThanOrEqual(roomIn(id));
      }
    }
  });

  it.each(REGIONS.filter(({ kind }) => kind === 'continent').map(({ id }) => id))('on a medium trip in %s are four at least, a finger apart', (id) => {
    const { bounds } = regionOf(id);
    const [west, south, east, north] = bounds;
    const middle = (west + east) / 2;
    const [topLeft, bottomRight] = [toPlane(west - middle, north), toPlane(east - middle, south)];
    const box = { minX: topLeft.x, minY: topLeft.y, maxX: bottomRight.x, maxY: bottomRight.y };
    const { world } = fitOn(
      map,
      box,
      inRegion(id).map(({ code }) => pointOn(middle, code)),
    );
    for (const seed of SEEDS) {
      const trip = startTrip({ level: 'medium', countries: inRegion(id), bounds, home: inRegion('nordics'), own: 'SE', map, random: seeded(seed) });
      const asks = asksOf(trip, seed);
      expect(asks).toHaveLength(10);
      for (const ask of asks) {
        const choices = choicesIn(ask);
        expect(choices.length).toBeGreaterThanOrEqual(4);
        // Sideways four may be nearer than that, and the player zooms in; no more than four are.
        if (map.width < map.height || choices.length > 4) expect(nearest(middle, choices, world), `${seed} ${choices}`).toBeGreaterThanOrEqual(roomIn(id));
      }
    }
  });
});

describe('a hard trip', () => {
  it.each(REGIONS.filter(({ kind }) => kind !== 'small').map(({ id }) => id))('in %s has three tickets, no two flags of one the same to the eye', (id) => {
    for (const seed of SEEDS) {
      const { bounds } = regionOf(id);
      const asks = asksOf(
        startTrip({ level: 'hard', countries: inRegion(id), bounds, home: inRegion('nordics'), own: 'SE', map: MAPS[0].map, random: seeded(seed) }),
        seed,
      );
      const tickets = asks.filter(({ stage }) => stage === 'ticket').map(({ ticket }) => ticket!.stops);
      expect(tickets.map((stops) => stops.length)).toEqual([3, 3, 3]);
      for (const stops of tickets) for (const code of stops) expect(stops).not.toContain(COUNTRIES.find((country) => country.code === code)!.twin);
    }
  });
});

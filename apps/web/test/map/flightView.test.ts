// @vitest-environment node
import { FRAME_PADDING_PX, toPlane, type MapPoint } from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { packagedCatalog } from '../../src/infrastructure/countries/packagedCatalog';
import { arcBetween, eased, flown } from '../../src/presentation/map/flight';
import { nearestOf, viewBetween, viewWith, wayBetween, type Seen, type View } from '../../src/presentation/map/flightView';
import { middleOf, turned, turnedTo } from '../../src/presentation/map/oneWorld';
import { plantedReach } from '../../src/presentation/map/planted';
import { placesOf } from '../../src/presentation/map/shapes';
import { worldSize, ZOOM } from '../../src/presentation/map/sizes';
import { keepInFrame, limitsOf, toLatitude, withOpening } from '../../src/presentation/map/viewLimits';

const { countryOf, loadShapes, regions } = packagedCatalog;
const places = placesOf(await loadShapes(), (code) => countryOf(code).center);

const placeOf = new Map(places.map((place) => [place.code, place]));

const PHONE = { width: 372, height: 713 };
const SMALL = { width: 320, height: 440 };
const SIDEWAYS = { width: 700, height: 250 };
type Frame = typeof PHONE;
type Bounds = readonly [number, number, number, number];
/** The dot at its largest. */
const DOT = 14.2;

/** A region's map as the board has it: what it opens on, and what is seen of a flight on it. */
function mapOf(id: string, frame: Frame, start = 'SE') {
  const bounds: Bounds = turnedTo(regions.find((region) => region.id === id)!.bounds, countryOf(start).center[0]);
  const middle = middleOf(bounds);
  const [west, south, east, north] = bounds;
  const [topLeft, bottomRight] = [toPlane(west - middle, north), toPlane(east - middle, south)];
  const size = Math.min(
    (frame.width - 2 * FRAME_PADDING_PX) / (bottomRight.x - topLeft.x),
    (frame.height - 2 * FRAME_PADDING_PX) / (bottomRight.y - topLeft.y),
  );
  const opening: View = { center: { x: (topLeft.x + bottomRight.x) / 2, y: (topLeft.y + bottomRight.y) / 2 }, zoom: Math.log2(size / 512) };
  const lngLat = ({ x, y }: MapPoint): [number, number] => [x * 360 - 180, toLatitude(y)];
  const reach = withOpening(limitsOf(bounds), lngLat(opening.center), opening.zoom, frame);
  const allowed = ({ center, zoom }: View): View => ({ center: toPlane(...keepInFrame(lngLat(center), zoom, frame, reach)), zoom });
  const spotOf = (code: string): MapPoint => {
    const [longitude, latitude] = countryOf(code).middle;
    return toPlane(turned(longitude, middle), latitude);
  };
  const flagAt = (code: string): Seen => ({
    at: spotOf(code),
    reach: (zoom) => {
      const { side, far } = plantedReach(countryOf(code).flagRatio, placeOf.get(code)!, zoom, places);
      return { left: side, right: side, up: far, down: 0 };
    },
  });
  const flightOf = (from: string, to: string): Seen[] => [wayBetween(spotOf(from), spotOf(to), DOT), flagAt(from), flagAt(to)];
  return {
    opening,
    spotOf,
    /** What the map shows as the dot has flown from one to the other. */
    after: (from: string, to: string, view: View) => viewWith(flightOf(from, to), view, frame, opening.zoom, allowed),
    /** The player's view, zoomed in round a country and no further out than the map goes. */
    near: (code: string, closer: number): View => allowed({ center: spotOf(code), zoom: opening.zoom + closer }),
  };
}

/** Where a place is in the frame, in pixels. */
const inFrame = ({ center, zoom }: View, { width, height }: Frame, { x, y }: MapPoint) => ({
  x: width / 2 + (x - center.x) * worldSize(zoom),
  y: height / 2 + (y - center.y) * worldSize(zoom),
});

/** The least room to the frame's edge that the whole flight has: its ends, its arc and both flags. */
function roomIn(map: ReturnType<typeof mapOf>, frame: Frame, view: View, from: string, to: string): number {
  const [start, end] = [inFrame(view, frame, map.spotOf(from)), inFrame(view, frame, map.spotOf(to))];
  const roomAt = (x: number, y: number) => Math.min(x, y, frame.width - x, frame.height - y);
  const arc = arcBetween(start, end);
  const way = Array.from({ length: 41 }, (_, step) => flown(arc, step / 40).to).map(({ x, y }) => roomAt(x, y) - DOT);
  const flags = [from, to].flatMap((code) => {
    const { x, y } = inFrame(view, frame, map.spotOf(code));
    const { side, far } = plantedReach(countryOf(code).flagRatio, placeOf.get(code)!, view.zoom, places);
    return [roomAt(x - side, y - far), roomAt(x + side, y)];
  });
  return Math.min(...way, ...flags);
}

describe('a flight’s view', () => {
  it('stays where all of the flight is in it', () => {
    const map = mapOf('europe', PHONE);
    expect(map.after('DE', 'NO', map.opening)).toBe(map.opening);
    const closer = map.near('CH', 1);
    expect(map.after('CH', 'IT', closer)).toBe(closer);
  });

  it.each([
    ['from central Europe to Norway, north of the map', 'europe', PHONE, 'DE', 'NO', 1.3],
    ['from central Europe to Norway, far closer in', 'europe', PHONE, 'CH', 'NO', 4],
    ['from central Europe to Norway, on a phone held sideways', 'europe', SIDEWAYS, 'AT', 'NO', 2],
    ['the length of a continent', 'south-america', PHONE, 'CO', 'CL', 2],
    ['the length of a continent, sideways', 'africa', SIDEWAYS, 'TN', 'ZA', 1.5],
    ['from north to south of the world', 'world', PHONE, 'IS', 'ZA', 2],
    ['across the widest part of the world', 'world', PHONE, 'US', 'JP', 2],
    ['across the widest part of the world, sideways', 'world', SIDEWAYS, 'CA', 'NZ', 1],
    ['across the widest part of the world, on the smallest phone', 'world', SMALL, 'MX', 'RU', 3],
  ] as const)('zooms out to hold it %s, no more than it takes', (_way, region, frame, from, to, closer) => {
    const map = mapOf(region, frame);
    const before = map.near(from, closer);
    expect(roomIn(map, frame, before, from, to)).toBeLessThan(0);
    const after = map.after(from, to, before);
    expect(after.zoom).toBeLessThan(before.zoom);
    const room = roomIn(map, frame, after, from, to);
    expect(room).toBeGreaterThanOrEqual(15);
    // A touch closer and it wouldn't have that room.
    if (after.zoom > map.opening.zoom + 0.01) expect(room).toBeLessThan(20);
    else expect(after.zoom).toBeGreaterThan(map.opening.zoom - 0.5);
  });

  it('moves for a flag that would be cut off over the dot, though the dot is in view', () => {
    const map = mapOf('europe', PHONE);
    const size = worldSize(4);
    // Norway's dot 30 pixels under the frame's top.
    const before: View = { center: { x: map.spotOf('NO').x, y: map.spotOf('NO').y + (PHONE.height / 2 - 30) / size }, zoom: 4 };
    const after = map.after('SE', 'NO', before);
    expect(after.zoom).toBeLessThan(4);
    expect(after.zoom).toBeGreaterThan(3.5);
    expect(roomIn(map, PHONE, after, 'SE', 'NO')).toBeGreaterThanOrEqual(15);
  });

  it('moves for an arc that rises out of it', () => {
    const view: View = { center: { x: 0.5, y: 0.5 }, zoom: 2 };
    const size = worldSize(2);
    const at = (x: number, y: number): MapPoint => ({ x: 0.5 + x / size, y: 0.5 + y / size });
    const seen = [wayBetween(at(-140, -60), at(140, -60), DOT)];
    const low = { width: 400, height: 200 };
    expect(viewWith(seen, view, { width: 400, height: 400 }, ZOOM.min, (found) => found)).toBe(view);
    expect(viewWith(seen, view, low, ZOOM.min, (found) => found).zoom).toBeLessThan(2);
  });

  it('never comes closer, and goes hardly further out than the whole map', () => {
    const map = mapOf('world', PHONE);
    expect(map.after('SE', 'NO', map.opening)).toBe(map.opening);
    const edge: Seen = { at: { x: 0, y: 0 }, reach: () => ({ left: 99, right: 0, up: 99, down: 0 }) };
    expect(viewWith([edge], { ...map.opening, zoom: 3 }, PHONE, 1, (found) => found).zoom).toBeGreaterThanOrEqual(0);
  });

  it.each([
    ['a phone', PHONE],
    ['the smallest phone', SMALL],
    ['a phone held sideways', SIDEWAYS],
  ])('can hold any flight in the world and on a continent, on %s', (_name, frame) => {
    const lost: string[] = [];
    for (const { id, countries } of regions.filter(({ kind }) => kind !== 'small')) {
      const map = mapOf(id, frame);
      for (const from of countries)
        for (const to of countries) {
          // There and back are the same way; and nearly all of it is in view as the map opens.
          if (from >= to || roomIn(map, frame, map.opening, from, to) >= 16) continue;
          const after = map.after(from, to, map.opening);
          const room = roomIn(map, frame, after, from, to);
          if (room < 15 || after.zoom < map.opening.zoom - 0.5) lost.push(`${from} ${to} in ${id}`);
        }
    }
    expect(lost).toEqual([]);
  });
});

describe('the map on its way there', () => {
  it('keeps the dot in view all the flight, and has where it lands in view before it is there', () => {
    for (const [region, frame, from, to] of [
      ['europe', PHONE, 'CH', 'NO'],
      ['europe', SIDEWAYS, 'AT', 'NO'],
      ['world', PHONE, 'IS', 'ZA'],
      ['world', SIDEWAYS, 'CA', 'NZ'],
    ] as const) {
      const map = mapOf(region, frame);
      const before = map.near(from, 3);
      const after = map.after(from, to, before);
      for (let time = 0; time <= 1.0001; time += 0.02) {
        // The board's pace: the map takes 600 of the flight's 1000 ms.
        const view = viewBetween(before, after, eased(time / 0.6));
        const [start, end] = [inFrame(view, frame, map.spotOf(from)), inFrame(view, frame, map.spotOf(to))];
        const { x, y } = flown(arcBetween(start, end), eased(time)).to;
        expect(Math.min(x, y, frame.width - x, frame.height - y), `${from} ${to} at ${time}`).toBeGreaterThanOrEqual(0);
        if (time >= 0.6) expect(view).toBe(after);
      }
    }
  });

  it('goes straight where it zooms no further, and by what is shown where it does', () => {
    const at = (x: number, zoom: number): View => ({ center: { x, y: 0.5 }, zoom });
    expect(viewBetween(at(0.2, 3), at(0.4, 3), 0.5)).toEqual({ center: { x: expect.closeTo(0.3), y: 0.5 }, zoom: 3 });
    // Half way in zooms from 3 to 1 is a third of the way in what is shown.
    expect(viewBetween(at(0.2, 3), at(0.5, 1), 0.5).center.x).toBeCloseTo(0.3);
  });
});

it('tells how near the nearest two of some places are', () => {
  expect(
    nearestOf([
      { x: 0, y: 0 },
      { x: 0.3, y: 0.4 },
      { x: 0.3, y: 0.5 },
    ]),
  ).toBeCloseTo(0.1);
  expect(nearestOf([{ x: 0, y: 0 }])).toBe(Infinity);
});

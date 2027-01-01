/** Plane geometry in degrees, for the build and its tests: rings, areas, what is inside what, a visual center and a middle. */

export type Point = readonly [number, number];
export type Ring = readonly Point[];
/** The outer ring, then the holes. */
export type Polygon = readonly Ring[];
/** `[west, south, east, north]`. */
export type Box = readonly [number, number, number, number];

/** A ring whose longitudes run on past 180 instead of jumping to -180, moved to start in the usual range. */
export function unwrapRing(ring: Ring): Point[] {
  const out: Point[] = [];
  let shift = 0;
  let previous: number | undefined;
  for (const [x, y] of ring) {
    if (previous !== undefined && x - previous > 180) shift -= 360;
    else if (previous !== undefined && x - previous < -180) shift += 360;
    previous = x;
    out.push([x + shift, y]);
  }
  return out;
}

/** The ring's area in square degrees at the equator's scale, so that a far north country isn't inflated. */
export function ringArea(ring: Ring): number {
  let sum = 0;
  for (let i = 1; i < ring.length; i++) {
    const [x1, y1] = ring[i - 1]!;
    const [x2, y2] = ring[i]!;
    sum += (x2 - x1) * (Math.sin((y1 * Math.PI) / 180) + Math.sin((y2 * Math.PI) / 180));
  }
  return Math.abs(((sum / 2) * 180) / Math.PI);
}

export function polygonArea(polygon: Polygon): number {
  return polygon.reduce((sum, ring, i) => (i === 0 ? ringArea(ring) : sum - ringArea(ring)), 0);
}

export function largest(polygons: readonly Polygon[]): Polygon {
  return polygons.reduce((best, polygon) => (polygonArea(polygon) > polygonArea(best) ? polygon : best));
}

export function inPolygon([x, y]: Point, polygon: Polygon): boolean {
  let inside = false;
  for (const ring of polygon) {
    for (let i = 1; i < ring.length; i++) {
      const [x1, y1] = ring[i - 1]!;
      const [x2, y2] = ring[i]!;
      if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
    }
  }
  return inside;
}

/** A point of this world copy or the next one: shapes run on past 180 east. */
export function inShape([x, y]: Point, polygons: readonly Polygon[]): boolean {
  return polygons.some((polygon) => inPolygon([x, y], polygon) || inPolygon([x + 360, y], polygon));
}

export function boxOf(points: Iterable<Point>): Box {
  let box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
  return box;
}

/**
 * The point farthest from the polygon's edges (its pole of inaccessibility), found on a grid that closes in on the best
 * cells. East-west distances are shortened by the latitude, as on the ground.
 */
export function visualCenter(polygon: Polygon): Point {
  const [west, south, east, north] = boxOf(polygon[0]!);
  const squeeze = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const clearance = (point: Point): number => clearanceIn(polygon, point, squeeze);
  const grid = 24;
  let width = east - west;
  let height = north - south;
  let best: Point = [(west + east) / 2, (south + north) / 2];
  let bestClearance = clearance(best);
  for (let round = 0; round < 8; round++) {
    const [cx, cy] = best;
    for (let i = 0; i <= grid; i++) {
      for (let j = 0; j <= grid; j++) {
        const point: Point = [cx + (i / grid - 0.5) * width, cy + (j / grid - 0.5) * height];
        const found = clearance(point);
        if (found > bestClearance) [best, bestClearance] = [point, found];
      }
    }
    width /= 4;
    height /= 4;
  }
  return best;
}

/** How much of the roomiest place's distance to the edges a middle keeps: on the land to the eye, and not on its border. */
const MIDDLE_ROOM = 0.4;

/**
 * The point an eye takes for the polygon's middle on the map: its center of gravity as Mercator draws it, or the nearest place with room
 * around it where that is outside (Croatia's is in Bosnia) or on the edge. The visual center is the roomiest place instead, which in Chile
 * is the desert up north and in Italy the plain below the Alps.
 */
export function middleOf(polygon: Polygon): Point {
  const drawn = polygon.map((ring) => ring.map(([x, y]): Point => [x, mercator(y)]));
  const [x, y] = visualCenter(polygon);
  const room = clearanceIn(drawn, [x, mercator(y)], 1) * MIDDLE_ROOM;
  const gravity = centerOfGravity(drawn[0]!);
  const [west, south, east, north] = boxOf(drawn[0]!);
  const grid = 60;
  const steps = Array.from({ length: grid + 1 }, (_, i) => i / grid);
  const candidates = steps.flatMap((across) => steps.map((up): Point => [west + across * (east - west), south + up * (north - south)]));
  const away = ([px, py]: Point) => Math.hypot(px - gravity[0], py - gravity[1]);
  const found = [gravity, ...candidates.toSorted((a, b) => away(a) - away(b))].find((point) => clearanceIn(drawn, point, 1) >= room);
  return found === undefined ? [x, y] : [found[0], latitudeOf(found[1])];
}

/** A latitude's height on a Mercator map, in degrees at the equator's scale, and back. */
const mercator = (latitude: number): number => (Math.asinh(Math.tan((latitude * Math.PI) / 180)) * 180) / Math.PI;
const latitudeOf = (height: number): number => (Math.atan(Math.sinh((height * Math.PI) / 180)) * 180) / Math.PI;

function centerOfGravity(ring: Ring): Point {
  const [ox, oy] = ring[0]!;
  let [sum, sumX, sumY] = [0, 0, 0];
  for (let i = 1; i < ring.length; i++) {
    const [x1, y1, x2, y2] = [ring[i - 1]![0] - ox, ring[i - 1]![1] - oy, ring[i]![0] - ox, ring[i]![1] - oy];
    const part = x1 * y2 - x2 * y1;
    sum += part;
    sumX += (x1 + x2) * part;
    sumY += (y1 + y2) * part;
  }
  return [ox + sumX / (3 * sum), oy + sumY / (3 * sum)];
}

/** How far a point inside the polygon is from its edges; outside, the distance is negative. */
function clearanceIn(polygon: Polygon, point: Point, squeeze: number): number {
  let nearest = Infinity;
  for (const ring of polygon) {
    for (let i = 1; i < ring.length; i++) nearest = Math.min(nearest, segmentDistance(point, ring[i - 1]!, ring[i]!, squeeze));
  }
  return inPolygon(point, polygon) ? nearest : -nearest;
}

function segmentDistance([x, y]: Point, [x1, y1]: Point, [x2, y2]: Point, squeeze: number): number {
  const dx = (x2 - x1) * squeeze;
  const dy = y2 - y1;
  const px = (x - x1) * squeeze;
  const py = y - y1;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / length));
  return Math.hypot(px - t * dx, py - t * dy);
}

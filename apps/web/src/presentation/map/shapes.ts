import type { ShapeCollection } from '@flags/countries';
import { toPlane, type MapBox, type MapPoint } from '@flags/domain';

/**
 * A country as the map needs it: where its flag sits, how large its main land is, and its outline to tell what a tap hit. The main
 * land is the part its flag sits on, which the country data puts in its largest part: far islands don't make a small country large.
 */
export interface Place {
  readonly code: string;
  readonly center: MapPoint;
  /** The main land's width and height: how far it reaches (`drawnExtent`). */
  readonly width: number;
  readonly height: number;
  /** The side of a square with the main land's area: how much land a player sees, Norway's long tail and Svalbard left aside. */
  readonly landSide: number;
  readonly parts: readonly { readonly box: MapBox; readonly rings: readonly (readonly MapPoint[])[] }[];
}

function boxOf(ring: readonly MapPoint[]): MapBox {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of ring) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

/** Whether `p` is inside the ring. */
function isInside({ x, y }: MapPoint, ring: readonly MapPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** On the part's land, and not in one of its holes: inside an odd number of its rings. */
export const isOn = (p: MapPoint, rings: readonly (readonly MapPoint[])[]): boolean => rings.filter((ring) => isInside(p, ring)).length % 2 === 1;

/** The area inside a ring (the shoelace formula). */
function areaOf(ring: readonly MapPoint[]): number {
  let twice = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) twice += ring[j]!.x * ring[i]!.y - ring[i]!.x * ring[j]!.y;
  return Math.abs(twice) / 2;
}

/** The part of a ring inside a box: cut off at one edge after the other (Sutherland and Hodgman). */
function cutTo(ring: readonly MapPoint[], { minX, minY, maxX, maxY }: MapBox): readonly MapPoint[] {
  const edges = [
    ['x', minX, 1],
    ['x', maxX, -1],
    ['y', minY, 1],
    ['y', maxY, -1],
  ] as const;
  return edges.reduce<readonly MapPoint[]>((points, [axis, edge, inward]) => {
    const isIn = (point: MapPoint) => (point[axis] - edge) * inward >= 0;
    return points.flatMap((point, index) => {
      const before = points.at(index - 1)!;
      const kept = isIn(point) ? [point] : [];
      if (isIn(before) === isIn(point)) return kept;
      const share = (edge - before[axis]) / (point[axis] - before[axis]);
      return [{ x: before.x + (point.x - before.x) * share, y: before.y + (point.y - before.y) * share }, ...kept];
    });
  }, ring);
}

const meet = (a: MapBox, b: MapBox): boolean => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;

/** How much of a country's land lies in a box on the plane, 0 to 1, on whichever copy of the world. */
export function shareIn({ parts }: Pick<Place, 'parts'>, box: MapBox): number {
  const copies = [-1, 0, 1].map((turn) => ({ ...box, minX: box.minX + turn, maxX: box.maxX + turn }));
  let [land, inside] = [0, 0];
  for (const { box: reach, rings } of parts) {
    const [coast, ...holes] = rings;
    const landOf = (area: typeof areaOf): number => area(coast!) - holes.reduce((sum, hole) => sum + area(hole), 0);
    land += landOf(areaOf);
    for (const copy of copies) if (meet(reach, copy)) inside += landOf((ring) => areaOf(cutTo(ring, copy)));
  }
  return inside / land;
}

/** The countries of `shapes`, on the map's plane. `centerOf` is the country data's `[longitude, latitude]`, inside the country's largest part. */
export function placesOf(shapes: ShapeCollection, centerOf: (code: string) => readonly [number, number]): readonly Place[] {
  return shapes.features.flatMap(({ properties: { code }, geometry }) => {
    if (code === null) return [];
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    const parts = polygons.map((polygon) => {
      const rings = polygon.map((ring) => ring.map(([lng, lat]) => toPlane(lng, lat)));
      return { box: boxOf(rings[0]!), rings };
    });
    const center = toPlane(...centerOf(code));
    // Shapes run on past 180°: the center may be on the world's next copy. The data holds every center inside a part.
    const main = parts.find(({ rings }) => isOn(center, rings) || isOn({ x: center.x + 1, y: center.y }, rings)) ?? parts[0]!;
    const { box, rings } = main;
    return [{ code, center, width: box.maxX - box.minX, height: box.maxY - box.minY, landSide: Math.sqrt(areaOf(rings[0]!)), parts }];
  });
}

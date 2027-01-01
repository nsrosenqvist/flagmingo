/** A place on the map's own plane (web mercator): the world is 1 wide, x to the east and y to the south. */
export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

export interface MapBox {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

const MAX_LATITUDE = 85.051129;

export function toPlane(longitude: number, latitude: number): MapPoint {
  const lat = (Math.min(MAX_LATITUDE, Math.max(-MAX_LATITUDE, latitude)) * Math.PI) / 180;
  return { x: (longitude + 180) / 360, y: (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 };
}

/** How far apart two places are. */
export const apart = (one: MapPoint, other: MapPoint): number => Math.hypot(one.x - other.x, one.y - other.y);

/** How far apart the nearest two of some places are; `Infinity` where there are no two. */
export const nearestTwo = (places: readonly MapPoint[]): number =>
  Math.min(...places.flatMap((one, index) => places.slice(index + 1).map((other) => apart(one, other))));

/** The room a trip's frame leaves round each country's middle, as a share of the world's width: 8 degrees, most of a country and its coast. */
const FRAME_ROOM = 8 / 360;

/** What the map shows of countries whose middles are at `points`: all of them, with room round each. */
export function frameOf(points: readonly MapPoint[]): MapBox {
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  return { minX: Math.min(...xs) - FRAME_ROOM, minY: Math.min(...ys) - FRAME_ROOM, maxX: Math.max(...xs) + FRAME_ROOM, maxY: Math.max(...ys) + FRAME_ROOM };
}

/** A map on a screen, in pixels. */
export interface MapSize {
  readonly width: number;
  readonly height: number;
}

/** What a map keeps clear round all it is to show, in pixels: its rounded edge. */
export const FRAME_PADDING_PX = 12;
/** And round the middle of each country that may be pointed out: the ring there, 34 from its middle. */
export const RING_ROOM_PX = 36;

/** How a map shows what it is to: what is in its middle, and how wide the world is on it, in pixels. */
export interface Fit {
  readonly center: MapPoint;
  readonly world: number;
}

/** The ends of what is to be shown one way across a map, each with the room it needs to the map's edge. */
type Ends = readonly { readonly at: number; readonly room: number }[];

/** How large the world may be for all of it to fit `size` pixels, and what is then in the middle. */
function fitAcross(size: number, low: Ends, high: Ends) {
  // A map too small for the rings shows its countries all the same.
  const worlds = low.flatMap((from) => high.map((to) => (to.at > from.at ? Math.max(size - from.room - to.room, size / 4) / (to.at - from.at) : Infinity)));
  const middleAt = (world: number): number =>
    (Math.min(...low.map(({ at, room }) => at - room / world)) + Math.max(...high.map(({ at, room }) => at + room / world))) / 2;
  return { world: Math.min(...worlds), middleAt };
}

/** The closest a map can show all of a box, with room for a ring round each of the countries whose middles are at `ringed`. */
export function fitOn(map: MapSize, box: MapBox, ringed: readonly MapPoint[]): Fit {
  const ends = (edge: number, rings: number): Ends => [
    { at: edge, room: FRAME_PADDING_PX },
    ...(Number.isFinite(rings) ? [{ at: rings, room: RING_ROOM_PX }] : []),
  ];
  const [xs, ys] = [ringed.map(({ x }) => x), ringed.map(({ y }) => y)];
  const across = fitAcross(map.width, ends(box.minX, Math.min(...xs)), ends(box.maxX, Math.max(...xs)));
  const down = fitAcross(map.height, ends(box.minY, Math.min(...ys)), ends(box.maxY, Math.max(...ys)));
  const world = Math.min(across.world, down.world);
  return { center: { x: across.middleAt(world), y: down.middleAt(world) }, world };
}

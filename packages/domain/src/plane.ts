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

/** What the camera keeps clear round a frame, in pixels: the map's rounded edge. */
export const FRAME_PADDING_PX = 12;
/**
 * The smallest map a game on one is played on, in pixels: on a phone held upright, 360 by 640 (`PlayLayout.vue`, `QuizMap.vue`). Held
 * sideways it is lower, and a player pinches in there.
 */
const SMALLEST_MAP = { width: 320, height: 440 } as const;

/** The world's width in pixels where `box` fills the smallest map: what lies apart there is no nearer on any other upright one. */
export function smallestWorld({ minX, minY, maxX, maxY }: MapBox): number {
  return Math.min((SMALLEST_MAP.width - 2 * FRAME_PADDING_PX) / (maxX - minX), (SMALLEST_MAP.height - 2 * FRAME_PADDING_PX) / (maxY - minY));
}

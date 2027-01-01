import type { MapBox, MapPoint } from '@flags/domain';
import { arcBetween, flown, type Spot } from './flight';
import { worldSize } from './sizes';

/** What the map shows: the place in its frame's middle, on the turned map's plane, and its zoom. */
export interface View {
  readonly center: MapPoint;
  readonly zoom: number;
}

interface Frame {
  readonly width: number;
  readonly height: number;
}

/** How far something is drawn from the place it stands at, in pixels: a flag from the dot it is planted over. */
export interface Reach {
  readonly left: number;
  readonly right: number;
  readonly up: number;
  readonly down: number;
}

/** A place that must be seen with what is drawn round it there, which may hang on the zoom. */
export interface Seen {
  readonly at: MapPoint;
  readonly reach: (zoom: number) => Reach;
}

/** What is kept between anything that must be seen and the frame's edge, in pixels. */
const EDGE = 16;
/** How many steps of an arc are looked at, and how often the zoom is halved in on: to a hundredth of one. */
const STEPS = 16;
const HALVINGS = 10;
/** How much further out than the whole map a flight may take it: a flag's height on the lowest one. */
const FURTHER = 1;

/** What all of it takes up at a zoom, in pixels from the world's corner. */
function boxOf(seen: readonly Seen[], zoom: number): MapBox {
  const size = worldSize(zoom);
  const boxes = seen.map(({ at, reach }) => {
    const { left, right, up, down } = reach(zoom);
    return { minX: at.x * size - left, maxX: at.x * size + right, minY: at.y * size - up, maxY: at.y * size + down };
  });
  return {
    minX: Math.min(...boxes.map(({ minX }) => minX)),
    minY: Math.min(...boxes.map(({ minY }) => minY)),
    maxX: Math.max(...boxes.map(({ maxX }) => maxX)),
    maxY: Math.max(...boxes.map(({ maxY }) => maxY)),
  };
}

/** How near the nearest two of some places are, the world 1 wide. */
export const nearestOf = (places: readonly MapPoint[]): number =>
  Math.min(...places.flatMap((one, index) => places.slice(index + 1).map((other) => Math.hypot(one.x - other.x, one.y - other.y))));

/** The dot's way, as something that must be seen: its arc hangs on the zoom, for it is drawn in pixels. `radius` is the dot at its largest. */
export function wayBetween(from: MapPoint, to: MapPoint, radius: number): Seen {
  return {
    at: from,
    reach: (zoom) => {
      const size = worldSize(zoom);
      const end = { x: (to.x - from.x) * size, y: (to.y - from.y) * size };
      const arc = arcBetween({ x: 0, y: 0 }, end);
      const spots: Spot[] = Array.from({ length: STEPS + 1 }, (_, step) => flown(arc, step / STEPS).to);
      const [xs, ys] = [spots.map(({ x }) => x), spots.map(({ y }) => y)];
      return { left: radius - Math.min(...xs), right: radius + Math.max(...xs), up: radius - Math.min(...ys), down: radius + Math.max(...ys) };
    },
  };
}

/**
 * The view that shows all of `seen`, with room to the frame's edge: the one there is where it does already; else zoomed out from there, no
 * more than it takes, so that all that was in view still is. Never closer. `minZoom` shows the whole map: where that isn't enough, as for a
 * flag over a country at its very edge, it moves aside there, and then out a little further. `allowed` is where the camera may be at a zoom.
 */
export function viewWith(seen: readonly Seen[], view: View, frame: Frame, minZoom: number, allowed: (view: View) => View): View {
  const [halfWidth, halfHeight] = [frame.width / 2 - EDGE, frame.height / 2 - EDGE];
  const holds = ({ center, zoom }: View): boolean => {
    const size = worldSize(zoom);
    const { minX, minY, maxX, maxY } = boxOf(seen, zoom);
    // A thousandth of a pixel, for the sums' own error.
    return (
      Math.max(center.x * size - minX, maxX - center.x * size) <= halfWidth + 0.001 &&
      Math.max(center.y * size - minY, maxY - center.y * size) <= halfHeight + 0.001
    );
  };
  const out = (zoom: number): View => allowed({ center: view.center, zoom });
  const aside = (zoom: number): View => {
    const size = worldSize(zoom);
    const { minX, minY, maxX, maxY } = boxOf(seen, zoom);
    const near = (at: number, half: number, least: number, most: number): number =>
      (2 * half < most - least ? (least + most) / 2 : Math.min(least + half, Math.max(most - half, at * size))) / size;
    const { center } = out(zoom);
    return { center: { x: near(center.x, halfWidth, minX, maxX), y: near(center.y, halfHeight, minY, maxY) }, zoom };
  };
  /** The closest of the views from one zoom to another that holds it all, or the furthest out. */
  const closest = (viewAt: (zoom: number) => View, furthest: number, near: number): View => {
    let [held, close] = [furthest, near];
    for (let step = 0; step < HALVINGS; step++) {
      const middle = (held + close) / 2;
      if (holds(viewAt(middle))) held = middle;
      else close = middle;
    }
    return viewAt(held);
  };
  if (holds(view)) return view;
  const least = Math.min(minZoom, view.zoom);
  if (holds(out(least))) return closest(out, least, view.zoom);
  return holds(aside(least)) ? aside(least) : closest(aside, least - FURTHER, least);
}

/**
 * The view `share` of the way from one to another, zooming round a place that stays where it is: every edge of what is shown goes straight
 * from where it was to where it will be, so nothing comes into view and leaves it again.
 */
export function viewBetween(from: View, to: View, share: number): View {
  if (share >= 1) return to;
  const zoom = from.zoom + (to.zoom - from.zoom) * share;
  // How much of the world is shown goes by the scale, not by the zoom.
  const [shownFrom, shown, shownTo] = [1 / worldSize(from.zoom), 1 / worldSize(zoom), 1 / worldSize(to.zoom)];
  const moved = Math.abs(shownTo - shownFrom) * worldSize(to.zoom) < 1e-3 ? share : (shown - shownFrom) / (shownTo - shownFrom);
  return { center: { x: from.center.x + (to.center.x - from.center.x) * moved, y: from.center.y + (to.center.y - from.center.y) * moved }, zoom };
}

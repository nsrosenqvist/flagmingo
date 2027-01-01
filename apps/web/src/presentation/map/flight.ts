/** A place on the map's frame, in pixels. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** A flight's way over the map: a curve from one place to another, drawn towards `over` (a quadratic Bézier curve's middle point). */
export interface Arc {
  readonly from: Spot;
  readonly over: Spot;
  readonly to: Spot;
}

/** How high an arc rises over the straight line, as a share of its length, and the highest it does, in pixels. */
const RISE = 0.2;
const HIGHEST = 90;

const between = (one: Spot, other: Spot, share: number): Spot => ({ x: one.x + (other.x - one.x) * share, y: one.y + (other.y - one.y) * share });

/** The way from one place to another: it rises to the side that is up on the screen, and a flight straight up or down bends aside. */
export function arcBetween(from: Spot, to: Spot): Arc {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy);
  const middle = between(from, to, 0.5);
  if (length === 0) return { from, over: middle, to };
  // The curve comes half as far out as the point it is drawn towards.
  const out = (2 * Math.min(HIGHEST, RISE * length)) / length;
  const up = dx < 0 ? -1 : 1;
  return { from, over: { x: middle.x + up * dy * out, y: middle.y - up * dx * out }, to };
}

/** The arc as far as it has been flown, `share` of it from 0 to 1: its end is where the traveler is. */
export function flown({ from, over, to }: Arc, share: number): Arc {
  const first = between(from, over, share);
  return { from, over: first, to: between(first, between(over, to, share), share) };
}

/** How much of a flight's speed is at its start: 1 is an even pace. */
const QUICK = 2.2;
/** How far a flight has come after `share` of its time: off at once, and a soft landing. */
export const eased = (share: number): number => 1 - (1 - Math.min(1, Math.max(0, share))) ** QUICK;

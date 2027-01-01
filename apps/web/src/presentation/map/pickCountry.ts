import { FINGER_REACH_PX, FINGER_TARGET_PX, type MapPoint } from '@flags/domain';
import { isOn, type Place } from './shapes';
import { drawnExtent, worldSize } from './sizes';

/**
 * How far from a country, in pixels, a tap still means it is a finger's reach (`FINGER_REACH_PX`). For a large country, when the finger
 * is on another one, it is this: a slip over the border, and no more.
 */
export const SLIP = 8;
/**
 * With a land side this long, in pixels, a country has land to spare: a small one's target takes a fifth of it at most, so the small
 * one may take it. Vatican City takes Rome's taps on a map where Italy is large, and leaves them to Italy on one of Europe.
 */
export const ROOMY = 2 * FINGER_TARGET_PX;

function distanceToEdge(p: MapPoint, a: MapPoint, b: MapPoint): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = dx * dx + dy * dy;
  const along = length === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length));
  return Math.hypot(p.x - a.x - along * dx, p.y - a.y - along * dy);
}

/** From `p` to the country: 0 on it, `Infinity` past `reach`. All on the map's plane. */
function distanceTo(p: MapPoint, place: Place, reach: number): number {
  let nearest = Infinity;
  for (const { box, rings } of place.parts) {
    if (p.x < box.minX - reach || p.x > box.maxX + reach || p.y < box.minY - reach || p.y > box.maxY + reach) continue;
    if (isOn(p, rings)) return 0;
    for (const ring of rings) for (let i = 1; i < ring.length; i++) nearest = Math.min(nearest, distanceToEdge(p, ring[i - 1]!, ring[i]!));
  }
  nearest = Math.min(nearest, Math.hypot(p.x - place.center.x, p.y - place.center.y));
  return nearest <= reach ? nearest : Infinity;
}

/** How far from a country a tap on another one's land still means it: the smaller it is drawn, the more of a finger's reach it needs. */
const reachOverLand = (drawn: number): number => Math.max(SLIP, FINGER_REACH_PX - drawn / 2);

const nearestOf = (found: readonly { readonly code: string; readonly distance: number }[]): string | null =>
  found.reduce<{ code: string | null; distance: number }>((best, one) => (one.distance < best.distance ? one : best), { code: null, distance: Infinity }).code;

/**
 * The country a tap means, on a map at `zoom`, in this order:
 * 1. a tappable one smaller than a finger's target, tapped within a finger's reach of its middle, at sea, or on tappable land that has
 *    land to spare (`ROOMY`): Malta off Sicily, Vatican City inside Italy, Lesotho inside South Africa;
 * 2. the tappable one under the finger;
 * 3. the nearest tappable one within a finger's reach; from another country's land only a small one or a slip over the border, since
 *    a tap in the middle of Norway doesn't mean Sweden;
 * 4. one under the finger that doesn't respond (found already, a wrong one, or not a choice): its code, for the round to ignore;
 * 5. none: the sea, or scenery.
 */
export function pickCountry(tap: MapPoint, zoom: number, places: readonly Place[], isTappable: (code: string) => boolean): string | null {
  const size = worldSize(zoom);
  const near: { code: string; distance: number; drawn: number; land: number; fromCenter: number; tappable: boolean }[] = [];
  // A tap past 180° may be given by either of its two longitudes.
  for (const x of [tap.x, tap.x - 1, tap.x + 1]) {
    const point = { x, y: tap.y };
    for (const place of places) {
      const distance = distanceTo(point, place, FINGER_REACH_PX / size) * size;
      if (distance === Infinity) continue;
      const fromCenter = Math.hypot(x - place.center.x, tap.y - place.center.y) * size;
      const [drawn, land] = [drawnExtent(place, zoom), place.landSide * size];
      near.push({ code: place.code, distance, drawn, land, fromCenter, tappable: isTappable(place.code) });
    }
  }
  const tappable = near.filter((n) => n.tappable);
  const under = near.filter((n) => n.distance === 0);
  const meant = under.length === 0 ? tappable : tappable.filter((n) => n.distance <= reachOverLand(n.drawn));
  const small = tappable.filter((n) => n.drawn < FINGER_TARGET_PX && n.fromCenter <= FINGER_REACH_PX);
  const hosts = under.filter((n) => n.tappable && !small.includes(n));
  const winners = hosts.every((n) => n.land >= ROOMY) ? small : [];
  return nearestOf(winners) ?? nearestOf(meant) ?? nearestOf(under);
}

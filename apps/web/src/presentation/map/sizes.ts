import type { Place } from './shapes';

/**
 * How large things are drawn on the map. A country has two measures: how much land a player sees (`Place.landSide`), which sizes its
 * flag, and how far its main land reaches (`drawnExtent`), which says whether it can be seen and tapped by itself: Chile is thin, and
 * can be tapped all along.
 */

/** The zooms the map is drawn at: from a world on the smallest screen to the closest it goes. */
export const ZOOM = { min: -2, max: 8 } as const;

/** The world's width in pixels at a zoom, as MapLibre draws it. */
export const worldSize = (zoom: number): number => 512 * 2 ** zoom;
/** The zoom the world is that wide at. */
export const zoomOf = (width: number): number => Math.log2(width / 512);

/** How far a country's main land reaches at a zoom, in pixels: the longer side of the box round it. */
export const drawnExtent = ({ width, height }: Pick<Place, 'width' | 'height'>, zoom: number): number => Math.max(width, height) * worldSize(zoom);

/** Drawn smaller than this, in pixels, a country can't be seen or tapped by itself: Vatican City on a map of Europe. */
const TOO_SMALL = 8;
/** Whether a country is drawn large enough to be seen by itself at a zoom. */
export const canBeSeen = (place: Pick<Place, 'width' | 'height'>, zoom: number): boolean => drawnExtent(place, zoom) >= TOO_SMALL;
/** Drawn this large, in pixels, it is seen as itself. */
const SEEN = 16;

/** The box a found country's flag is drawn in, in CSS pixels; the largest it gets on the map. */
export const FLAG_BOX = { width: 60, height: 42 } as const;
/** The narrowest a flag gets: what can still be told apart. */
export const SMALLEST_FLAG = 18;
/** A flag's width as a share of its country's land side: the land round it still shows. */
const FLAG_SHARE = 0.6;

/** How far a flag keeps from another country's middle, in pixels: that country still shows, and can be found, round its middle. */
const CLEARANCE = 8;
/** The most a flag's height is of its width: its picture fits a box of `FLAG_BOX`'s shape. */
export const TALLEST = FLAG_BOX.height / FLAG_BOX.width;

/** How far apart two points of the plane are across, the shorter way round the world. */
const across = (a: number, b: number): number => Math.abs(a - b - Math.round(a - b));

/**
 * A found country's flag's width in pixels at a zoom: by the land a player sees as the country (`Place.landSide`), so neighbors of a
 * size get flags of a size, Norway's no larger than Sweden's for its long tail; narrower where it would cover the middle of another
 * country drawn large enough to see (Greece's by Albania, Ukraine's by Moldova), so that country stays in sight; between what can be told
 * apart and what would hide the map. A country too small to see doesn't narrow it: San Marino and Vatican City leave Italy's flag on a
 * map of Europe as large as its land says. At the smallest, on a continent's map, it may still cover a neighbor's middle: the player zooms
 * in. It is the same all round, and doesn't grow as its neighbors are found.
 */
export function flagWidth(
  place: Pick<Place, 'code' | 'center' | 'landSide'>,
  zoom: number,
  around: readonly Pick<Place, 'code' | 'center' | 'width' | 'height'>[],
): number {
  const size = worldSize(zoom);
  let width = Math.min(FLAG_BOX.width, FLAG_SHARE * place.landSide * size);
  for (const other of around) {
    if (other.code === place.code || !canBeSeen(other, zoom)) continue;
    const [dx, dy] = [across(other.center.x, place.center.x) * size, Math.abs(other.center.y - place.center.y) * size];
    // Clear of it to one side, or above or below it.
    width = Math.min(width, Math.max(2 * (dx - CLEARANCE), (2 * (dy - CLEARANCE)) / TALLEST));
  }
  return Math.max(SMALLEST_FLAG, width);
}

/** How much a ring round a lit country shows, 0 to 1: fully where it is too small to see, gone once it is seen as itself. */
export const ringOpacity = (place: Pick<Place, 'width' | 'height'>, zoom: number): number =>
  Math.min(1, Math.max(0, (SEEN - drawnExtent(place, zoom)) / (SEEN - TOO_SMALL)));

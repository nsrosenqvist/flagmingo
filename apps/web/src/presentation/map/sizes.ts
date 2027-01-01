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
const TALLEST = FLAG_BOX.height / FLAG_BOX.width;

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

/** The narrowest a flag is that stands over its country's middle, and doesn't have to fit on its land: a small country's is as easy to see. */
const SMALLEST_PLANTED = 30;
/** The width in pixels of a flag that stands over its country's middle, where a trip's traveler is. */
export const plantedWidth = (...place: Parameters<typeof flagWidth>): number => Math.max(SMALLEST_PLANTED, flagWidth(...place));
/** How far a planted flag's foot is from its country's middle, in pixels: clear of the traveler, who stands there. */
export const PLANTED_FOOT = 11.5;

/** How far a planted flag, `ratio` times as wide as high, is drawn from its country's middle, in pixels: to a side, and over or under it. */
export function plantedReach(ratio: number, ...place: Parameters<typeof flagWidth>): { readonly side: number; readonly far: number } {
  const width = plantedWidth(...place) * Math.min(1, TALLEST * ratio);
  return { side: width / 2, far: PLANTED_FOOT + width / ratio };
}

/**
 * Where a planted flag goes: over the traveler, or under it where it would else cover the middle of one of `others`, countries to press
 * (Denmark's, for a traveler in Germany). Over it where both would.
 */
export function plantedSide(
  place: Pick<Place, 'code' | 'center' | 'landSide'>,
  zoom: number,
  around: Parameters<typeof flagWidth>[2],
  others: readonly Pick<Place, 'center'>[],
): 'over' | 'under' {
  const size = worldSize(zoom);
  const width = plantedWidth(place, zoom, around);
  const covers = (side: 1 | -1): boolean =>
    others.some(({ center }) => {
      const up = side * (place.center.y - center.y) * size;
      return across(center.x, place.center.x) * size < width / 2 + CLEARANCE && up > 0 && up < PLANTED_FOOT + width * TALLEST + CLEARANCE;
    });
  return covers(1) && !covers(-1) ? 'under' : 'over';
}

/** How much a ring round a lit country shows, 0 to 1: fully where it is too small to see, gone once it is seen as itself. */
export const ringOpacity = (place: Pick<Place, 'width' | 'height'>, zoom: number): number =>
  Math.min(1, Math.max(0, (SEEN - drawnExtent(place, zoom)) / (SEEN - TOO_SMALL)));

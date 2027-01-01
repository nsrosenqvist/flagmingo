import type { MapSize } from '@flags/domain';

/** The white edge round a map (`QuizMap`'s `border-4`), in pixels. */
const EDGE = 4;
/** Where nothing is laid out yet: the map of the smallest phone held upright. */
const SMALLEST: MapSize = { width: 320, height: 440 };

/** The size of the map that fills a room. */
export const mapIn = ({ width, height }: { readonly width: number; readonly height: number }): MapSize =>
  width > 2 * EDGE && height > 2 * EDGE ? { width: width - 2 * EDGE, height: height - 2 * EDGE } : SMALLEST;

import type { MapBox, MapPoint } from '@flags/domain';
import { shareIn, type Place } from './shapes';
import { flagWidth, TALLEST, worldSize } from './sizes';

/** The side of its country's middle a flag stands on, clear of the dot there. */
export type Side = 'over' | 'under';
const SIDES = ['over', 'under'] as const;

/** The narrowest a flag is that stands over its country's middle, and doesn't have to fit on its land: a small country's is as easy to see. */
const SMALLEST_PLANTED = 30;
/** The width in pixels of a flag that stands over its country's middle, where a trip's traveler is. */
export const plantedWidth = (...place: Parameters<typeof flagWidth>): number => Math.max(SMALLEST_PLANTED, flagWidth(...place));
/** How far a planted flag's foot is from its country's middle, in pixels: clear of the traveler, who stands there. */
export const PLANTED_FOOT = 11.5;

/** How large a flag `ratio` times as wide as high is drawn in a box `width` wide. */
const drawnIn = (width: number, ratio: number): { readonly width: number; readonly height: number } => {
  const drawn = width * Math.min(1, TALLEST * ratio);
  return { width: drawn, height: drawn / ratio };
};

/** How far a planted flag, `ratio` times as wide as high, is drawn from its country's middle, in pixels: to a side, and over or under it. */
export function plantedReach(ratio: number, ...place: Parameters<typeof flagWidth>): { readonly side: number; readonly far: number } {
  const { width, height } = drawnIn(plantedWidth(...place), ratio);
  return { side: width / 2, far: PLANTED_FOOT + height };
}

/** A country with its flag's shape, `center` where the flag is put. */
export type Flagged = Pick<Place, 'code' | 'center' | 'landSide'> & { readonly flagRatio: number };
/** The map the flags stand on: its zoom, every country on it, and those to press. */
export interface Ground {
  readonly zoom: number;
  readonly around: Parameters<typeof flagWidth>[2];
  readonly toPress: readonly Pick<Place, 'parts'>[];
}

/** What a flag covers on the plane: one on its country's middle, or one that is planted over or under it. */
function flagBox(flag: Flagged, side: Side | null, { zoom, around }: Ground): MapBox {
  const { x, y } = flag.center;
  const size = worldSize(zoom);
  if (side === null) {
    const { width, height } = drawnIn(flagWidth(flag, zoom, around), flag.flagRatio);
    return boxRound(flag.center, width / 2 / size, height / 2 / size);
  }
  const reach = plantedReach(flag.flagRatio, flag, zoom, around);
  const [near, far] = [PLANTED_FOOT / size, reach.far / size];
  return { minX: x - reach.side / size, maxX: x + reach.side / size, minY: side === 'over' ? y - far : y + near, maxY: side === 'over' ? y - near : y + far };
}

const boxRound = ({ x, y }: MapPoint, across: number, up: number): MapBox => ({ minX: x - across, maxX: x + across, minY: y - up, maxY: y + up });

/** The land both boxes cover, the world 1 wide. */
const shared = (a: MapBox, b: MapBox): number =>
  Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)) * Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));

/** The most a flag there would cover of a country to press, as a share of its land. */
const covered = (box: MapBox, { toPress }: Ground): number => Math.max(0, ...toPress.map((place) => shareIn(place, box)));

/** The side that `costs` the least, over the middle where both do. */
const cheaper = (costs: (side: Side) => number): Side => SIDES.reduce((best, side) => (costs(side) < costs(best) ? side : best));

/** Where the flag of the country a traveler stands in goes: where it covers the least of a country to press (Slovenia, for one in Italy). */
export const plantedSide = (flag: Flagged, ground: Ground): Side => cheaper((side) => covered(flagBox(flag, side, ground), ground));

/**
 * Where the flag of a country just pressed by mistake goes, which is to be seen: on its middle, as any; else beside it, where the traveler's
 * dot and the flag planted there, `standing`, hide the least of it (Albania's, for one in Kosovo).
 */
export function clearSide(
  flag: Flagged,
  standing: { readonly at: MapPoint; readonly flag: (Flagged & { readonly side: Side }) | null },
  ground: Ground,
): Side | null {
  const foot = PLANTED_FOOT / worldSize(ground.zoom);
  const taken = [boxRound(standing.at, foot, foot), ...(standing.flag === null ? [] : [flagBox(standing.flag, standing.flag.side, ground)])];
  const hidden = (side: Side | null): number => taken.reduce((sum, box) => sum + shared(box, flagBox(flag, side, ground)), 0);
  if (hidden(null) === 0) return null;
  const [over, under] = [hidden('over'), hidden('under')];
  if (over !== under) return over < under ? 'over' : 'under';
  return plantedSide(flag, ground);
}

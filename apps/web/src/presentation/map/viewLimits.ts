import { toPlane, type MapBox, type MapPoint } from '@flags/domain';
import type { Bounds } from './board';
import type { View } from './flightView';
import { middleOf } from './oneWorld';
import { worldSize, ZOOM } from './sizes';

/** The latitude at a height on the map's plane. */
export const toLatitude = (y: number): number => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** How far past the region the player may pan, as a share of its longer side. */
const MARGIN = 0.1;

/** A region `[west, south, east, north]` on the turned map's plane. */
export function boxOf(bounds: Bounds): MapBox {
  const middle = middleOf(bounds);
  const [west, south, east, north] = bounds;
  const { x: minX, y: minY } = toPlane(west - middle, north);
  const { x: maxX, y: maxY } = toPlane(east - middle, south);
  return { minX, minY, maxX, maxY };
}

/** Where the player may look: a region and a little round it, in the world. */
export function limitsOf(bounds: Bounds): MapBox {
  const { minX, minY, maxX, maxY } = boxOf(bounds);
  const margin = MARGIN * Math.max(maxX - minX, maxY - minY);
  return { minX: Math.max(0, minX - margin), minY: Math.max(0, minY - margin), maxX: Math.min(1, maxX + margin), maxY: Math.min(1, maxY + margin) };
}

/**
 * `limits` grown to hold the frame the map opens on, at `center` and `zoom`. A frame taller or wider than the region would
 * otherwise pull the map to the region's middle as a pinch begins, and the country pinched slides away from under the fingers.
 */
export function withOpening(
  limits: MapBox,
  center: readonly [longitude: number, latitude: number],
  zoom: number,
  frame: { readonly width: number; readonly height: number },
): MapBox {
  const { x, y } = toPlane(...center);
  const [halfWidth, halfHeight] = [frame.width / 2 / worldSize(zoom), frame.height / 2 / worldSize(zoom)];
  return {
    minX: Math.min(limits.minX, x - halfWidth),
    minY: Math.min(limits.minY, y - halfHeight),
    maxX: Math.max(limits.maxX, x + halfWidth),
    maxY: Math.max(limits.maxY, y + halfHeight),
  };
}

/**
 * Where the camera may be, in turned longitude and latitude: the frame's edges stay inside `limits`, and limits smaller than the frame
 * stay in its middle.
 */
export function keepInFrame(
  [longitude, latitude]: readonly [number, number],
  zoom: number,
  frame: { readonly width: number; readonly height: number },
  limits: MapBox,
): [longitude: number, latitude: number] {
  const size = worldSize(zoom);
  const within = (at: number, length: number, least: number, most: number): number => {
    const half = length / 2 / size;
    return 2 * half >= most - least ? (least + most) / 2 : Math.min(most - half, Math.max(least + half, at));
  };
  const { x, y }: MapPoint = toPlane(longitude, latitude);
  return [within(x, frame.width, limits.minX, limits.maxX) * 360 - 180, toLatitude(within(y, frame.height, limits.minY, limits.maxY))];
}

/** Where the camera may be, as it is now: the region's limits, and what a flight takes it to (`limitsOf`). `size` is the map's, in pixels. */
export class Leeway {
  /** The zoom that shows the whole region. */
  public minZoom: number = ZOOM.min;
  private readonly limits: MapBox;
  /** Where the frame may go: the limits, and all the map opened on. */
  private reach: MapBox;
  /** How far out it is let: the whole region, or a little further where a flight took it there. */
  private furthest: number = ZOOM.min;

  public constructor(
    bounds: Bounds,
    public readonly size: () => { readonly width: number; readonly height: number },
  ) {
    this.limits = limitsOf(bounds);
    this.reach = this.limits;
  }

  /** The map opens there, on the whole region: no further out. */
  public open(view: View): void {
    this.minZoom = view.zoom;
    this.furthest = view.zoom;
    this.reach = this.limits;
    this.letTo(view);
  }

  /** Lets the map go where a flight takes it, which may be a little past where the player may look. */
  public letTo({ center, zoom }: View): void {
    this.reach = withOpening(this.reach, [center.x * 360 - 180, toLatitude(center.y)], zoom, this.size());
    this.furthest = Math.min(this.furthest, zoom);
  }

  /** The zoom nearest to one that it is let. */
  public zoomFor(zoom: number): number {
    return Math.min(ZOOM.max, Math.max(this.furthest, zoom));
  }

  /** The place nearest to one that it may have in its middle at a zoom. */
  public centerFor(center: readonly [longitude: number, latitude: number], zoom: number): [longitude: number, latitude: number] {
    return keepInFrame(center, zoom, this.size(), this.reach);
  }

  /** That for a view. */
  public readonly allowed = ({ center, zoom }: View): View => ({
    center: toPlane(...this.centerFor([center.x * 360 - 180, toLatitude(center.y)], zoom)),
    zoom,
  });
}

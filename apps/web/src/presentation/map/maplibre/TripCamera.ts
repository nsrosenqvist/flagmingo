import { TRIP_TIMES } from '@flags/app';
import { FINGER_TARGET_PX, fitTrip, nearestTwo, toPlane, type MapPoint, type MapSize } from '@flags/domain';
import type { Map as MapLibre } from 'maplibre-gl';
import { eased } from '../flight';
import { viewBetween, viewWith, wayBetween, type Seen, type View } from '../flightView';
import { plantedReach, type Side } from '../planted';
import type { Place } from '../shapes';
import { worldSize, zoomOf } from '../sizes';
import { toLatitude, type Leeway } from '../viewLimits';
import { WIDEST } from './TravelerMark';

/** A view as MapLibre takes it. */
export const cameraOf = ({ center, zoom }: View): { center: [number, number]; zoom: number } => ({
  center: [center.x * 360 - 180, toLatitude(center.y)],
  zoom,
});

/** What a trip's camera asks the board. Places are on the turned map's plane. */
interface TripMap {
  readonly map: Pick<MapLibre, 'getCenter' | 'getZoom' | 'jumpTo' | 'stop' | 'redraw'>;
  readonly leeway: Leeway;
  readonly places: readonly Place[];
  /** A country's center, where it is pressed; and its middle, where the traveler stands. */
  readonly centerOf: (code: string) => MapPoint;
  readonly middleOf: (code: string) => MapPoint;
  readonly flagRatioOf: (code: string) => number;
  /** Whether a country has its flag on the map, and the side of the traveler that flag stands on. */
  readonly showsFlag: (code: string) => boolean;
  readonly sideOf: (code: string) => Side;
}

/**
 * Where the map looks on a trip (ADR 0002, "The whole flight is in view"): at the question's countries and the traveler, and at all of a
 * flight, which it goes along with.
 */
export class TripCamera {
  /** The countries the map is to show, where the game follows a trip; null for the whole region. */
  public frame: readonly string[] | null;
  /** The country the traveler is at, or flies to. */
  public at: string | null;
  /** A flight has moved the map since it was last where the question has it. */
  public followed = false;
  /** How the map moves with the flight there is, `share` of whose time it takes; null where it stands still. */
  private following: { readonly from: View; readonly to: View; readonly share: number } | null = null;

  public constructor(
    private readonly on: TripMap,
    frame: readonly string[] | null,
    at: string | null,
  ) {
    this.frame = frame;
    this.at = at;
  }

  /** The traveler is at a country, or leaves for it `from` another: then the map goes with it where not all of the flight is in view. */
  public travel(at: string, from: string | null, flightMs: number | null): void {
    if (from !== null && at !== this.at) this.following = this.wayToFollow(from, at, flightMs);
    this.at = at;
  }

  /** The player's fingers go before a flight. */
  public letGo(): void {
    this.following = null;
  }

  /** Moves the map with the flight, `time` of which is gone: where it goes sooner than the dot, which so lands in view, and is drawn with it. */
  public readonly follow = (time: number): void => {
    if (this.following === null || time === 0) return;
    const { from, to, share } = this.following;
    const view = viewBetween(from, to, eased(time / share));
    if (time >= share) this.following = null;
    this.followed = true;
    this.on.map.jumpTo(cameraOf(view));
    this.on.map.redraw();
  };

  /** What the map shows now. */
  public view(): View {
    const { lng, lat } = this.on.map.getCenter();
    return { center: toPlane(lng, lat), zoom: this.on.map.getZoom() };
  }

  /** Where the question has the map: on the trip's countries; undefined where it is on the whole region, or has no size. */
  public camera(): { center: [number, number]; zoom: number } | undefined {
    const size = this.on.leeway.size();
    if (this.frame === null || size === null) return undefined;
    const { center, world } = fitTrip(size, this.frame.map(this.on.centerOf), this.toPress());
    return cameraOf(this.withTraveler(size, { center, zoom: zoomOf(world) }));
  }

  /** Whether the countries to press are a finger apart at a zoom. */
  public isRoomyAt(zoom: number): boolean {
    return nearestTwo(this.toPress()) * worldSize(zoom) >= FINGER_TARGET_PX;
  }

  /** Where the countries to press are: all of the frame's but the one the traveler is in. */
  private toPress(): readonly MapPoint[] {
    return (this.frame ?? []).filter((code) => code !== this.at).map(this.on.centerOf);
  }

  /** That view with the traveler and its flag, where it has one, on it too, unless the countries to press would be too near each other. */
  private withTraveler(size: MapSize, view: View): View {
    const after = this.at === null ? view : this.viewOn([this.travelerAt(this.at)], view, size);
    return this.isRoomyAt(after.zoom) ? after : view;
  }

  /** How the map shows a flight that leaves now, or that has been flown at once: null where all of it is in view, or the map has no size. */
  private wayToFollow(from: string, to: string, flightMs: number | null): TripCamera['following'] {
    // On its way to the question's countries, it stays where it has come to.
    this.on.map.stop();
    const size = this.on.leeway.size();
    if (size === null) return null;
    const view = this.view();
    const way = wayBetween(this.on.middleOf(from), this.on.middleOf(to), WIDEST);
    const left = this.on.showsFlag(from) ? [this.flagAt(from, this.on.sideOf(from))] : [];
    const after = this.viewOn([way, ...left, this.flagAt(to, 'over')], view, size);
    if (after === view) return null;
    this.on.leeway.letTo(after);
    return { from: view, to: after, share: flightMs === null ? 1 : Math.min(1, TRIP_TIMES.camera / flightMs) };
  }

  /** The view nearest `view` that shows all of `seen`. */
  private viewOn(seen: readonly Seen[], view: View, size: MapSize): View {
    const { leeway } = this.on;
    return viewWith(seen, view, size, leeway.minZoom, leeway.allowed);
  }

  /** A country's flag as it is planted beside the traveler. */
  private flagAt(code: string, where: Side | 'either'): Seen {
    const place = this.on.places.find((other) => other.code === code)!;
    return {
      at: this.on.middleOf(code),
      reach: (zoom) => {
        const { side, far } = plantedReach(this.on.flagRatioOf(code), place, zoom, this.on.places);
        return { left: side, right: side, up: where === 'under' ? 0 : far, down: where === 'over' ? 0 : far };
      },
    };
  }

  /** The traveler where it stands: its dot, and the country's flag beside it where that is planted, as it isn't where a trip starts. */
  private travelerAt(code: string): Seen {
    if (this.on.showsFlag(code)) return this.flagAt(code, 'either');
    return { at: this.on.middleOf(code), reach: () => ({ left: WIDEST, right: WIDEST, up: WIDEST, down: WIDEST }) };
  }
}

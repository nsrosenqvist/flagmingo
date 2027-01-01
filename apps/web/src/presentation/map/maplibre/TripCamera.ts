import { TRIP_TIMES } from '@flags/app';
import { FINGER_TARGET_PX, FRAME_PADDING_PX, frameOf, nearestTwo, toPlane, type MapPoint } from '@flags/domain';
import { LngLat, type Map as MapLibre } from 'maplibre-gl';
import { eased } from '../flight';
import { viewBetween, viewWith, wayBetween, type Seen, type View } from '../flightView';
import { plantedReach, type Side } from '../planted';
import type { Place } from '../shapes';
import { worldSize } from '../sizes';
import { toLatitude, type Leeway } from '../viewLimits';
import { WIDEST } from './TravelerMark';

/** The closest the map comes to a trip's countries: near enough to press Denmark, far enough to see where it is. */
const CLOSEST = 4.25;

/** A view as MapLibre takes it. */
export const cameraOf = ({ center, zoom }: View): { center: [number, number]; zoom: number } => ({
  center: [center.x * 360 - 180, toLatitude(center.y)],
  zoom,
});

/** What a trip's camera asks the board. Places are on the turned map's plane. */
interface TripMap {
  readonly map: Pick<MapLibre, 'getCenter' | 'getZoom' | 'cameraForBounds' | 'jumpTo' | 'stop' | 'redraw'>;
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

  /** Where the question has the map: on the trip's countries; undefined where it is on the whole region. */
  public camera(): { center: [number, number]; zoom: number } | undefined {
    if (this.frame === null) return undefined;
    const { minX, minY, maxX, maxY } = frameOf(this.frame.map(this.on.centerOf));
    const [west, east] = [minX * 360 - 180, maxX * 360 - 180];
    const camera = this.on.map.cameraForBounds([west, toLatitude(maxY), east, toLatitude(minY)], { padding: FRAME_PADDING_PX, maxZoom: CLOSEST });
    if (camera?.zoom === undefined) return undefined;
    const { lng, lat } = LngLat.convert(camera.center!);
    return cameraOf(this.withTraveler(this.frame, { center: toPlane(lng, lat), zoom: camera.zoom }));
  }

  /** That view with the traveler and its flag, where it has one, on it too, unless the countries to press would be too near each other. */
  private withTraveler(frame: readonly string[], view: View): View {
    const after = this.at === null ? view : this.viewOn([this.travelerAt(this.at)], view);
    const toPress = frame.filter((code) => code !== this.at).map(this.on.centerOf);
    return nearestTwo(toPress) * worldSize(after.zoom) < FINGER_TARGET_PX ? view : after;
  }

  /** How the map shows a flight that leaves now, or that has been flown at once: null where all of it is in view. */
  private wayToFollow(from: string, to: string, flightMs: number | null): TripCamera['following'] {
    // On its way to the question's countries, it stays where it has come to.
    this.on.map.stop();
    const view = this.view();
    const way = wayBetween(this.on.middleOf(from), this.on.middleOf(to), WIDEST);
    const left = this.on.showsFlag(from) ? [this.flagAt(from, this.on.sideOf(from))] : [];
    const after = this.viewOn([way, ...left, this.flagAt(to, 'over')], view);
    if (after === view) return null;
    this.on.leeway.letTo(after);
    return { from: view, to: after, share: flightMs === null ? 1 : Math.min(1, TRIP_TIMES.camera / flightMs) };
  }

  /** The view nearest `view` that shows all of `seen`. */
  private viewOn(seen: readonly Seen[], view: View): View {
    const { leeway } = this.on;
    return viewWith(seen, view, leeway.size(), leeway.minZoom, leeway.allowed);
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

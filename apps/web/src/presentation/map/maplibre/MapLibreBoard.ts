import { TRIP_TIMES } from '@flags/app';
import { boxOf, FINGER_TARGET_PX, fitOn, RING_ROOM_PX, toPlane, type MapPoint } from '@flags/domain';
import { GPUInitializationError, LngLat, Map as MapLibre, Marker, setWorkerUrl, type EaseToOptions, type GeoJSONSource, type MapOptions } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { NoWebGL, type Board, type BoardOptions, type BoardState, type Traveler } from '../board';
import type { View } from '../flightView';
import type { CountryLook } from '../looks';
import { middleOf, turned, turnedShapes } from '../oneWorld';
import type { Palette } from '../palette';
import { pickCountry } from '../pickCountry';
import { clearSide, plantedSide, type Flagged, type Side } from '../planted';
import { placesOf, type Place } from '../shapes';
import { drawnExtent, ZOOM, zoomOf } from '../sizes';
import { SLIDE, Taps } from '../taps';
import { Leeway } from '../viewLimits';
import { boardLayers, boardStyle, flagPointsAt } from './boardStyle';
import { flagPicture, hatch, PIXEL_RATIO } from './pictures';
import { TravelerMark } from './TravelerMark';
import { cameraOf, TripCamera } from './TripCamera';

// Our own copy, same origin: the site's policy allows no blob worker.
setWorkerUrl(workerUrl);

/** How near the frame's edge a trip's next countries may be, in pixels, for the map to stand still. */
const ASK_ROOM = 48;
/** How much closer the map would have to come to a trip's next countries to be moved at all. */
const CLOSER = 0.6;
/** And where they are less than a finger apart: so little that it is there already. */
const HARDLY = 0.01;
const TAPPABLE: ReadonlySet<CountryLook | undefined> = new Set(['open', 'lit', 'hint']);

/** The map itself: MapLibre drawing our shapes and nothing else. It throws `NoWebGL` where the device can't draw one. */
export class MapLibreBoard implements Board {
  private readonly map: MapLibre;
  private readonly places: readonly Place[];
  private readonly flagsReady = new Set<string>();
  /** The flags being drawn for the map. */
  private readonly flagsComing = new Map<string, Promise<void>>();
  private readonly hint: Marker;
  /** The country the player is to look at: the one pointed out, or lit up as the question. */
  private lookedAt: string | undefined;
  private looks: ReadonlyMap<string, CountryLook> = new Map();
  private flagged: readonly string[] = [];
  /** Where it looks as the game follows a trip. */
  private readonly trip: TripCamera;
  private traveler: TravelerMark | null = null;
  /** The country it flies to, or has flown to: none where the trip starts. */
  private flownTo: string | null = null;
  /** The countries the traveler stands in or has just left: their flags are planted. */
  private standing: ReadonlySet<string>;
  private palette: Palette;
  /** The longitude in the middle of the map (`oneWorld.ts`). */
  private readonly middle: number;
  /** Where the player may look, and a flight may take the map (`viewLimits.ts`). */
  private readonly leeway: Leeway;
  private readonly taps = new Taps();
  /** The pointer listeners, to take off with the map. */
  private readonly unlisten: (() => void)[] = [];
  /** The last press on the map was a finger's. */
  private byFinger = false;
  private ready = false;
  /** The player has moved the map since it was last where the question has it. */
  private moved = false;
  /** It is on a way of its own (`go`), which no finger has taken over. */
  private going = false;
  /** What it told `onState`, once. */
  private told: BoardState | null = null;

  public constructor(private readonly options: BoardOptions) {
    const { container, title, shapes, bounds, motion, palette } = options;
    this.palette = palette;
    this.standing = standingIn(options.traveler ?? null);
    this.middle = middleOf(bounds);
    this.leeway = new Leeway(bounds, () => ({ width: container.clientWidth, height: container.clientHeight }));
    this.places = placesOf(shapes, this.centerOf);
    this.map = mapIn({
      container,
      style: boardStyle(palette, turnedShapes(shapes, this.middle), this.places, this.turnedCenterOf),
      renderWorldCopies: false,
      transformConstrain: ({ lng, lat }, zoom) => {
        const kept = this.leeway.zoomFor(zoom);
        return { center: new LngLat(...this.leeway.centerFor([lng, lat], kept)), zoom: kept };
      },
      interactive: motion !== 'still',
      // A finger that slides a little taps (`taps.ts`): the map pans only past that.
      clickTolerance: SLIDE,
      // Two quick taps are two answers.
      doubleClickZoom: false,
      boxZoom: false,
      maxZoom: ZOOM.max,
      // The shapes are public domain and ours to draw; where they come from is told on the sources page.
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      fadeDuration: 0,
      locale: { 'Map.Title': title },
    });
    const { map, leeway, places, showsFlag } = this;
    const sideOf = (code: string) => this.planted().get(code) ?? 'over';
    const flagRatioOf = (code: string) => options.countryOf(code).flagRatio;
    const centerOf = (code: string) => toPlane(...this.turnedCenterOf(code));
    this.trip = new TripCamera(
      { map, leeway, places, centerOf, middleOf: this.standsAt, flagRatioOf, showsFlag, sideOf },
      options.frame ?? null,
      options.traveler?.at ?? null,
    );
    this.map.touchZoomRotate.disableRotation();
    this.map.keyboard.disableRotation();
    this.hint = new Marker({ element: hintElement() });
    this.fit();
    this.map.on('style.load', () => this.begin());
    // Settled after the looks were set: the countries are on the screen as the question has them.
    this.map.on('idle', () => {
      if (this.ready) this.tell('drawn');
    });
    // MapLibre's only word of what broke after it was built: a worker that didn't load, a style it couldn't draw, a lost context it couldn't
    // get back. Once the countries are on the screen, the map stays: what breaks then (a tile or an image MapLibre couldn't place) is only written down.
    this.map.on('error', ({ error }) => {
      console.error(error);
      this.tell('failed');
    });
    this.listenForTaps();
    this.map.on('moveend', () => (this.going = false));
    this.map.on('movestart', (event) => {
      this.going = 'isOwn' in event;
      if (event.originalEvent === undefined) return;
      this.moved = true;
      this.trip.letGo();
    });
    // A turned phone or a resized window: the region fills it again, or the player's zoom stays where they moved, down to the new least.
    this.map.on('resize', () => {
      const wasGoing = this.going;
      this.fit();
      // The words over the map may take another line just as it sets out to the country pointed out. Fitting it stops it: it goes on.
      if (wasGoing) this.lookAgain();
    });
  }

  public setLooks(looks: ReadonlyMap<string, CountryLook>): void {
    this.looks = looks;
    if (!this.ready) return;
    for (const { code } of this.places) {
      for (const source of ['countries', 'places']) this.map.setFeatureState({ source, id: code }, { look: looks.get(code) ?? 'none' });
    }
    const hinted = this.places.find(({ code }) => looks.get(code) === 'hint');
    // One lit up is the question; several are the choices.
    const lit = this.places.filter(({ code }) => looks.get(code) === 'lit');
    const asked = lit.length === 1 ? lit[0] : undefined;
    const ringed = hinted ?? (asked !== undefined && this.isSmallOnTrip(asked) ? asked : undefined);
    if (ringed === undefined) this.hint.remove();
    else this.hint.setLngLat([...this.turnedCenterOf(ringed.code)]).addTo(this.map);
    // A trip's map is already where its countries are (`ask`).
    this.bringIntoView(hinted?.code ?? (this.trip.frame === null ? asked?.code : undefined));
    void this.showFlags();
  }

  /** The countries that show their flag though they aren't found. */
  public setFlagged(codes: readonly string[]): void {
    this.flagged = codes;
    if (this.ready) void this.showFlags();
  }

  /** Where the traveler is. All of a flight is in view: where it isn't, the map moves with it, and no more than it takes (`flightView.ts`). */
  public setTraveler(traveler: Traveler): void {
    if (this.traveler === null) {
      const mark = new TravelerMark(this.options.container, this.standingAt, this.trip.follow);
      this.map.on('move', () => mark.draw());
      this.map.on('resize', () => mark.draw());
      this.traveler = mark;
    }
    const { at, from, flightMs } = traveler;
    this.standing = standingIn(traveler);
    this.trip.travel(at, from, flightMs);
    this.flownTo = from === null ? null : at;
    this.traveler.show(traveler);
    void this.showFlags();
  }

  /** Whether a country has its flag on the map. */
  private readonly showsFlag = (code: string): boolean => this.looks.get(code) === 'found' || this.flagged.includes(code);

  /** A country's middle on the turned map's plane. */
  private readonly standsAt = (code: string): MapPoint => toPlane(...this.onMap(this.options.countryOf(code).middle));

  /** What a screen reader calls the map. */
  public setTitle(title: string): void {
    this.map.getCanvas().setAttribute('aria-label', title);
  }

  /** The device went dark or light. */
  public setPalette(palette: Palette): void {
    this.palette = palette;
    if (!this.ready) return;
    for (const { id, paint } of boardLayers(palette)) {
      for (const [name, value] of Object.entries(paint ?? {})) this.map.setPaintProperty(id, name as never, value as never);
    }
    this.map.updateImage('hatch', hatch(palette.strong));
  }

  /** Where a country's center is on the page. */
  public positionOf(code: string): { x: number; y: number } {
    const { x, y } = this.map.project([...this.turnedCenterOf(code)]);
    const { left, top } = this.map.getContainer().getBoundingClientRect();
    return { x: left + x, y: top + y };
  }

  public remove(): void {
    this.ready = false;
    for (const unlisten of this.unlisten) unlisten();
    this.traveler?.remove();
    this.map.remove();
  }

  private tell(state: BoardState): void {
    if (this.told !== null) return;
    this.told = state;
    this.options.onState(state);
  }

  /** Goes on to what the player is to look at, where the map was stopped on its way there. */
  private lookAgain(): void {
    const code = this.lookedAt;
    this.lookedAt = undefined;
    this.bringIntoView(code);
  }

  private readonly centerOf = (code: string): readonly [number, number] => this.options.countryOf(code).center;

  private readonly turnedCenterOf = (code: string): readonly [number, number] => this.onMap(this.centerOf(code));

  private onMap([longitude, latitude]: readonly [number, number]): [number, number] {
    return [turned(longitude, this.middle), latitude];
  }

  private begin(): void {
    this.map.addImage('hatch', hatch(this.palette.strong), { pixelRatio: PIXEL_RATIO });
    this.ready = true;
    this.setLooks(this.looks);
  }

  /**
   * A new question. A map that returns goes back to the whole region, where the player may have zoomed in for the last one, or a flight have
   * moved it. On a trip it goes to where `frame`'s countries are; it stands still where they are all in view already, near enough, and a finger
   * apart, or no further apart where it would go.
   */
  public ask(frame: readonly string[] | null = null): void {
    const isFramed = frame !== null || this.trip.frame !== null;
    this.trip.frame = frame;
    if (this.options.motion !== 'returns' || !(this.moved || this.trip.followed || isFramed)) return;
    const zoom = this.map.getZoom();
    const closer = (this.camera()?.zoom ?? 0) - zoom;
    const isNear = closer < (this.trip.isRoomyAt(zoom) ? CLOSER : HARDLY);
    if (!this.moved && isNear && frame?.every((code) => this.isInFrame(code, ASK_ROOM))) return;
    this.easeToFrame();
  }

  private easeToFrame(): void {
    this.moved = false;
    this.trip.followed = false;
    const camera = this.camera();
    // A map without a size goes there as it gets one (`fit`).
    if (camera === undefined) return;
    this.go(this.trip.frame === null ? camera : { ...camera, duration: TRIP_TIMES.camera });
  }

  /** Moves the map on the game's own account: its moves tell so, and a player's never do. */
  private go(to: EaseToOptions): void {
    this.map.easeTo(to, { isOwn: true });
  }

  /** Where the traveler stands at a country, in the frame: in its middle. */
  private readonly standingAt = (code: string): { x: number; y: number } => this.map.project(this.onMap(this.options.countryOf(code).middle));

  /** Whether a trip's next country is drawn smaller than a finger where the map goes: a ring then shows a child where to press. */
  private isSmallOnTrip(place: Place): boolean {
    return this.trip.frame !== null && drawnExtent(place, this.zoomToBe()) < FINGER_TARGET_PX;
  }

  /** The zoom the map is at, or on its way to on a trip. */
  private zoomToBe(): number {
    return this.trip.camera()?.zoom ?? this.map.getZoom();
  }

  /** The flags that don't stand on their country's middle, and the side of it each is on: none covers a country lit up or pointed out. */
  private planted(): ReadonlyMap<string, Side> {
    const toPress = this.places.filter(({ code }) => ['lit', 'hint'].includes(this.looks.get(code) ?? ''));
    const ground = { zoom: this.zoomToBe(), around: this.places, toPress };
    const flagOf = (code: string, center: readonly [number, number]): Flagged => ({
      ...this.places.find((place) => place.code === code)!,
      center: toPlane(...center),
      flagRatio: this.options.countryOf(code).flagRatio,
    });
    const planted = new Map<string, Side>();
    for (const code of this.standing) {
      // While it flies there, its flag waits where it will stand as it lands: there is nothing to press then.
      const side = this.showsFlag(code) ? plantedSide(flagOf(code, this.options.countryOf(code).middle), ground) : 'over';
      planted.set(code, side);
    }
    const pressed = this.flagged.at(-1);
    if (pressed === undefined || this.trip.at === null) return planted;
    const at = flagOf(this.trip.at, this.options.countryOf(this.trip.at).middle);
    const flag = this.showsFlag(this.trip.at) ? { ...at, side: planted.get(this.trip.at)! } : null;
    const side = clearSide(flagOf(pressed, this.centerOf(pressed)), { at: at.center, flag }, ground);
    if (side === null) planted.delete(pressed);
    else planted.set(pressed, side);
    return planted;
  }

  /** Where the map belongs: on the whole region, or on the trip's countries. */
  private camera() {
    const region = this.trip.frame === null ? this.regionView() : undefined;
    return region === undefined ? this.trip.camera() : cameraOf(region);
  }

  /** Where the whole region fills the frame, with room for the rings a trip may show; undefined while the map has no size. */
  private regionView(): View | undefined {
    const size = this.leeway.size();
    if (size === null) return undefined;
    const ringed = (this.options.ringed ?? []).map((code) => toPlane(...this.turnedCenterOf(code)));
    const { center, world } = fitOn(size, boxOf(this.options.bounds), ringed);
    return { center, zoom: zoomOf(world) };
  }

  /** Opens on the whole region, and lets the player zoom out that far and no further: there is nothing to find out there. */
  private fit(): void {
    const region = this.regionView();
    if (region === undefined) return;
    this.leeway.open(region);
    if (this.trip.followed) this.leeway.letTo(this.trip.view());
    this.map.jumpTo(this.moved || this.trip.followed ? { zoom: this.leeway.zoomFor(this.map.getZoom()) } : (this.trip.camera() ?? cameraOf(region)));
  }

  /** Pointer events, and not the browser's click: a finger may slide further than a click allows (`taps.ts`). */
  private listenForTaps(): void {
    const surface = this.map.getCanvasContainer();
    // Where the map stands still too: else the browser takes a finger's slide for its own and cancels the tap.
    surface.style.touchAction = 'none';
    const on = (target: EventTarget, type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', listener: (event: PointerEvent) => void) => {
      target.addEventListener(type, listener as EventListener);
      this.unlisten.push(() => target.removeEventListener(type, listener as EventListener));
    };
    on(surface, 'pointerdown', (event) => {
      this.byFinger = event.pointerType === 'touch';
      this.taps.press(event.pointerId, event.clientX, event.clientY, event.button === 0);
    });
    // On the window: a finger may come up past the map's edge.
    on(window, 'pointermove', (event) => this.taps.move(event.pointerId, event.clientX, event.clientY));
    on(window, 'pointerup', (event) => {
      const at = this.taps.release(event.pointerId, event.clientX, event.clientY);
      if (at !== null) this.tapAt(at);
    });
    on(window, 'pointercancel', (event) => this.taps.cancel(event.pointerId));
    // After a finger's tap the browser makes up a mouse's press as well. MapLibre would stop the map for it, just as the tap has sent it
    // somewhere: to the country pointed out, or back to the whole region. So it never hears of that press.
    const { container } = this.options;
    const keepBack = (event: Event) => {
      if (this.byFinger) event.stopPropagation();
    };
    container.addEventListener('mousedown', keepBack, { capture: true });
    this.unlisten.push(() => container.removeEventListener('mousedown', keepBack, { capture: true }));
  }

  /** A tap at a place on the page. */
  private tapAt({ x, y }: { x: number; y: number }): void {
    const { left, top } = this.map.getCanvasContainer().getBoundingClientRect();
    const { lng, lat } = this.map.unproject([x - left, y - top]);
    const isTappable = (code: string) => TAPPABLE.has(this.looks.get(code));
    // Beside the world, where the frame is wider than it.
    if (Math.abs(lng) > 180) return this.options.onTap(null);
    this.options.onTap(pickCountry(toPlane(lng + this.middle, lat), this.map.getZoom(), this.places, isTappable));
  }

  /**
   * The player may have zoomed in elsewhere: moves there if it isn't in the frame with the ring round it, and leaves their zoom as it is. A
   * pixel less than that room will do: where the map opens it is just as much (`fitOn`).
   */
  private bringIntoView(code: string | undefined): void {
    const isNew = code !== this.lookedAt;
    this.lookedAt = code;
    if (code === undefined || !isNew || this.options.motion === 'still') return;
    if (!this.isInFrame(code, RING_ROOM_PX - 1)) this.go({ center: [...this.turnedCenterOf(code)] });
  }

  /** Whether a country's middle is in the frame, `room` pixels from its edge at least. */
  private isInFrame(code: string, room: number): boolean {
    const { x, y } = this.map.project([...this.turnedCenterOf(code)]);
    const { clientWidth, clientHeight } = this.options.container;
    return x >= room && y >= room && x <= clientWidth - room && y <= clientHeight - room;
  }

  /**
   * The found and the flagged countries' flags on the map, each as soon as it is drawn. New points take the map a while to lay out, so
   * the flag of where the traveler flies to lies there from the take-off, hidden: as it lands, it only has to be let show.
   */
  private async showFlags(): Promise<void> {
    const isWanted = (code: string) => this.showsFlag(code) || code === this.flownTo;
    const show = () => {
      const pressed = this.flagged.at(-1);
      for (const { code } of this.places) this.map.setFeatureState({ source: 'flags', id: code }, { shown: this.showsFlag(code) });
      this.map.getSource<GeoJSONSource>('flags')?.setData(
        flagPointsAt(
          this.places.filter((place) => isWanted(place.code) && this.flagsReady.has(place.code)),
          this.places,
          // One the traveler stands in has its flag where the dot is.
          (code) => (this.standing.has(code) && code !== pressed ? this.onMap(this.options.countryOf(code).middle) : this.turnedCenterOf(code)),
          this.planted(),
          pressed,
        ),
      );
    };
    show();
    await Promise.all(
      this.places
        .filter((place) => isWanted(place.code) && !this.flagsReady.has(place.code))
        .map(async ({ code }) => {
          await this.drawFlag(code);
          if (this.ready && this.flagsReady.has(code)) show();
        }),
    );
  }

  /** Gives the map a country's flag to draw, once. One that can't be read now is tried again the next time it is wanted. */
  private drawFlag(code: string): Promise<void> {
    if (this.flagsReady.has(code)) return Promise.resolve();
    const coming = this.flagsComing.get(code) ?? this.readFlag(code).finally(() => this.flagsComing.delete(code));
    this.flagsComing.set(code, coming);
    return coming;
  }

  private async readFlag(code: string): Promise<void> {
    const { flagRatio, flagIsRectangle } = this.options.countryOf(code);
    const picture = await flagPicture(this.options.flagUrl(code), flagRatio, flagIsRectangle ? this.palette.border : null).catch(() => null);
    if (picture === null || !this.ready) return;
    this.map.addImage(code, picture, { pixelRatio: PIXEL_RATIO });
    this.flagsReady.add(code);
  }
}

const standingIn = (traveler: Traveler | null): ReadonlySet<string> => new Set([traveler?.at, traveler?.from].filter((code) => code != null));

/** A MapLibre map, or `NoWebGL` where the device can't draw one. */
function mapIn(options: MapOptions): MapLibre {
  try {
    return new MapLibre(options);
  } catch (error) {
    throw error instanceof GPUInitializationError ? new NoWebGL(error.message, { cause: error }) : error;
  }
}

/** A ring that beats round the country being pointed out. The map places the outer element; the ring inside moves. */
function hintElement(): HTMLElement {
  const element = document.createElement('div');
  element.className = 'map-hint';
  element.append(document.createElement('span'));
  return element;
}

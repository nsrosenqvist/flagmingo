import { GPUInitializationError, LngLat, Map as MapLibre, Marker, setWorkerUrl, type GeoJSONSource, type MapOptions } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { NoWebGL, type Board, type BoardOptions, type BoardState } from '../board';
import type { CountryLook } from '../looks';
import { middleOf, turned, turnedShapes } from '../oneWorld';
import type { Palette } from '../palette';
import { pickCountry } from '../pickCountry';
import { placesOf, toPlane, type Box, type Place } from '../shapes';
import { ZOOM } from '../sizes';
import { SLIDE, Taps } from '../taps';
import { keepInFrame, limitsOf, withOpening } from '../viewLimits';
import { boardLayers, boardStyle, flagPointsAt } from './boardStyle';
import { flagPicture, hatch, PIXEL_RATIO } from './pictures';

// Our own copy, same origin: the site's policy allows no blob worker.
setWorkerUrl(workerUrl);

/** How near the frame's edge a country pointed out may be, in pixels, before the map moves to it: its ring is 32 around it. */
const HINT_ROOM = 48;
const TAPPABLE: ReadonlySet<CountryLook | undefined> = new Set(['open', 'lit', 'hint']);

/** The map itself: MapLibre drawing our shapes and nothing else. It throws `NoWebGL` where the device can't draw one. */
export class MapLibreBoard implements Board {
  private readonly map: MapLibre;
  private readonly places: readonly Place[];
  private readonly flagsReady = new Set<string>();
  private readonly hint: Marker;
  /** The country the player is to look at: the one pointed out, or lit up as the question. */
  private lookedAt: string | undefined;
  private looks: ReadonlyMap<string, CountryLook> = new Map();
  private palette: Palette;
  /** The longitude in the middle of the map (`oneWorld.ts`). */
  private readonly middle: number;
  /** Where the player may look: the region and its margin (`viewLimits.ts`). */
  private readonly limits: Box;
  /** Where the frame may go: the limits, and all the map opened on. */
  private reach: Box;
  private minZoom: number = ZOOM.min;
  private readonly taps = new Taps();
  /** The pointer listeners, to take off with the map. */
  private readonly unlisten: (() => void)[] = [];
  /** The last press on the map was a finger's. */
  private byFinger = false;
  private ready = false;
  private moved = false;
  /** What it told `onState`, once. */
  private told: BoardState | null = null;

  public constructor(private readonly options: BoardOptions) {
    const { container, title, shapes, bounds, motion, palette } = options;
    this.palette = palette;
    this.middle = middleOf(bounds);
    this.limits = limitsOf(bounds);
    this.reach = this.limits;
    this.places = placesOf(shapes, this.centerOf);
    this.map = mapIn({
      container,
      style: boardStyle(palette, turnedShapes(shapes, this.middle), this.places, this.turnedCenterOf),
      renderWorldCopies: false,
      transformConstrain: ({ lng, lat }, zoom) => {
        const kept = Math.min(ZOOM.max, Math.max(this.minZoom, zoom));
        const frame = { width: container.clientWidth, height: container.clientHeight };
        return { center: new LngLat(...keepInFrame([lng, lat], kept, frame, this.reach)), zoom: kept };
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
    this.map.on('movestart', (event) => {
      if (event.originalEvent !== undefined) this.moved = true;
    });
    // A turned phone or a resized window: the region fills it again, or the player's zoom stays where they moved, down to the new least.
    this.map.on('resize', () => {
      const wasMoving = this.map.isMoving();
      this.fit();
      // The words over the map may take another line just as it sets out to the country pointed out. Fitting it stops it: it goes on.
      if (wasMoving) this.lookAgain();
    });
  }

  public setLooks(looks: ReadonlyMap<string, CountryLook>): void {
    this.looks = looks;
    if (!this.ready) return;
    for (const { code } of this.places) {
      for (const source of ['countries', 'places']) this.map.setFeatureState({ source, id: code }, { look: looks.get(code) ?? 'none' });
    }
    const hinted = this.places.find(({ code }) => looks.get(code) === 'hint');
    if (hinted === undefined) this.hint.remove();
    else this.hint.setLngLat([...this.turnedCenterOf(hinted.code)]).addTo(this.map);
    this.bringIntoView(hinted?.code ?? this.places.find(({ code }) => looks.get(code) === 'lit')?.code);
    void this.showFlags();
  }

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

  private readonly turnedCenterOf = (code: string): readonly [number, number] => {
    const [longitude, latitude] = this.centerOf(code);
    return [turned(longitude, this.middle), latitude];
  };

  private begin(): void {
    this.map.addImage('hatch', hatch(this.palette.strong), { pixelRatio: PIXEL_RATIO });
    this.ready = true;
    this.setLooks(this.looks);
  }

  /** Opens on the whole region, and lets the player zoom out that far and no further: there is nothing to find out there. */
  /** A new question. A map that returns goes back to the whole region, where the player may have zoomed in for the last one. */
  public ask(): void {
    if (this.options.motion !== 'returns' || !this.moved) return;
    const camera = this.regionCamera();
    if (camera === undefined) return;
    this.moved = false;
    this.map.easeTo(camera);
  }

  /** Where the whole region fills the frame. */
  private regionCamera() {
    const [west, south, east, north] = this.options.bounds;
    const camera = this.map.cameraForBounds([west - this.middle, south, east - this.middle, north], { padding: 12 });
    return camera?.zoom === undefined ? undefined : camera;
  }

  private fit(): void {
    const camera = this.regionCamera();
    if (camera?.zoom === undefined) return;
    this.minZoom = camera.zoom;
    const { lng, lat } = LngLat.convert(camera.center!);
    const { clientWidth: width, clientHeight: height } = this.options.container;
    this.reach = withOpening(this.limits, [lng, lat], camera.zoom, { width, height });
    this.map.jumpTo(this.moved ? { zoom: Math.max(this.minZoom, this.map.getZoom()) } : camera);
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

  /** The player may have zoomed in elsewhere: moves there if it isn't in the frame, and leaves their zoom as it is. */
  private bringIntoView(code: string | undefined): void {
    const isNew = code !== this.lookedAt;
    this.lookedAt = code;
    if (code === undefined || !isNew || this.options.motion === 'still') return;
    const { x, y } = this.map.project([...this.turnedCenterOf(code)]);
    const { clientWidth, clientHeight } = this.options.container;
    const isInside = x >= HINT_ROOM && y >= HINT_ROOM && x <= clientWidth - HINT_ROOM && y <= clientHeight - HINT_ROOM;
    if (!isInside) this.map.easeTo({ center: [...this.turnedCenterOf(code)] });
  }

  /** The found countries' flags on the map, each as soon as it is drawn. */
  private async showFlags(): Promise<void> {
    const isFound = ({ code }: Place) => this.looks.get(code) === 'found';
    const show = () =>
      this.map.getSource<GeoJSONSource>('flags')?.setData(
        flagPointsAt(
          this.places.filter((place) => isFound(place) && this.flagsReady.has(place.code)),
          this.places,
          this.turnedCenterOf,
        ),
      );
    show();
    await Promise.all(
      this.places
        .filter((place) => isFound(place) && !this.flagsReady.has(place.code))
        .map(async ({ code }) => {
          const { flagRatio, flagIsRectangle } = this.options.countryOf(code);
          const picture = await flagPicture(this.options.flagUrl(code), flagRatio, flagIsRectangle ? this.palette.border : null).catch(() => null);
          if (picture === null || !this.ready || this.flagsReady.has(code)) return;
          this.map.addImage(code, picture, { pixelRatio: PIXEL_RATIO });
          this.flagsReady.add(code);
          show();
        }),
    );
  }
}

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

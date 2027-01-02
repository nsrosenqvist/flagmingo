import { fitOn, frameOf, toPlane, type MapMotion } from '@flags/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';

const { countryOf, flagUrl, loadShapes } = catalog;

/** MapLibre as the board uses it: it writes down what it was told, and the test fires its events. */
const { FakeMap, FakeMarker, FakeLngLat, GPUInitializationError, flagPicture } = vi.hoisted(() => {
  class GPUInitializationError extends Error {}
  class FakeMap {
    public static last: FakeMap;
    /** What the next map throws as it is built. */
    public static failing: Error | null = null;
    public readonly states = new Map<string, unknown>();
    public readonly images = new Set<string>();
    public readonly paint = new Map<string, unknown>();
    public readonly listeners = new Map<string, ((event: object) => void)[]>();
    public shown: { features: { properties: { code: string } }[] } = { features: [] };
    /** The region, when the map opens: at zoom 2.5. */
    public readonly jumpTo = vi.fn();
    public readonly remove = vi.fn();
    public readonly updateImage = vi.fn();
    public readonly touchZoomRotate = { disableRotation: vi.fn() };
    public readonly keyboard = { disableRotation: vi.fn() };
    /** Sets out, as MapLibre does: it tells so, with what it was given to tell. It is there when a test says so. */
    public readonly easeTo = vi.fn((_to: { center: [number, number]; zoom: number }, told?: object) => this.fire('movestart', told));
    public readonly stop = vi.fn();
    public readonly redraw = vi.fn();
    public zoom = 3;
    public center = { lng: 0, lat: 52 };
    public constructor(
      public readonly options: {
        interactive: boolean;
        clickTolerance: number;
        doubleClickZoom: boolean;
        style: object;
        renderWorldCopies: boolean;
        locale: Record<string, string>;
        transformConstrain: (at: { lng: number; lat: number }, zoom: number) => { center: { lng: number; lat: number }; zoom: number };
      },
    ) {
      if (FakeMap.failing !== null) throw FakeMap.failing;
      FakeMap.last = this;
    }
    public on(type: string, listener: (event: object) => void) {
      this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
    }
    public fire(type: string, event: object = {}) {
      for (const listener of this.listeners.get(type) ?? []) listener(event);
    }
    public getZoom = () => this.zoom;
    public getCenter = () => this.center;
    public addImage = (id: string) => void this.images.add(id);
    public setFeatureState = ({ source, id }: { source: string; id: string }, state: { look?: string; shown?: boolean }) =>
      void this.states.set(`${source} ${id}`, state.look ?? state.shown);
    public setPaintProperty = (layer: string, name: string, value: unknown) => void this.paint.set(`${layer} ${name}`, value);
    public getSource = () => ({ setData: (data: FakeMap['shown']) => (this.shown = data) });
    /** Ten pixels a degree, with 0° in the middle of a frame 1000 wide. */
    public project = ([lng]: [number, number]) => ({ x: 500 + 10 * lng, y: 200 });
    /** Ten pixels a degree, from 0° and 20° N at (500, 200). */
    public unproject = ([x, y]: [number, number]) => ({ lng: (x - 500) / 10, lat: 20 - (y - 200) / 10 });
    public getContainer = () => ({ getBoundingClientRect: () => ({ left: 100, top: 200 }) });
    /** Where the map's pointer events land. */
    public readonly surface = Object.assign(document.createElement('div'), { getBoundingClientRect: () => ({ left: 100, top: 200 }) });
    public getCanvasContainer = () => this.surface;
    public readonly canvas = document.createElement('canvas');
    public getCanvas = () => this.canvas;
  }
  class FakeMarker {
    public static last: FakeMarker;
    public at: unknown = null;
    public on = false;
    public constructor(public readonly options: { element: HTMLElement }) {
      FakeMarker.last = this;
    }
    public setLngLat(at: unknown) {
      this.at = at;
      return this;
    }
    public addTo = () => ((this.on = true), this);
    public remove = () => ((this.on = false), this);
  }
  class FakeLngLat {
    public constructor(
      public readonly lng: number,
      public readonly lat: number,
    ) {}
    public static convert(at: [number, number] | { lng: number; lat: number }) {
      return Array.isArray(at) ? new FakeLngLat(...at) : new FakeLngLat(at.lng, at.lat);
    }
  }
  return { FakeMap, FakeMarker, FakeLngLat, GPUInitializationError, flagPicture: vi.fn() };
});
vi.mock('maplibre-gl', () => ({ Map: FakeMap, Marker: FakeMarker, LngLat: FakeLngLat, GPUInitializationError, setWorkerUrl: vi.fn() }));
vi.mock('../../src/presentation/map/maplibre/pictures', () => ({ PIXEL_RATIO: 2, hatch: () => 'hatch', flagPicture }));

const { MapLibreBoard } = await import('../../src/presentation/map/maplibre/MapLibreBoard');
const { SLIDE } = await import('../../src/presentation/map/taps');
const { worldSize, zoomOf } = await import('../../src/presentation/map/sizes');
const { NoWebGL } = await import('../../src/presentation/map/board');

const PALETTE = { sea: '#111', scenery: '#222', open: '#333', lit: '#444', 'lit-line': '#4a4', found: '#555', wrong: '#666', border: '#777', strong: '#888' };
const shapes = await loadShapes();
const onTap = vi.fn();
const onState = vi.fn();
const EUROPE = [-25, 34, 45, 71.5] as const;
const OCEANIA = [112, -48, 210, 16] as const;
/** A longitude on a map with these bounds: their middle is 0. */
const onMap = ([west, , east]: readonly [number, number, number, number], longitude: number) => longitude - (west + east) / 2;
/** What a map of Europe opens on in the made-up frame: as near as its 400 px of height let it be. */
const WHOLE = { center: [expect.closeTo(0), expect.closeTo(57.2, 1)], zoom: expect.closeTo(1.963) };
const boards: InstanceType<typeof MapLibreBoard>[] = [];
const boardOf = (motion: MapMotion = 'still', bounds: readonly [number, number, number, number] = EUROPE, frame: readonly string[] | null = null) => {
  const container = Object.defineProperties(document.createElement('div'), { clientWidth: { value: 1000 }, clientHeight: { value: 400, configurable: true } });
  const board = new MapLibreBoard({
    container,
    title: 'Map',
    shapes,
    countryOf,
    flagUrl,
    bounds,
    motion,
    frame,
    palette: PALETTE,
    onTap,
    onState,
  });
  boards.push(board);
  return { board, container, map: FakeMap.last };
};
const flagsLaid = (map: InstanceType<typeof FakeMap>) => map.shown.features.map((feature) => feature.properties.code);
/** The flags there are to see: one that is laid out may still be hidden. */
const flagsShown = (map: InstanceType<typeof FakeMap>) => flagsLaid(map).filter((code) => map.states.get(`flags ${code}`) === true);
/** Where a place on the map is on the page (`FakeMap.unproject`). */
const onPage = (lng: number, lat: number) => ({ clientX: 100 + 500 + 10 * lng, clientY: 200 + 200 - 10 * (lat - 20) });
const pointer = (type: string, id: number, { clientX, clientY }: { clientX: number; clientY: number }, pointerType = 'mouse') =>
  new PointerEvent(type, { pointerId: id, clientX, clientY, button: 0, bubbles: true, pointerType });
/** A finger down at a place on the map and up `slide` pixels to the right of it. */
const tap = (map: InstanceType<typeof FakeMap>, lng: number, lat: number, slide = 0) => {
  const at = onPage(lng, lat);
  map.surface.dispatchEvent(pointer('pointerdown', 1, at));
  window.dispatchEvent(pointer('pointermove', 1, { ...at, clientX: at.clientX + slide }));
  window.dispatchEvent(pointer('pointerup', 1, { ...at, clientX: at.clientX + slide }));
};

beforeEach(() => void flagPicture.mockResolvedValue('picture'));
afterEach(() => {
  for (const board of boards.splice(0)) board.remove();
  FakeMap.failing = null;
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('the map', () => {
  it('shows one world, and stays on it', () => {
    const { map } = boardOf('free');
    const { renderWorldCopies, transformConstrain } = map.options;
    expect(renderWorldCopies).toBe(false);
    expect(transformConstrain({ lng: 170, lat: 50 }, 3).center.lng).toBeLessThan(170);
    expect(transformConstrain({ lng: 10, lat: 50 }, 5)).toMatchObject({ center: { lng: expect.closeTo(10) }, zoom: 5 });
    expect([transformConstrain({ lng: 0, lat: 0 }, 1).zoom, transformConstrain({ lng: 0, lat: 0 }, 20).zoom]).toEqual([WHOLE.zoom, 8]);
  });

  it('opens on the region, and fits it again when the screen turns, keeping the player’s zoom once they have moved', () => {
    const { map } = boardOf('free');
    expect(map.jumpTo).toHaveBeenLastCalledWith(WHOLE);
    map.fire('movestart');
    map.fire('resize');
    expect(map.jumpTo).toHaveBeenLastCalledWith(WHOLE);
    map.fire('movestart', { originalEvent: {} });
    map.zoom = 5;
    map.fire('resize');
    expect(map.jumpTo).toHaveBeenLastCalledWith({ zoom: 5 });
    map.zoom = 1;
    map.fire('resize');
    expect(map.jumpTo).toHaveBeenLastCalledWith({ zoom: WHOLE.zoom });
  });

  it('goes back to the region at a new question where it returns, once the player has moved, and stays put where it is free', () => {
    const returning = boardOf('returns');
    returning.board.ask();
    expect(returning.map.easeTo).not.toHaveBeenCalled();
    returning.map.fire('movestart', { originalEvent: {} });
    returning.board.ask();
    expect(returning.map.easeTo).toHaveBeenCalledExactlyOnceWith(WHOLE, expect.anything());
    returning.map.zoom = 5;
    returning.map.fire('resize');
    expect(returning.map.jumpTo).toHaveBeenLastCalledWith(WHOLE);
    const free = boardOf('free');
    free.map.fire('movestart', { originalEvent: {} });
    free.board.ask();
    expect(free.map.easeTo).not.toHaveBeenCalled();
  });

  it('may be panned over all it opened on, wider than the region on a wide screen', () => {
    const { transformConstrain } = boardOf('free').map.options;
    // It opened on 180 degrees, and the region is 70.
    expect(transformConstrain({ lng: 55, lat: 52.75 }, 3.5).center.lng).toBeCloseTo(55);
    expect(transformConstrain({ lng: 80, lat: 52.75 }, 3.5).center.lng).toBeLessThan(60);
  });

  it('pans only once a finger has slid further than a tap may, and takes no double tap for a zoom', () => {
    for (const [motion, interactive] of [
      ['still', false],
      ['returns', true],
      ['free', true],
    ] as const) {
      const { options, surface } = boardOf(motion).map;
      expect(options).toMatchObject({ interactive, clickTolerance: SLIDE, doubleClickZoom: false });
      expect(surface.style.touchAction).toBe('none');
    }
  });

  it('is named for a screen reader as the question says', () => {
    const { board, map } = boardOf();
    expect(map.options).toMatchObject({ locale: { 'Map.Title': 'Map' } });
    board.setTitle('A map with Finland lit up');
    expect(map.canvas.getAttribute('aria-label')).toBe('A map with Finland lit up');
  });

  it('asks for nothing outside the app and needs no font', () => {
    expect(JSON.stringify(boardOf().map.options.style)).not.toMatch(/https?:|glyphs|text-field/);
  });

  it('says what a tap meant, by what can be tapped just then', () => {
    const { board, map } = boardOf();
    map.fire('style.load');
    board.setLooks(new Map([['SE', 'open']]));
    tap(map, onMap(EUROPE, 15), 60);
    tap(map, onMap(EUROPE, -60), 60);
    tap(map, onMap(EUROPE, 15) + 360, 60);
    expect(onTap.mock.calls).toEqual([['SE'], [null], [null]]);
  });

  it('takes a finger that slid a little for a tap where it came down, as `Taps` says', () => {
    const { board, map } = boardOf('free');
    map.fire('style.load');
    board.setLooks(new Map([['SE', 'open']]));
    tap(map, onMap(EUROPE, 15), 60, SLIDE);
    expect(onTap.mock.calls).toEqual([['SE']]);
  });

  it('hears no finger once the map is gone', () => {
    const { board, map } = boardOf('free');
    map.fire('style.load');
    board.remove();
    tap(map, onMap(EUROPE, 15), 60);
    expect(onTap).not.toHaveBeenCalled();
  });

  it('knows a country on either side of 180°', () => {
    const { board, map } = boardOf('free', OCEANIA);
    map.fire('style.load');
    board.setLooks(
      new Map([
        ['FJ', 'open'],
        ['WS', 'open'],
      ]),
    );
    for (const code of ['FJ', 'WS']) {
      const [longitude, latitude] = countryOf(code).center;
      tap(map, onMap(OCEANIA, longitude < 0 ? longitude + 360 : longitude), latitude);
    }
    expect(onTap.mock.calls).toEqual([['FJ'], ['WS']]);
  });

  it('tells where a country is on the page, past 180° too', () => {
    const { board } = boardOf('free', OCEANIA);
    const at = (longitude: number) => 100 + 500 + 10 * onMap(OCEANIA, longitude);
    expect(board.positionOf('AU')).toMatchObject({ x: expect.closeTo(at(countryOf('AU').center[0])), y: 400 });
    expect(board.positionOf('TO').x).toBeCloseTo(at(360 + countryOf('TO').center[0]));
  });

  it('moves to what the player is to look at when it is outside the frame, once', () => {
    const { board, map } = boardOf('free');
    map.fire('style.load');
    board.setLooks(new Map([['SE', 'hint']]));
    expect(map.easeTo).not.toHaveBeenCalled();
    const outside = new Map([
      ['SE', 'open'],
      ['JP', 'lit'],
    ] as const);
    board.setLooks(outside);
    board.setLooks(new Map(outside));
    expect(map.easeTo).toHaveBeenCalledOnce();
    expect(map.easeTo).toHaveBeenCalledWith(
      { center: [expect.closeTo(onMap(EUROPE, countryOf('JP').center[0])), countryOf('JP').center[1]] },
      expect.anything(),
    );
  });

  it('goes on to it where the map’s own size changes on the way, and is moved nowhere by that otherwise', () => {
    const { board, map } = boardOf('free');
    map.fire('style.load');
    map.fire('movestart', { originalEvent: {} });
    board.setLooks(new Map([['JP', 'hint']]));
    map.fire('resize');
    expect(map.easeTo).toHaveBeenCalledTimes(2);
    expect(map.easeTo.mock.calls[1]).toEqual(map.easeTo.mock.calls[0]);
    // There.
    map.fire('moveend');
    map.fire('resize');
    expect(map.easeTo).toHaveBeenCalledTimes(2);
  });

  it('stays with the player’s own pan, which the map glides on from, where its size changes meanwhile', () => {
    const { board, map } = boardOf('free');
    map.fire('style.load');
    board.setLooks(new Map([['JP', 'hint']]));
    // Takes over from the board's move, or comes after it.
    for (const ended of [false, true]) {
      if (ended) map.fire('moveend');
      map.fire('movestart', { originalEvent: {} });
      map.fire('resize');
      expect(map.easeTo).toHaveBeenCalledOnce();
    }
  });

  it('keeps from MapLibre the mouse press a browser makes up after a finger’s tap, which would stop the map, and no mouse’s own', () => {
    const { container, map } = boardOf('free');
    // Where MapLibre listens.
    container.append(map.surface);
    const heard = vi.fn();
    map.surface.addEventListener('mousedown', heard);
    const press = (pointerType: string) => {
      map.surface.dispatchEvent(pointer('pointerdown', 1, onPage(0, 50), pointerType));
      window.dispatchEvent(pointer('pointerup', 1, onPage(0, 50), pointerType));
      map.surface.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    };
    press('touch');
    expect(heard).not.toHaveBeenCalled();
    press('mouse');
    expect(heard).toHaveBeenCalledOnce();
  });

  it('stands still where the game says so', () => {
    const { board, map } = boardOf();
    map.fire('style.load');
    board.setLooks(new Map([['JP', 'hint']]));
    expect(map.easeTo).not.toHaveBeenCalled();
  });
});

describe('how far it has come', () => {
  it('is drawn once its countries have settled on the screen as they were set', () => {
    const { board, map } = boardOf();
    board.setLooks(new Map([['SE', 'lit']]));
    map.fire('idle');
    expect(onState).not.toHaveBeenCalled();
    map.fire('style.load');
    expect(map.states.get('countries SE')).toBe('lit');
    map.fire('idle');
    map.fire('idle');
    expect(onState.mock.calls).toEqual([['drawn']]);
  });

  it('says once that it broke, as where its worker didn’t load, and nothing after', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { map } = boardOf();
    const broken = new Error('Worker failed to load');
    map.fire('error', { error: broken });
    map.fire('error', { error: broken });
    map.fire('style.load');
    map.fire('idle');
    expect(onState.mock.calls).toEqual([['failed']]);
    expect(error).toHaveBeenCalledWith(broken);
  });

  it('stays on the screen once it is drawn, and only writes down what breaks after', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { map } = boardOf();
    map.fire('style.load');
    map.fire('idle');
    const lost = new Error('Could not load image');
    map.fire('error', { error: lost });
    expect(onState.mock.calls).toEqual([['drawn']]);
    expect(error).toHaveBeenCalledWith(lost);
  });

  it('can’t be built where the device has no WebGL 2, and passes on any other failure as it was', () => {
    FakeMap.failing = new GPUInitializationError('Failed to initialize WebGL');
    expect(() => boardOf()).toThrow(NoWebGL);
    const bug = new TypeError('A bug');
    FakeMap.failing = bug;
    expect(() => boardOf()).toThrow(bug);
  });
});

describe('the looks', () => {
  it('wait for the style, and then give every country its own', () => {
    const { board, map } = boardOf();
    board.setLooks(new Map([['SE', 'lit']]));
    expect(map.states.size).toBe(0);
    map.fire('style.load');
    expect(map.states.get('countries SE')).toBe('lit');
    expect(map.states.get('countries NO')).not.toBe('lit');
  });

  it('put a found country’s flag on it once it is drawn, and leave out one that can’t be', async () => {
    flagPicture.mockImplementation((url: string) => (url === flagUrl('NO') ? Promise.reject(new Error('no picture')) : Promise.resolve('picture')));
    const { board, map } = boardOf();
    map.fire('style.load');
    board.setLooks(
      new Map([
        ['SE', 'found'],
        ['NO', 'found'],
        ['DK', 'open'],
      ]),
    );
    expect(flagsShown(map)).toEqual([]);
    await vi.waitFor(() => expect(flagsShown(map)).toEqual(['SE']));
    board.setLooks(new Map([['SE', 'open']]));
    expect(flagsShown(map)).toEqual([]);
  });

  it('ring the country that is pointed out', () => {
    const { board, map } = boardOf();
    map.fire('style.load');
    board.setLooks(new Map([['FI', 'hint']]));
    expect(FakeMarker.last).toMatchObject({ on: true, at: [onMap(EUROPE, countryOf('FI').center[0]), countryOf('FI').center[1]] });
    board.setLooks(new Map());
    expect(FakeMarker.last.on).toBe(false);
  });

  it('are repainted when the device goes dark', () => {
    const { board, map } = boardOf();
    board.setPalette({ ...PALETTE, sea: '#000' });
    expect(map.paint.size).toBe(0);
    map.fire('style.load');
    board.setPalette({ ...PALETTE, sea: '#001' });
    expect(map.paint.get('sea background-color')).toBe('#001');
    expect(map.updateImage).toHaveBeenCalledOnce();
  });

  it('draw nothing more once the map is gone', async () => {
    const { board, map } = boardOf();
    map.fire('style.load');
    board.setLooks(new Map([['SE', 'found']]));
    const before = new Set(map.images);
    board.remove();
    await new Promise((resolve) => setTimeout(resolve));
    expect(map.remove).toHaveBeenCalledOnce();
    expect(map.images).toEqual(before);
  });
});

describe('a country near the edge that may be pointed out', () => {
  const opened = (ringed: readonly string[]) => {
    const container = Object.defineProperties(document.createElement('div'), { clientWidth: { value: 692 }, clientHeight: { value: 190 } });
    const palette = PALETTE;
    boards.push(new MapLibreBoard({ container, title: 'Map', shapes, countryOf, flagUrl, bounds: EUROPE, ringed, motion: 'free', palette, onTap, onState }));
    const { center, zoom } = FakeMap.last.jumpTo.mock.lastCall![0] as { center: [number, number]; zoom: number };
    /** How far a country's middle is from the map's foot, in pixels. */
    const overFoot = (code: string) => 95 - (toPlane(0, countryOf(code).center[1]).y - toPlane(...center).y) * worldSize(zoom);
    return { zoom, overFoot };
  };

  it('has room for its ring, as Cyprus’s on the low map of a phone held sideways', () => {
    expect(opened([]).overFoot('CY')).toBeLessThan(25);
    const { zoom, overFoot } = opened(['SE', 'CY']);
    expect(overFoot('CY')).toBeCloseTo(36);
    expect(opened([]).zoom - zoom).toBeLessThan(0.2);
  });
});

describe('a trip', () => {
  const WORLD = [-170, -56, 190, 78] as const;
  /** A trip from Sweden to Norway, both in the frame of the made-up map. */
  const begin = () => {
    const game = boardOf('returns', WORLD, ['SE', 'NO']);
    game.map.fire('style.load');
    return { ...game, container: (game.board as unknown as { options: { container: HTMLElement } }).options.container };
  };
  const dot = (container: HTMLElement) => {
    const circle = container.querySelector('.map-traveler-dot')!;
    return { x: Number(circle.getAttribute('cx')), y: Number(circle.getAttribute('cy')), r: Number(circle.getAttribute('r')) };
  };
  const planted = (map: InstanceType<typeof FakeMap>) =>
    Object.fromEntries(map.shown.features.map(({ properties }) => [properties.code, (properties as unknown as { side: string }).side]));
  const trail = (container: HTMLElement) => container.querySelector('.map-trail')!.getAttribute('d');
  const xOf = (code: string) => 500 + 10 * onMap(WORLD, countryOf(code).middle[0]);

  afterEach(() => vi.useRealTimers());

  it('opens on its countries, and no further in than shows where they are', () => {
    const { map } = begin();
    const { center, zoom } = map.jumpTo.mock.lastCall![0] as { center: [number, number]; zoom: number };
    for (const code of ['SE', 'NO']) {
      const pixels = ((onMap(WORLD, countryOf(code).center[0]) - center[0]) / 360) * worldSize(zoom);
      expect(Math.abs(pixels)).toBeLessThan(500 - 36);
    }
    expect(zoom).toBeLessThan(5);
  });

  it('stands still for a new ask whose countries are in view, and near enough, and moves for one whose aren’t', () => {
    const { board, map } = begin();
    map.zoom = 4;
    board.ask(['SE', 'DK']);
    expect(map.easeTo).not.toHaveBeenCalled();
    board.ask(['SE', 'JP']);
    expect(map.easeTo).toHaveBeenCalledOnce();
    map.zoom = 1;
    board.ask(['SE', 'DK']);
    expect(map.easeTo).toHaveBeenCalledTimes(2);
    map.zoom = 4;
    map.fire('movestart', { originalEvent: {} });
    board.ask(['SE', 'DK']);
    expect(map.easeTo).toHaveBeenCalledTimes(3);
    expect(map.easeTo).toHaveBeenLastCalledWith({ center: expect.anything(), zoom: expect.closeTo(2.96), duration: expect.any(Number) }, expect.anything());
  });

  it('moves for a new ask whose countries would be less than a finger apart, though they are in view and hardly nearer where it goes', () => {
    const { board, map } = begin();
    const apart = (one: string, other: string) => {
      const [a, b] = [one, other].map((code) => toPlane(...countryOf(code).center));
      return Math.hypot(a!.x - b!.x, a!.y - b!.y) * worldSize(map.zoom);
    };
    map.zoom = 1;
    board.ask(['SE', 'BE', 'DE']);
    const there = map.easeTo.mock.lastCall![0].zoom;
    map.easeTo.mockClear();
    map.zoom = there;
    board.ask(['SE', 'BE', 'DE']);
    expect(map.easeTo).not.toHaveBeenCalled();
    map.zoom = there - 0.5;
    expect(apart('BE', 'DE')).toBeLessThan(56);
    board.ask(['SE', 'BE', 'DE']);
    expect(map.easeTo).toHaveBeenCalledOnce();
    // Far from each other, they can be pressed from there as well.
    map.easeTo.mockClear();
    board.ask(['SE', 'DK', 'IT']);
    expect(apart('DK', 'IT')).toBeGreaterThan(56);
    expect(map.easeTo).not.toHaveBeenCalled();
  });

  it('takes an ask while the map has no size, and is where that has it once it gets one', () => {
    const { board, map, container } = begin();
    map.fire('movestart', { originalEvent: {} });
    map.easeTo.mockImplementation(({ center }) => {
      if (center.some(Number.isNaN)) throw new Error('Invalid LngLat object: (NaN, NaN)');
    });
    let height = 0;
    Object.defineProperty(container, 'clientHeight', { get: () => height });
    map.fire('resize');
    board.ask(['SE', 'JP']);
    board.setLooks(new Map([['JP', 'lit']]));
    board.setTraveler({ at: 'SE', from: null, flightMs: null });
    board.setTraveler({ at: 'JP', from: 'SE', flightMs: null });
    board.ask(['JP', 'KR']);
    expect(map.easeTo).not.toHaveBeenCalled();
    map.jumpTo.mockClear();
    height = 400;
    map.fire('resize');
    const { center } = map.jumpTo.mock.lastCall![0] as { center: [number, number] };
    const [japan, korea] = ['JP', 'KR'].map((code) => onMap(WORLD, countryOf(code).center[0]));
    expect(center[0]).toBeGreaterThan(korea!);
    expect(center[0]).toBeLessThan(japan!);
  });

  it('leaves the map to the ask where the country lit up is out of view, and rings one drawn smaller than a finger', () => {
    const { board, map } = begin();
    board.ask(['SE', 'JP']);
    map.easeTo.mockClear();
    board.setLooks(new Map([['SG', 'lit']]));
    expect(map.easeTo).not.toHaveBeenCalled();
    expect(FakeMarker.last.on).toBe(true);
    board.setLooks(new Map([['RU', 'lit']]));
    expect(FakeMarker.last.on).toBe(false);
    board.setLooks(
      new Map([
        ['SG', 'lit'],
        ['RU', 'lit'],
      ]),
    );
    expect(FakeMarker.last.on).toBe(false);
  });

  it('shows the flag of a wrong one, in its middle', async () => {
    const { board, map } = begin();
    board.setFlagged(['NO']);
    board.setLooks(new Map([['NO', 'wrong']]));
    await vi.waitFor(() => expect(flagsShown(map)).toEqual(['NO']));
    expect(planted(map)).toEqual({ NO: '' });
    board.setFlagged([]);
    expect(flagsShown(map)).toEqual([]);
  });

  it('shows the flag of the last wrong one on top, and where the dot and its flag leave it in sight', async () => {
    const { board, map } = boardOf('returns');
    map.fire('style.load');
    map.zoom = 2;
    const onTop = () => map.shown.features.flatMap(({ properties }) => ((properties as unknown as { pressed: boolean }).pressed ? [properties.code] : []));
    board.setTraveler({ at: 'XK', from: null, flightMs: null });
    board.setLooks(new Map([['XK', 'found']]));
    board.setFlagged(['NO', 'AL']);
    await vi.waitFor(() => expect(planted(map)).toEqual({ NO: '', AL: 'under', XK: 'over' }));
    expect(onTop()).toEqual(['AL']);
    board.setFlagged(['NO', 'AL', 'ES']);
    await vi.waitFor(() => expect(planted(map)).toEqual({ NO: '', AL: '', ES: '', XK: 'over' }));
    expect(onTop()).toEqual(['ES']);
  });

  it('puts the traveler in its country’s middle, and lets it follow the map', () => {
    const { board, map, container } = begin();
    board.setTraveler({ at: 'SE', from: null, flightMs: null });
    expect(dot(container)).toMatchObject({ x: expect.closeTo(xOf('SE')), y: expect.closeTo(map.project([0, countryOf('SE').middle[1]]).y) });
    expect(trail(container)).toBe('');
    map.project = () => ({ x: 7, y: 9 });
    map.fire('move');
    expect(dot(container).x).toBe(7);
    map.project = () => ({ x: 8, y: 9 });
    map.fire('resize');
    expect(dot(container).x).toBe(8);
    board.remove();
    expect(container.querySelector('.map-traveler')).toBeNull();
  });

  it('plants the flags of where the traveler stands and came from clear of its dot, and no other', async () => {
    const { board, map } = begin();
    board.setTraveler({ at: 'NO', from: 'SE', flightMs: null });
    board.setLooks(
      new Map([
        ['NO', 'found'],
        ['SE', 'found'],
        ['DK', 'found'],
      ]),
    );
    await vi.waitFor(() => expect(planted(map)).toEqual({ NO: 'over', SE: 'over', DK: '' }));
  });

  it('lays the flag of where it flies to there on the way, hidden, so that it only has to show as it lands', async () => {
    const { board, map } = begin();
    board.setTraveler({ at: 'SE', from: null, flightMs: null });
    expect(flagPicture).not.toHaveBeenCalled();
    board.setLooks(new Map([['NO', 'lit']]));
    board.setTraveler({ at: 'NO', from: 'SE', flightMs: 1000 });
    await vi.waitFor(() => expect(flagsLaid(map)).toEqual(['NO']));
    expect(flagsShown(map)).toEqual([]);
    const laid = JSON.stringify(map.shown);
    board.setLooks(new Map([['NO', 'found']]));
    expect(flagsShown(map)).toEqual(['NO']);
    // Where it was laid is where it stands: the map has nothing to lay out anew.
    expect(JSON.stringify(map.shown)).toBe(laid);
    expect(flagPicture).toHaveBeenCalledOnce();
  });

  it('flies it over the map with a line behind it, larger on the way, and lands it in time', () => {
    vi.useFakeTimers();
    const { board, map, container } = begin();
    board.setTraveler({ at: 'SE', from: null, flightMs: null });
    const { r } = dot(container);
    board.setTraveler({ at: 'NO', from: 'SE', flightMs: 1000 });
    vi.advanceTimersByTime(500);
    expect(dot(container).x).toBeLessThan(xOf('SE'));
    expect(dot(container).x).toBeGreaterThan(xOf('NO'));
    expect(dot(container).r).toBeGreaterThan(r);
    expect(trail(container)).toMatch(/^M\S+ \S+Q/);
    // The same again flies on.
    board.setTraveler({ at: 'NO', from: 'SE', flightMs: 1000 });
    vi.advanceTimersByTime(600);
    expect(dot(container)).toEqual({ x: expect.closeTo(xOf('NO')), y: expect.any(Number), r: expect.closeTo(r) });
    expect(vi.getTimerCount()).toBe(0);
    expect(map.easeTo).not.toHaveBeenCalled();
  });

  it('puts it down at once where the flight is cut short', () => {
    vi.useFakeTimers();
    const { board, container } = begin();
    board.setTraveler({ at: 'NO', from: 'SE', flightMs: 1000 });
    vi.advanceTimersByTime(300);
    board.setTraveler({ at: 'NO', from: 'SE', flightMs: null });
    expect(dot(container).x).toBeCloseTo(xOf('NO'));
    expect(vi.getTimerCount()).toBe(0);
  });

  describe('whose flight goes out of view', () => {
    /** Close in on Denmark, as the player has it: Norway's middle is north of the frame. */
    const closeIn = (motion: MapMotion = 'returns') => {
      vi.useFakeTimers();
      const game = boardOf(motion, WORLD, motion === 'free' ? null : ['DK', 'NO']);
      game.map.fire('style.load');
      const { map, board } = game;
      map.jumpTo.mockImplementation(({ center, zoom }: { center?: [number, number]; zoom: number }) => {
        map.zoom = zoom;
        if (center !== undefined) map.center = { lng: center[0], lat: center[1] };
      });
      map.zoom = 5;
      map.center = { lng: onMap(WORLD, 10), lat: 56 };
      board.setTraveler({ at: 'DK', from: null, flightMs: null });
      map.jumpTo.mockClear();
      return game;
    };

    it('zooms out with it and is there before it lands, drawn with the dot, and stays there', () => {
      const { board, map } = closeIn();
      board.setTraveler({ at: 'NO', from: 'DK', flightMs: 1000 });
      vi.advanceTimersByTime(300);
      const halfWay = map.zoom;
      expect(halfWay).toBeLessThan(5);
      vi.advanceTimersByTime(330);
      const there = map.zoom;
      expect(there).toBeLessThan(halfWay);
      const moves = map.jumpTo.mock.calls.length;
      expect(map.redraw).toHaveBeenCalledTimes(moves);
      vi.advanceTimersByTime(500);
      board.setTraveler({ at: 'NO', from: 'DK', flightMs: null });
      expect([map.jumpTo.mock.calls.length, map.easeTo.mock.calls.length]).toEqual([moves, 0]);
      // The question's line may change the map's height by a hair as it lands.
      map.fire('resize');
      expect(map.zoom).toBe(there);
    });

    it('is there at once where the flight is cut short, or there is none', () => {
      const flying = closeIn();
      flying.board.setTraveler({ at: 'NO', from: 'DK', flightMs: 1000 });
      vi.advanceTimersByTime(100);
      flying.board.setTraveler({ at: 'NO', from: 'DK', flightMs: null });
      const there = flying.map.zoom;
      const still = closeIn();
      still.board.setTraveler({ at: 'NO', from: 'DK', flightMs: null });
      expect(still.map.jumpTo).toHaveBeenCalledOnce();
      expect(still.map.zoom).toBeCloseTo(there);
      expect(there).toBeLessThan(5);
    });

    it('leaves the map to the player’s fingers', () => {
      const { board, map } = closeIn();
      board.setTraveler({ at: 'NO', from: 'DK', flightMs: 1000 });
      vi.advanceTimersByTime(100);
      map.fire('movestart', { originalEvent: {} });
      map.jumpTo.mockClear();
      vi.advanceTimersByTime(1000);
      expect(map.jumpTo).not.toHaveBeenCalled();
    });

    it('goes back to the region for the next question where it returns, and stays where it is free', () => {
      for (const [motion, moves] of [
        ['returns', 1],
        ['free', 0],
      ] as const) {
        const { board, map } = closeIn(motion);
        board.setTraveler({ at: 'NO', from: 'DK', flightMs: null });
        board.ask();
        expect(map.easeTo, motion).toHaveBeenCalledTimes(moves);
      }
    });
  });

  it('has the traveler on the map it goes to, unless that would bring the countries to press too near each other', () => {
    const { board, map } = begin();
    // Norway's middle is far north of where its flag sits in other games.
    map.zoom = 1;
    const onPlane = (code: string) => toPlane(onMap(WORLD, countryOf(code).center[0]), countryOf(code).center[1]);
    /** As near as the countries alone let the map be. */
    const nearFor = (...codes: string[]) => zoomOf(fitOn({ width: 1000, height: 400 }, frameOf(['NO', ...codes].map(onPlane)), codes.map(onPlane)).world);
    board.setTraveler({ at: 'NO', from: null, flightMs: null });
    const zoomFor = (frame: readonly string[]): number => {
      board.ask(frame);
      return map.easeTo.mock.lastCall![0].zoom;
    };
    // Where a trip starts there is only the dot; where it has landed, its flag too.
    const dotAlone = zoomFor(['NO', 'DE', 'IT']);
    expect(dotAlone).toBeLessThan(nearFor('DE', 'IT'));
    board.setLooks(new Map([['NO', 'found']]));
    expect(zoomFor(['NO', 'DE', 'IT'])).toBeLessThan(dotAlone);
    expect(zoomFor(['NO', 'BE', 'LU'])).toBeCloseTo(nearFor('BE', 'LU'));
  });
});

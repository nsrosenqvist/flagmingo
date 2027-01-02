import type { ShapeCollection } from '@flags/countries';
import type { MapMotion } from '@flags/domain';
import type { CountryLook } from './looks';
import type { Palette } from './palette';

/** `[west, south, east, north]` */
export type Bounds = readonly [number, number, number, number];

/** What the map needs to know about a country besides its shape. */
export interface BoardCountry {
  /** Where its flag and its ring go: the roomiest place on its main land. */
  readonly center: readonly [number, number];
  /** Where a traveler stands in it: the middle of its main land. */
  readonly middle: readonly [number, number];
  readonly flagRatio: number;
  readonly flagIsRectangle: boolean;
}

export interface BoardOptions {
  readonly container: HTMLElement;
  /** The map's accessible name. */
  readonly title: string;
  readonly shapes: ShapeCollection;
  readonly countryOf: (code: string) => BoardCountry;
  readonly flagUrl: (code: string) => string;
  /** What to show. East may be past 180. */
  readonly bounds: Bounds;
  /** The countries a game may point out, where it keeps room at the map's edge for the ring round each. */
  readonly ringed?: readonly string[];
  /** How it moves (`MapMotion`). Still, it stands still under any gesture, and still taps. */
  readonly motion: MapMotion;
  /** The countries to open on, where the game follows a trip: as `ask`'s. */
  readonly frame?: readonly string[] | null;
  /** Where the traveler is as the map opens, where the game has one: its dot comes with `setTraveler`. */
  readonly traveler?: Traveler | null;
  readonly palette: Palette;
  readonly onTap: (code: string | null) => void;
  /** How far it has come: once, `drawn` or `failed`, whichever comes first. */
  readonly onState: (state: BoardState) => void;
}

/**
 * `drawn`: its countries are on the screen as they were set. `failed`: it broke after it was built and before it was drawn, as when its
 * worker didn't load. What breaks once it is drawn leaves the map on the screen, and isn't told.
 */
export type BoardState = 'drawn' | 'failed';

/** What building a board throws where the device can't draw a map: it couldn't create a WebGL 2 context. */
export class NoWebGL extends Error {
  public override readonly name = 'NoWebGL';
}

/**
 * The one who travels, a red dot on the map: where it is, or is going, and where it came from, a line behind it. It flies there in
 * `flightMs`, and is there where that is null.
 */
export interface Traveler {
  readonly at: string;
  readonly from: string | null;
  readonly flightMs: number | null;
}

/**
 * The map the quiz draws its countries on, in its container (`maplibre/MapLibreBoard.ts`). Building one throws `NoWebGL` where the
 * device can't draw it; it tells `onState` when it is drawn. Tests use `test/support/fakeBoard.ts`.
 */
export interface Board {
  /** How each country looks: lit up, found, wrong, pointed out. One without a look is land that doesn't respond. */
  setLooks(looks: ReadonlyMap<string, CountryLook>): void;
  /** The countries that show their flag though they aren't found. A found one always does. */
  setFlagged(codes: readonly string[]): void;
  /** Where the traveler is. Both ends of a flight are brought into view, and the flag of a country it stands in is planted over it. */
  setTraveler(traveler: Traveler): void;
  /** What a screen reader calls the map. */
  setTitle(title: string): void;
  /** The device went dark or light. */
  setPalette(palette: Palette): void;
  /** Where a country's center is on the page. */
  positionOf(code: string): { x: number; y: number };
  /** A new question: a map that returns goes back to the whole region, or to where `frame`'s countries are all in view. */
  ask(frame?: readonly string[] | null): void;
  /** Takes the map away. */
  remove(): void;
}

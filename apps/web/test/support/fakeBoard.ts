import { vi } from 'vitest';
import type { Board, BoardOptions } from '../../src/presentation/map/board';
import type { CountryLook } from '../../src/presentation/map/looks';

/**
 * A map that draws nothing and writes down what it was told. A test puts it in MapLibreBoard's place:
 * `vi.mock('…/maplibre/MapLibreBoard', async () => ({ MapLibreBoard: (await import('…/support/fakeBoard')).FakeBoard }))`.
 */
export class FakeBoard implements Board {
  private static built: FakeBoard[] = [];
  /** What the next boards throw as they are built: `NoWebGL` where the device can't draw a map. */
  public static failing: Error | null = null;
  /** The next boards wait for the test to `draw` them; else each is drawn as soon as it is built. */
  public static waits = false;

  /** The board built last. */
  public static get last(): FakeBoard {
    const last = FakeBoard.built.at(-1);
    if (last === undefined) throw new Error('No map was built');
    return last;
  }

  /** How many boards were built. */
  public static get count(): number {
    return FakeBoard.built.length;
  }

  /** Forgets the boards built, and lets the next ones build and draw as usual. */
  public static reset(): void {
    FakeBoard.built = [];
    FakeBoard.failing = null;
    FakeBoard.waits = false;
  }

  public looks: ReadonlyMap<string, CountryLook> = new Map();
  public title: string;
  public readonly setLooks = vi.fn((looks: ReadonlyMap<string, CountryLook>) => void (this.looks = looks));
  public readonly setTitle = vi.fn((title: string) => void (this.title = title));
  public readonly setFlagged = vi.fn();
  public readonly setTraveler = vi.fn();
  public readonly setPalette = vi.fn();
  /** Every country is at (1, 2). */
  public readonly positionOf = vi.fn(() => ({ x: 1, y: 2 }));
  public readonly ask = vi.fn();
  public readonly remove = vi.fn();

  public constructor(public readonly options: BoardOptions) {
    if (FakeBoard.failing !== null) throw FakeBoard.failing;
    this.title = options.title;
    FakeBoard.built.push(this);
    // Not before its builder holds it: MapLibre draws later too.
    if (!FakeBoard.waits) queueMicrotask(() => this.draw());
  }

  /** Its countries are on the screen. */
  public draw(): void {
    this.options.onState('drawn');
  }

  /** It broke, as when MapLibre's worker didn't load. */
  public fail(): void {
    this.options.onState('failed');
  }
}

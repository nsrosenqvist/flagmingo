import type { Timer } from '@flags/app';
import { ref, type Ref } from 'vue';
import type { Page } from '../services';

/**
 * How far a map has come. `drawn`: its countries are on the screen. `missing`: it couldn't be downloaded, broke as it was drawn, or
 * didn't come in time, which another try may mend. `impossible`: the device has no WebGL 2.
 */
export type MapState = 'loading' | 'drawn' | 'missing' | 'impossible';

/** The map couldn't be drawn: it is missing or impossible, not still loading. */
export const cannotDraw = (state: MapState): boolean => state === 'missing' || state === 'impossible';

/** How long a try may take, while the app is in sight, before the player is offered another: a download or a drawing that stalled tells nothing. */
export const STALLED_AFTER_MS = 20_000;
/** After this many failures only a new page brings the map: some browsers keep a download that failed as failed for as long as the page is open. */
const NEW_PAGE_AFTER = 2;

/** One try at bringing the map, as its host tells it. Once it has ended, or the map is gone, what it says is put away. */
export interface MapTry {
  /** Whether it is still the try that counts: the host builds nothing for one that isn't. */
  readonly isCurrent: boolean;
  drawn(): void;
  /** It broke: why, where nothing has said so yet. */
  failed(error?: unknown): void;
  /** The device can't draw a map at all. */
  impossible(): void;
}

/**
 * How a map comes to the screen, from its first try to the last: the tries, the time each may take, how often the map didn't come,
 * and whether another try loads the page again. The host (`QuizMap`) downloads and builds the map, and tells the try what happened.
 */
export class MapLoading {
  private readonly now = ref<MapState>('loading');
  /** The try that counts, while it waits for the map. */
  private current: { readonly putAway: () => void } | null = null;
  private failures = 0;
  private stopWaiting = (): void => undefined;
  private away = false;
  private gone = false;

  public constructor(private readonly services: { readonly timer: Timer; readonly page: Page }) {}

  public get state(): Readonly<Ref<MapState>> {
    return this.now;
  }

  /** A new try, which ends any before it. `putAway`: take away what this try built, if it fails. */
  public begin(putAway: () => void): MapTry {
    this.stopWaiting();
    const attempt = { putAway };
    this.current = attempt;
    this.now.value = 'loading';
    this.wait();
    const counts = (): boolean => this.current === attempt;
    return {
      get isCurrent() {
        return counts();
      },
      drawn: () => void (counts() && this.end('drawn')),
      failed: (error) => void (counts() && this.fail(error)),
      impossible: () => void (counts() && this.end('impossible')),
    };
  }

  /**
   * After `missing`, at the player's press: whether the host should try again as it is. After the second failure the page loads again
   * instead, where the site answers (`Page`); offline the map tries again as it is. A new page starts the round over, but it comes as a
   * round starts, so little is lost.
   */
  public async again(): Promise<boolean> {
    if (this.failures >= NEW_PAGE_AFTER) {
      this.now.value = 'loading';
      if (await this.services.page.reloadIfReachable()) return false;
    }
    return !this.gone;
  }

  /** The app went out of sight: a hidden page draws nothing, so the try's time stops. */
  public hide(): void {
    this.away = true;
    this.stopWaiting();
  }

  /** The app is seen again: the try that counts gets its full time again. */
  public show(): void {
    this.away = false;
    this.stopWaiting();
    this.wait();
  }

  /** The map left the screen: nothing it was waiting for counts. */
  public dispose(): void {
    this.gone = true;
    this.stopWaiting();
    this.current = null;
  }

  private wait(): void {
    if (this.current === null || this.away) return;
    this.stopWaiting = this.services.timer.after(STALLED_AFTER_MS, () => this.fail());
  }

  private end(state: MapState): void {
    this.stopWaiting();
    this.stopWaiting = () => undefined;
    this.current = null;
    this.now.value = state;
  }

  private fail(error?: unknown): void {
    if (error !== undefined) console.error(error);
    const { putAway } = this.current!;
    this.end('missing');
    this.failures++;
    putAway();
  }
}

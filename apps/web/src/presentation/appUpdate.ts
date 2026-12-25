import type { Ref } from 'vue';
import type { Screen } from './screenShown';

/** A newer version of the app, downloaded whole: the web app's offline copy (`ServiceWorkerUpdates`). The Android app has none. */
export interface AppUpdates {
  /** Calls `listener` once a newer version is there to take over: `atStart` when it was already waiting as the page loaded. */
  onReady(listener: (atStart: boolean) => void): void;
  /** The newer version takes over, and the page reloads into it: the address keeps the screen. */
  apply(): void;
  /** Asks the site whether there is a newer version. Offline, nothing happens. */
  check(): void;
}

/** When a newer version could take over: as the page starts, as it goes out of sight, or while it is in sight. */
export type UpdateMoment = 'start' | 'hidden' | 'shown';

/**
 * Whether a newer version may take over now, on the screen shown (`screenOf`). Never while a game is open, which a reload would start
 * over; and never in the player's sight but at the start, before they have done anything: the app is quietly the new one the next time it
 * is opened or looked at.
 */
export const mayTakeOver = (screen: Screen, moment: UpdateMoment): boolean => screen.name !== 'play' && moment !== 'shown';

/** The page's visibility: `document`'s. */
export interface PageVisibility {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

/**
 * Lets a newer version take over when `mayTakeOver` says it may, and asks for one each time the page comes back in sight. Returns what
 * stops it listening to the page.
 */
export function updateQuietly(updates: AppUpdates, screen: Readonly<Ref<Screen>>, page: PageVisibility): () => void {
  let isReady = false;
  const tryNow = (moment: UpdateMoment): void => {
    if (!isReady || !mayTakeOver(screen.value, moment)) return;
    isReady = false;
    updates.apply();
  };
  updates.onReady((atStart) => {
    isReady = true;
    tryNow(atStart ? 'start' : page.hidden ? 'hidden' : 'shown');
  });
  const onVisibility = (): void => {
    if (page.hidden) tryNow('hidden');
    else updates.check();
  };
  page.addEventListener('visibilitychange', onVisibility);
  return () => page.removeEventListener('visibilitychange', onVisibility);
}

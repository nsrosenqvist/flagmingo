import { isAndroidApp } from './isAndroidApp';

declare global {
  interface Window {
    /**
     * The phone's Back, called by `MainActivity.kt` with the time it waits for the answer until (ms since 1970): whether something
     * closed. With nothing left to close the app goes to the background, and so it does when the page answers late, having done nothing.
     */
    flagsBack?: (answerBy: number) => boolean;
  }
}

/**
 * Lets the phone's Back close what opened last. A page too busy to answer in time leaves things as they are: the app has gone to the
 * background by then, and nothing moves behind the player's back. A browser's Back needs nothing: it is the history itself.
 */
export function answerAndroidBack(goBack: () => boolean, now: () => number = Date.now): void {
  if (isAndroidApp()) window.flagsBack = (answerBy) => now() <= answerBy && goBack();
}

import type { Timer } from '@flags/app';
import type { Page } from '../presentation/services';

/** What the page needs of the window: its own address, a reload, and a fetch. */
export interface PageWindow {
  fetch(url: string, init: { cache: 'no-store'; signal: AbortSignal }): Promise<{ ok: boolean; text(): Promise<string> }>;
  readonly location: { readonly href: string; reload(): void };
}

/** How long the site has to answer before it counts as out of reach: a connection that takes the request and never answers. */
export const ANSWERS_WITHIN_MS = 5_000;

/**
 * The one place the game loads its page again to recover (the map's second "Try again", a chunk a release took away). It asks the site
 * for the page first, past every cache, and reloads only if the site answers, within `ANSWERS_WITHIN_MS`: offline, a reload would swap
 * the game for the browser's error page. The Android app serves its pages from its own assets at `https://localhost`, so there the page
 * always answers.
 */
export class BrowserPage implements Page {
  public constructor(
    private readonly window: PageWindow,
    private readonly timer: Timer,
  ) {}

  public reloadIfReachable(): Promise<boolean> {
    return this.reloadIf(() => true);
  }

  /** Loads the page again if the site answers and `wanted` says yes to the page it serves now. Whether it is loading again. */
  public async reloadIf(wanted: (served: string) => boolean): Promise<boolean> {
    const served = await this.served();
    if (served === null || !wanted(served)) return false;
    this.window.location.reload();
    return true;
  }

  /** The page the site serves at this address now, or `null` where it can't be reached, answers with an error, or takes too long. */
  private async served(): Promise<string | null> {
    const asking = new AbortController();
    let stopWaiting = (): void => undefined;
    const late = new Promise<null>((resolve) => {
      stopWaiting = this.timer.after(ANSWERS_WITHIN_MS, () => {
        asking.abort();
        resolve(null);
      });
    });
    const answer = (async () => {
      const page = await this.window.fetch(this.window.location.href, { cache: 'no-store', signal: asking.signal });
      return page.ok ? await page.text() : null;
    })().catch(() => null);
    try {
      return await Promise.race([answer, late]);
    } finally {
      stopWaiting();
    }
  }
}

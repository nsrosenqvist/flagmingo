import type { BrowserPage } from './browserPage';

/** Where Vite says that a chunk is missing: the window. */
export interface ChunkEvents {
  addEventListener(type: 'vite:preloadError', listener: () => Promise<void>): void;
}

/**
 * Where the guard keeps the builds it has reloaded for: the tab's session storage. Not `LocalStore`: the guard must know that its write
 * went through before it reloads, and a store that swallows a failed write would let it reload without the record that stops a loop.
 */
export type ChunkStorage = Pick<Storage, 'getItem' | 'setItem'>;

const KEY = 'flags.reloadedFor';
/** The most reloads a tab makes for missing chunks, however many builds it meets. */
const MOST = 2;

/**
 * After a release, a page loaded before it asks for a chunk (the map's code, say) that is no longer there, and Vite says so with
 * `vite:preloadError`. If the site now serves another build, the page loads itself again (`BrowserPage`) and comes up as that build.
 * Where the site can't be reached (offline) or still serves this build, nothing reloads and the error goes through to the screen that
 * asked (the map's "Try again"). The Android app ships every chunk with it, so there no chunk goes missing.
 *
 * `build` names the page's build: its entry's URL, whose file name changes with every build's code. The tab keeps the builds it
 * reloaded for, and reloads at most once for each and at most twice in all, so it can't reload again and again, whatever the site
 * serves (an HTML file cached against the headers' wishes, two builds served by turns). Where storage is blocked there is no record,
 * so no reload.
 */
export function reloadOnceForMissingChunks(events: ChunkEvents, page: Pick<BrowserPage, 'reloadIf'>, storage: () => ChunkStorage, build: string): void {
  const entry = build.slice(build.lastIndexOf('/') + 1);
  events.addEventListener('vite:preloadError', async () => {
    const reloadedFor = tryTo(() => JSON.parse(storage().getItem(KEY) ?? '[]') as unknown);
    if (!Array.isArray(reloadedFor) || reloadedFor.includes(build) || reloadedFor.length >= MOST) return;
    const anotherBuild = (served: string): boolean => !served.includes(entry);
    const writtenDown = (): boolean => tryTo(() => (storage().setItem(KEY, JSON.stringify([...reloadedFor, build])), true)) === true;
    // The build is written down last, just before the reload, and a write that fails keeps the page: a reload without the record could loop.
    await page.reloadIf((served) => anotherBuild(served) && writtenDown());
  });
}

/** What `run` gives, or `undefined` where the browser refuses storage (private modes, a WebView without it) or it holds no list. */
function tryTo<T>(run: () => T): T | undefined {
  try {
    return run();
  } catch {
    return undefined;
  }
}

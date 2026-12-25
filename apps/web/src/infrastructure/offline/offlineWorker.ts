import { TAKE_OVER, type OfflineBuild } from './offlineProtocol';

/** The caches this worker owns: one per version. */
const CACHE_PREFIX = 'flags-offline-';

/** The site's own Worker answers these (`run_worker_first` in apps/api/wrangler.jsonc): an address there is never the page. */
const API = '/api/';

/** The page's own path, among the build's files. */
const PAGE = '/';

/** An address that names a file, `/og.png`, `/robots.txt`: one the build doesn't keep is the site's to answer. `/index.html` is the page. */
const NAMES_A_FILE = /\.(?!html$)\w+$/;

interface ExtendableEvent {
  waitUntil(promise: Promise<unknown>): void;
}

interface FetchEvent {
  readonly request: Request;
  respondWith(response: Promise<Response>): void;
}

/** The parts of `ServiceWorkerGlobalScope` it needs. */
export interface WorkerScope {
  readonly caches: CacheStorage;
  readonly clients: { claim(): Promise<void> };
  readonly location: { readonly origin: string };
  fetch(request: Request): Promise<Response>;
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', listener: (event: ExtendableEvent) => void): void;
  addEventListener(type: 'fetch', listener: (event: FetchEvent) => void): void;
  addEventListener(type: 'message', listener: (event: { readonly data: unknown }) => void): void;
}

/** Each file is asked of the site, not taken from the browser's cache unchecked: an unchanged one costs a short answer (304). */
const requestFor = (file: string): Request => new Request(file, { cache: 'no-cache' });

/** The files of the build a page loads by itself: its scripts and styles, named by their content. */
const loadedBy = (page: string): readonly string[] => page.match(/\/assets\/[^"'\s?#>]+/g) ?? [];

/**
 * Serves the game from its own copy of one build, so an installed app starts and plays with no network.
 *
 * - **Install** downloads the whole build into a cache of its version, or fails and keeps nothing of it: never a part of one. A cache of
 *   that name it found already (the same build, installed again) it leaves as it was. The page is asked for first, and it must be this
 *   build's: while a release spreads, a place that doesn't have it yet still answers with the page before it, whose files aren't in here.
 * - A new version **waits** until the page says it may take over (`TAKE_OVER`); the page then reloads. It never mixes its files with an
 *   older page's: each page is served from one version's cache.
 * - **Activate** deletes the older versions' caches and takes the open pages over.
 * - **Fetch** answers the build's files, and any address of the app's (`/#/play/…`, `/?…`) with the page. The rest it leaves to the
 *   browser: the API, other sites, a file it doesn't keep (the link preview, opened by itself), anything else.
 */
export function serveOffline(scope: WorkerScope, build: OfflineBuild): void {
  const name = CACHE_PREFIX + build.version;
  const files = new Set(build.files);

  scope.addEventListener('install', (event) => {
    const keep = async () => {
      const page = await scope.fetch(requestFor(PAGE));
      const loaded = loadedBy(await page.clone().text());
      if (!page.ok || loaded.length === 0 || !loaded.every((file) => files.has(file))) throw new TypeError(`The page isn’t the one of ${build.version}`);
      const existed = await scope.caches.has(name);
      try {
        const cache = await scope.caches.open(name);
        await cache.addAll(build.files.filter((file) => file !== PAGE).map(requestFor));
        await cache.put(PAGE, page);
      } catch (error) {
        if (!existed) await scope.caches.delete(name);
        throw error;
      }
    };
    event.waitUntil(keep());
  });

  scope.addEventListener('activate', (event) => {
    const dropOlder = async () => {
      const older = (await scope.caches.keys()).filter((key) => key.startsWith(CACHE_PREFIX) && key !== name);
      await Promise.all(older.map((key) => scope.caches.delete(key)));
    };
    event.waitUntil(dropOlder().then(() => scope.clients.claim()));
  });

  scope.addEventListener('message', ({ data }) => {
    if ((data as { type?: unknown } | null)?.type === TAKE_OVER.type) void scope.skipWaiting();
  });

  scope.addEventListener('fetch', (event) => {
    const { request } = event;
    const { origin, pathname } = new URL(request.url);
    if (request.method !== 'GET' || origin !== scope.location.origin) return;
    const isPage = request.mode === 'navigate' && !pathname.startsWith(API) && !NAMES_A_FILE.test(pathname);
    const file = files.has(pathname) ? pathname : isPage ? PAGE : undefined;
    if (file === undefined) return;
    // Matched by its path, not by the page's request: a `Vary: Origin` (a `crossorigin` script's) can't hide the copy.
    event.respondWith((async () => (await (await scope.caches.open(name)).match(file)) ?? scope.fetch(request))());
  });
}

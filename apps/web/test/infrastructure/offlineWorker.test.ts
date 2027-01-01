import { afterEach, describe, expect, it, vi } from 'vitest';
import { TAKE_OVER, type OfflineBuild } from '../../src/infrastructure/offline/offlineProtocol';
import { serveOffline, type WorkerScope } from '../../src/infrastructure/offline/offlineWorker';

const ORIGIN = 'https://flags.example';
const BUILD: OfflineBuild = { version: 'v2', files: ['/', '/assets/index-a1.js', '/assets/shapes-b2.js', '/manifest.webmanifest'] };

const PAGE = '<script type="module" crossorigin src="/assets/index-a1.js"></script>';

afterEach(() => vi.unstubAllGlobals());

const pathOf = (request: Request | string): string => new URL(typeof request === 'string' ? request : request.url, ORIGIN).pathname;

const originOf = (request: Request | string): string | null => (typeof request === 'string' ? null : (request.headers?.get('Origin') ?? null));

/** Matches as a browser's cache does: a response that varies by `Origin` answers only a request from the same one, unless told to ignore it. */
class FakeCache {
  readonly kept = new Map<string, { origin: string | null; response: Response }>();
  constructor(private readonly site: (request: Request) => Promise<Response>) {}
  async addAll(requests: Request[]): Promise<void> {
    // All or nothing, as a browser's: a file that fails keeps none of them.
    const responses = await Promise.all(requests.map(this.site));
    requests.forEach((request, at) => this.kept.set(pathOf(request), { origin: originOf(request), response: responses[at]! }));
  }
  async put(request: string, response: Response): Promise<void> {
    this.kept.set(pathOf(request), { origin: null, response });
  }
  async match(request: Request | string, options: CacheQueryOptions = {}): Promise<Response | undefined> {
    const kept = this.kept.get(pathOf(request));
    if (kept === undefined) return undefined;
    const varies = kept.response.headers.get('Vary')?.includes('Origin') === true;
    if (varies && !options.ignoreVary && kept.origin !== originOf(request)) return undefined;
    return kept.response.clone();
  }
}

class FakeCaches {
  readonly byName = new Map<string, FakeCache>();
  constructor(private readonly site: (request: Request) => Promise<Response>) {}
  async open(name: string): Promise<FakeCache> {
    if (!this.byName.has(name)) this.byName.set(name, new FakeCache(this.site));
    return this.byName.get(name)!;
  }
  async has(name: string): Promise<boolean> {
    return this.byName.has(name);
  }
  async keys(): Promise<string[]> {
    return [...this.byName.keys()];
  }
  async delete(name: string): Promise<boolean> {
    return this.byName.delete(name);
  }
}

type Listener = (event: never) => void;

/**
 * A worker's global scope over a site that answers with the page and every file with its own path, as a server that varies by `Origin`,
 * unless it is offline.
 */
function setUp() {
  const site = { isOnline: true, page: PAGE, status: 200 };
  const fetch = vi.fn(async (request: Request) => {
    if (!site.isOnline) throw new TypeError('Failed to fetch');
    const path = pathOf(request);
    if (path === '/') return new Response(site.page, { status: site.status });
    return new Response(`site ${path}`, { headers: { Vary: 'Origin' } });
  });
  const caches = new FakeCaches(fetch);
  const listeners = new Map<string, Listener>();
  const scope = {
    caches: caches as unknown as CacheStorage,
    clients: { claim: vi.fn(async () => undefined) },
    location: { origin: ORIGIN },
    fetch,
    skipWaiting: vi.fn(async () => undefined),
    addEventListener: (type: string, listener: Listener) => void listeners.set(type, listener),
  };
  serveOffline(scope as WorkerScope, BUILD);

  const lifecycle = async (type: 'install' | 'activate') => {
    let done: Promise<unknown> = Promise.resolve();
    listeners.get(type)!({ waitUntil: (promise: Promise<unknown>) => void (done = promise) } as never);
    await done;
  };
  /** What the worker answers `path` with; undefined where it leaves the request to the browser. */
  const answer = async (path: string, init: { method?: string; mode?: RequestMode; origin?: string } = {}): Promise<string | undefined> => {
    let response: Promise<Response> | undefined;
    const headers = new Headers(init.origin === undefined ? {} : { Origin: init.origin });
    const request = { url: new URL(path, ORIGIN).href, method: init.method ?? 'GET', mode: init.mode ?? 'cors', headers } as Request;
    listeners.get('fetch')!({ request, respondWith: (given: Promise<Response>) => void (response = given) } as never);
    return response && (await response).text();
  };
  return { site, fetch, caches, scope, listeners, lifecycle, answer };
}

describe('the service worker', () => {
  it('installs the whole build, asking the site whether each file it may hold already is current', async () => {
    // happy-dom's requests have no cache mode.
    vi.stubGlobal(
      'Request',
      class {
        constructor(
          readonly url: string,
          private readonly init: RequestInit,
        ) {}
        get cache() {
          return this.init.cache;
        }
      },
    );
    const { caches, fetch, lifecycle } = setUp();
    await lifecycle('install');
    const cache = caches.byName.get('flags-offline-v2')!;
    expect([...cache.kept.keys()].sort()).toEqual([...BUILD.files].sort());
    expect(fetch.mock.calls.map(([request]) => [pathOf(request), request.cache])).toEqual([
      ['/', 'no-cache'],
      ['/assets/index-a1.js', 'no-cache'],
      ['/assets/shapes-b2.js', 'no-cache'],
      ['/manifest.webmanifest', 'no-cache'],
    ]);
  });

  it('keeps no part of a build it can’t download whole: the install fails', async () => {
    const { site, caches, lifecycle } = setUp();
    site.isOnline = false;
    await expect(lifecycle('install')).rejects.toThrow('Failed to fetch');
    expect(await caches.keys()).toEqual([]);
  });

  it('leaves a copy of the same build it found as it was when installing it again fails', async () => {
    const { site, caches, lifecycle } = setUp();
    await lifecycle('install');
    site.isOnline = false;
    await expect(lifecycle('install')).rejects.toThrow('Failed to fetch');
    expect(await caches.keys()).toEqual(['flags-offline-v2']);
    expect([...caches.byName.get('flags-offline-v2')!.kept.keys()].sort()).toEqual([...BUILD.files].sort());
  });

  it.each([
    ['the page of the release before', { page: '<script src="/assets/index-old.js"></script>' }],
    ['a page that loads one file it doesn’t have', { page: `${PAGE}<link rel="stylesheet" href="/assets/index-old.css">` }],
    ['an empty page', { page: '' }],
    ['another site’s page, as a hotel’s network answers with', { page: '<h1>Log in</h1>' }],
    ['an error', { status: 503 }],
  ])('keeps nothing when the site answers with %s: the install fails, and the copies there stay as they were', async (_, answer) => {
    const { site, caches, lifecycle, answer: served } = setUp();
    await caches.open('flags-offline-v1');
    Object.assign(site, answer);
    await expect(lifecycle('install')).rejects.toThrow('The page isn’t the one of v2');
    expect(await caches.keys()).toEqual(['flags-offline-v1']);

    // Tried again once the release is there, and once more from a place that is behind.
    Object.assign(site, { page: PAGE, status: 200 });
    await lifecycle('install');
    Object.assign(site, answer);
    await expect(lifecycle('install')).rejects.toThrow('The page isn’t the one of v2');
    expect(await served('/', { mode: 'navigate' })).toBe(PAGE);
  });

  it('serves the game from its copy with no network: the page at any of its addresses, and every file', async () => {
    const { site, lifecycle, answer } = setUp();
    await lifecycle('install');
    site.isOnline = false;
    expect(await answer('/', { mode: 'navigate' })).toBe(PAGE);
    expect(await answer('/?from=home-screen', { mode: 'navigate' })).toBe(PAGE);
    expect(await answer('/index.html', { mode: 'navigate' })).toBe(PAGE);
    expect(await answer('/assets/shapes-b2.js')).toBe('site /assets/shapes-b2.js');
    // The page's own script, asked for as `crossorigin`: the copy was kept from a request with no Origin.
    expect(await answer('/assets/index-a1.js', { origin: ORIGIN })).toBe('site /assets/index-a1.js');
  });

  it('asks the site for a file of its build it lost, and leaves other files, the API, other sites and other methods to the browser', async () => {
    const { caches, lifecycle, answer, fetch } = setUp();
    await lifecycle('install');
    caches.byName.get('flags-offline-v2')!.kept.delete('/assets/shapes-b2.js');
    fetch.mockClear();
    expect(await answer('/assets/shapes-b2.js')).toBe('site /assets/shapes-b2.js');
    expect(fetch).toHaveBeenCalledOnce();
    expect(await answer('/assets/new-c3.js')).toBeUndefined();
    expect(await answer('/assets/index-a1.js', { method: 'POST' })).toBeUndefined();
    expect(await answer('/api/health', { mode: 'navigate' })).toBeUndefined();
    expect(await answer('https://elsewhere.example/', { mode: 'navigate' })).toBeUndefined();
  });

  it('leaves a file it doesn’t keep to the site when a player opens its address: the link preview is a picture, not the game', async () => {
    const { lifecycle, answer } = setUp();
    await lifecycle('install');
    for (const file of ['/og.jpg', '/og.png', '/robots.txt', '/sitemap.xml', '/og.jpg?v=2'])
      expect(await answer(file, { mode: 'navigate' }), file).toBeUndefined();
  });

  it('takes over when the page says so, and then drops the older versions and serves the open pages', async () => {
    const { caches, scope, listeners, lifecycle } = setUp();
    await caches.open('flags-offline-v1');
    await caches.open('someone-elses');
    await lifecycle('install');
    listeners.get('message')!({ data: { type: 'something' } } as never);
    listeners.get('message')!({ data: null } as never);
    expect(scope.skipWaiting).not.toHaveBeenCalled();
    listeners.get('message')!({ data: TAKE_OVER } as never);
    expect(scope.skipWaiting).toHaveBeenCalledOnce();
    await lifecycle('activate');
    expect(await caches.keys()).toEqual(['someone-elses', 'flags-offline-v2']);
    expect(scope.clients.claim).toHaveBeenCalledOnce();
  });
});

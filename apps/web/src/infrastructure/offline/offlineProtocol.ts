/**
 * What the build, the page and the service worker agree on. It imports nothing: the worker is built on its own (`vite.offline.ts`), so
 * the page and the worker each take their own copy of it, and the build's config, which has no DOM, reads it too.
 */

/** Where the service worker is served: at the root, so that it serves the whole site. `public/_headers` asks for it fresh each time. */
export const SERVICE_WORKER_FILE = 'sw.js';
export const SERVICE_WORKER_URL = `/${SERVICE_WORKER_FILE}`;

/** The message the page sends a waiting version when it may take over. */
export const TAKE_OVER = { type: 'take-over' } as const;

/** The build a service worker keeps: every file the game can load, and a version that changes with any of them or with the worker. */
export interface OfflineBuild {
  readonly version: string;
  /** Paths on the site: `/` for the page, `/assets/…` for what Vite emitted, and the files copied from `public`. */
  readonly files: readonly string[];
}

// The service worker, built to `/sw.js` by `vite.offline.ts`, which writes the build's files and version in place of the constant below.
import type { OfflineBuild } from './offlineProtocol';
import { serveOffline, type WorkerScope } from './offlineWorker';

declare const __FLAGS_OFFLINE_BUILD__: OfflineBuild;

// The app's types know the window's `self`; here it is the worker's.
serveOffline(self as unknown as WorkerScope, __FLAGS_OFFLINE_BUILD__);

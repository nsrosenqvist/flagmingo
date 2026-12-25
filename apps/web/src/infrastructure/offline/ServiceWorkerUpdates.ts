import type { AppUpdates } from '../../presentation/appUpdate';
import { isAndroidApp } from '../isAndroidApp';
import { SERVICE_WORKER_URL, TAKE_OVER } from './offlineProtocol';

/** The parts of a `ServiceWorker` it needs. */
interface Worker {
  readonly state: string;
  postMessage(message: unknown): void;
  addEventListener(type: 'statechange', listener: () => void): void;
}

/** The parts of a `ServiceWorkerRegistration` it needs. */
interface Registration {
  readonly waiting: Worker | null;
  readonly installing: Worker | null;
  update(): Promise<unknown>;
  addEventListener(type: 'updatefound', listener: () => void): void;
}

/** The parts of `navigator.serviceWorker` it needs. */
export interface WorkerContainer {
  readonly controller: object | null;
  register(url: string, options: RegistrationOptions): Promise<Registration>;
  addEventListener(type: 'controllerchange', listener: () => void): void;
}

/**
 * The web app's offline copy, through its service worker: registers it, says when a newer version has downloaded, and lets it take
 * over. A page that loaded without a worker (the first visit) gets one and needs no reload: that worker is its own version.
 */
export class ServiceWorkerUpdates implements AppUpdates {
  private readonly listeners: ((atStart: boolean) => void)[] = [];
  /** Whether a newer version is there, and whether it was as the page loaded; null while there is none. */
  private readyAtStart: boolean | null = null;
  private readonly registered: Promise<Registration | undefined>;
  private waiting: Worker | null = null;
  /** True once this page's version is no longer the one serving it: another tab let a newer one take over. */
  private isStale = false;
  private isApplying = false;
  /** Whether a worker served this page: only then is a worker that installs, or takes over, a newer version. */
  private wasControlled: boolean;

  constructor(
    private readonly container: WorkerContainer,
    private readonly reload: () => void,
  ) {
    this.wasControlled = container.controller !== null;
    container.addEventListener('controllerchange', () => {
      if (this.isApplying) return this.reload();
      if (this.wasControlled) this.ready(true, false);
      this.wasControlled = true;
    });
    // `updateViaCache: 'none'`: the worker is always asked of the site, never of the browser's cache.
    this.registered = container.register(SERVICE_WORKER_URL, { scope: '/', updateViaCache: 'none' }).then(
      (registration) => this.watch(registration),
      () => undefined,
    );
  }

  onReady(listener: (atStart: boolean) => void): void {
    this.listeners.push(listener);
    if (this.readyAtStart !== null) listener(this.readyAtStart);
  }

  apply(): void {
    if (this.waiting !== null) {
      this.isApplying = true;
      this.waiting.postMessage(TAKE_OVER);
    } else if (this.isStale) this.reload();
  }

  check(): void {
    void this.registered.then((registration) => registration?.update()).catch(() => undefined);
  }

  /** Hears of a newer version: one that was waiting as the page loaded, and each that downloads whole later. */
  private watch(registration: Registration): Registration {
    if (registration.waiting !== null && this.wasControlled) this.waitingFor(registration.waiting, true);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && this.wasControlled) this.waitingFor(worker, false);
      });
    });
    return registration;
  }

  private waitingFor(worker: Worker, atStart: boolean): void {
    this.waiting = worker;
    this.ready(false, atStart);
  }

  private ready(isStale: boolean, atStart: boolean): void {
    this.isStale ||= isStale;
    this.readyAtStart = atStart;
    for (const listener of this.listeners) listener(atStart);
  }
}

/** Nothing to update: the Android app, served from its own files, and the dev server, which must serve the files as they are now. */
const NO_UPDATES: AppUpdates = { onReady: () => undefined, apply: () => undefined, check: () => undefined };

/** The web app's offline copy in a build for the web, and none in the Android app or on the dev server. */
export function createAppUpdates(
  isBuild: boolean = import.meta.env.PROD,
  container: WorkerContainer | undefined = navigator.serviceWorker as WorkerContainer | undefined,
): AppUpdates {
  if (!isBuild || isAndroidApp() || container === undefined) return NO_UPDATES;
  return new ServiceWorkerUpdates(container, () => location.reload());
}

// @vitest-environment node
import { Capacitor } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SERVICE_WORKER_URL, TAKE_OVER } from '../../src/infrastructure/offline/offlineProtocol';
import { createAppUpdates, ServiceWorkerUpdates, type WorkerContainer } from '../../src/infrastructure/offline/ServiceWorkerUpdates';

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'web' } }));

afterEach(() => vi.restoreAllMocks());

class FakeWorker {
  readonly postMessage = vi.fn();
  private readonly listeners: (() => void)[] = [];
  constructor(public state = 'installing') {}
  addEventListener(_type: 'statechange', listener: () => void): void {
    this.listeners.push(listener);
  }
  becomes(state: string): void {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}

class FakeRegistration {
  installing: FakeWorker | null = null;
  readonly update = vi.fn(async () => undefined);
  private listener: (() => void) | undefined;
  constructor(public waiting: FakeWorker | null = null) {}
  addEventListener(_type: 'updatefound', listener: () => void): void {
    this.listener = listener;
  }
  /** The browser found a newer worker, and installs it. */
  finds(): FakeWorker {
    this.installing = new FakeWorker();
    this.listener?.();
    return this.installing;
  }
}

class FakeContainer implements WorkerContainer {
  readonly register = vi.fn(async (_url: string, _options: RegistrationOptions) => this.registration);
  private listener: (() => void) | undefined;
  constructor(
    public controller: object | null,
    readonly registration = new FakeRegistration(),
  ) {}
  addEventListener(_type: 'controllerchange', listener: () => void): void {
    this.listener = listener;
  }
  /** Another worker now serves the page. */
  changes(): void {
    this.controller = {};
    this.listener?.();
  }
}

/** The adapter over `container`, once it has registered, and what it said. */
async function updatesOver(container: FakeContainer) {
  const reload = vi.fn();
  const updates = new ServiceWorkerUpdates(container, reload);
  const ready = vi.fn();
  updates.onReady(ready);
  await vi.waitFor(() => expect(container.register).toHaveBeenCalled());
  await Promise.resolve();
  return { updates, reload, ready };
}

const SERVED = {};

describe('the offline copy', () => {
  it('registers the game’s worker for the whole site, always asked of the site', async () => {
    const container = new FakeContainer(null);
    await updatesOver(container);
    expect(container.register).toHaveBeenCalledWith(SERVICE_WORKER_URL, { scope: '/', updateViaCache: 'none' });
  });

  it('on a first visit has nothing newer: the worker that installs is the page’s own version', async () => {
    const container = new FakeContainer(null);
    const { ready, reload } = await updatesOver(container);
    container.registration.finds().becomes('installed');
    container.changes();
    expect(ready).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('says a newer version is ready once it has downloaded whole, and it takes over at the page’s word', async () => {
    const container = new FakeContainer(SERVED);
    const { updates, ready, reload } = await updatesOver(container);
    const worker = container.registration.finds();
    expect(ready).not.toHaveBeenCalled();
    worker.becomes('installed');
    expect(ready).toHaveBeenCalledWith(false);
    expect(worker.postMessage).not.toHaveBeenCalled();
    updates.apply();
    expect(worker.postMessage).toHaveBeenCalledWith(TAKE_OVER);
    expect(reload).not.toHaveBeenCalled();
    container.changes();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('says one that was already waiting as the page loaded is ready at the start, also to a listener that comes late', async () => {
    const waiting = new FakeWorker('installed');
    const container = new FakeContainer(SERVED, new FakeRegistration(waiting));
    const { updates, ready } = await updatesOver(container);
    expect(ready).toHaveBeenCalledWith(true);
    const late = vi.fn();
    updates.onReady(late);
    expect(late).toHaveBeenCalledWith(true);
    updates.apply();
    expect(waiting.postMessage).toHaveBeenCalledWith(TAKE_OVER);
  });

  it('reloads into a newer version that another tab let take over, at the page’s word', async () => {
    const container = new FakeContainer(SERVED);
    const { updates, ready, reload } = await updatesOver(container);
    container.changes();
    expect(ready).toHaveBeenCalledWith(false);
    expect(reload).not.toHaveBeenCalled();
    updates.apply();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('with nothing newer, applies nothing', async () => {
    const { updates, reload } = await updatesOver(new FakeContainer(SERVED));
    updates.apply();
    expect(reload).not.toHaveBeenCalled();
  });

  it('asks the site for a newer version, and offline nothing happens', async () => {
    const container = new FakeContainer(SERVED);
    const { updates } = await updatesOver(container);
    container.registration.update.mockRejectedValueOnce(new TypeError('offline'));
    updates.check();
    await vi.waitFor(() => expect(container.registration.update).toHaveBeenCalledOnce());
  });

  it('that can’t register (a private window, blocked workers) does nothing', async () => {
    const container = new FakeContainer(SERVED);
    container.register.mockRejectedValueOnce(new DOMException('blocked', 'SecurityError'));
    const { updates, ready } = await updatesOver(container);
    updates.check();
    updates.apply();
    expect(ready).not.toHaveBeenCalled();
  });
});

describe('where there is one', () => {
  it('in a build for the web', async () => {
    const container = new FakeContainer(null);
    expect(createAppUpdates(true, container)).toBeInstanceOf(ServiceWorkerUpdates);
    expect(container.register).toHaveBeenCalledOnce();
  });

  it.each([
    ['never in the Android app, which is served from its own files', true, 'android'],
    ['never on the dev server, which serves the files as they are', false, 'web'],
  ])('%s', (_case, isBuild, platform) => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue(platform);
    const container = new FakeContainer(null);
    const updates = createAppUpdates(isBuild, container);
    expect(updates).not.toBeInstanceOf(ServiceWorkerUpdates);
    updates.onReady(() => undefined);
    updates.apply();
    updates.check();
    expect(container.register).not.toHaveBeenCalled();
  });

  it('never in a browser without service workers', () => {
    expect(createAppUpdates(true, undefined)).not.toBeInstanceOf(ServiceWorkerUpdates);
  });

  it('none by default in the tests, which are no build', () => {
    expect(createAppUpdates()).not.toBeInstanceOf(ServiceWorkerUpdates);
  });
});

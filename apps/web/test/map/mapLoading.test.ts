// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { cannotDraw, MapLoading, STALLED_AFTER_MS } from '../../src/presentation/map/mapLoading';
import { FakePage, FakeTimer } from '../support/app';

function loading() {
  const timer = new FakeTimer();
  const page = new FakePage();
  const putAway = vi.fn();
  return { map: new MapLoading({ timer, page }), timer, page, putAway };
}

afterEach(() => {
  vi.restoreAllMocks();
});

it('is loading until the try says how it went, and waits for nothing after', () => {
  const { map, timer } = loading();
  expect(map.state.value).toBe('loading');
  const attempt = map.begin(() => undefined);
  expect(attempt.isCurrent).toBe(true);
  attempt.drawn();
  expect(map.state.value).toBe('drawn');
  expect(attempt.isCurrent).toBe(false);
  expect(timer.isIdle).toBe(true);
  attempt.failed();
  expect(map.state.value).toBe('drawn');
});

it('can’t be drawn on a device without WebGL 2, and offers no other try', async () => {
  const { map, timer } = loading();
  map.begin(() => undefined).impossible();
  expect(map.state.value).toBe('impossible');
  expect(cannotDraw(map.state.value)).toBe(true);
  expect(cannotDraw('loading')).toBe(false);
  expect(timer.isIdle).toBe(true);
});

it('is missing where the try breaks, puts away what it built, and says why', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { map, putAway } = loading();
  const attempt = map.begin(putAway);
  attempt.failed(new Error('offline'));
  expect(map.state.value).toBe('missing');
  expect(putAway).toHaveBeenCalledOnce();
  expect(error).toHaveBeenCalledWith(new Error('offline'));
  // What the broken try still says is past.
  attempt.drawn();
  attempt.failed(new Error('again'));
  expect(map.state.value).toBe('missing');
  expect(putAway).toHaveBeenCalledOnce();
  expect(error).toHaveBeenCalledOnce();
});

it('is missing where the map hasn’t come in 20 seconds, and puts away what the try brings late', async () => {
  const { map, timer, putAway } = loading();
  const attempt = map.begin(putAway);
  await timer.pass(STALLED_AFTER_MS - 1);
  expect(map.state.value).toBe('loading');
  await timer.pass(1);
  expect(map.state.value).toBe('missing');
  expect(putAway).toHaveBeenCalledOnce();
  expect(attempt.isCurrent).toBe(false);
  expect(timer.isIdle).toBe(true);
  attempt.drawn();
  expect(map.state.value).toBe('missing');
});

it('counts a stalled try that breaks late as the one failure it was', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { map, timer, page } = loading();
  const stalled = map.begin(() => undefined);
  await timer.pass(STALLED_AFTER_MS);
  stalled.failed(new Error('Timed out'));
  expect(console.error).not.toHaveBeenCalled();
  expect(await map.again()).toBe(true);
  expect(page.reloads).toBe(0);
});

it('loads the page again after the second failure, where the site answers', async () => {
  const { map, page } = loading();
  map.begin(() => undefined).failed();
  expect(await map.again()).toBe(true);
  map.begin(() => undefined).failed();
  const again = map.again();
  expect(map.state.value).toBe('loading');
  expect(await again).toBe(false);
  expect(page.reloads).toBe(1);
});

it('tries again as it is where the site can’t be reached, rather than load the browser’s error page', async () => {
  const { map, page } = loading();
  page.reachable = false;
  map.begin(() => undefined).failed();
  map.begin(() => undefined).failed();
  expect(await map.again()).toBe(true);
  expect(page.reloads).toBe(0);
});

it('stops the time while the app is out of sight, and gives the try its full time when it is seen again', async () => {
  const { map, timer } = loading();
  map.hide();
  map.begin(() => undefined);
  expect(timer.isIdle).toBe(true);
  map.show();
  await timer.pass(STALLED_AFTER_MS - 1);
  map.hide();
  expect(timer.isIdle).toBe(true);
  await timer.pass(STALLED_AFTER_MS);
  expect(map.state.value).toBe('loading');
  map.show();
  await timer.pass(STALLED_AFTER_MS - 1);
  expect(map.state.value).toBe('loading');
  await timer.pass(1);
  expect(map.state.value).toBe('missing');

  // Seen again with no try waiting, it waits for nothing.
  map.hide();
  map.show();
  expect(timer.isIdle).toBe(true);
});

it('puts away nothing and waits for nothing once the map has left the screen', async () => {
  const { map, timer, putAway } = loading();
  const attempt = map.begin(putAway);
  map.dispose();
  expect(timer.isIdle).toBe(true);
  expect(attempt.isCurrent).toBe(false);
  attempt.failed();
  map.show();
  expect(timer.isIdle).toBe(true);
  expect(putAway).not.toHaveBeenCalled();
  expect(await map.again()).toBe(false);
});

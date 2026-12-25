// @vitest-environment node
import { flushPromises } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { ANSWERS_WITHIN_MS, BrowserPage, type PageWindow } from '../../src/infrastructure/browserPage';
import { FakeTimer } from '../support/app';

/** A page on a site that serves `served`; `null`: it can't be reached; `'never'`: it takes the request and never answers. */
function pageOn(served: string | null | 'never', ok = true) {
  const asked: Array<{ url: string; cache: string; signal: AbortSignal }> = [];
  let reloads = 0;
  const timer = new FakeTimer();
  const window: PageWindow = {
    fetch: async (url, { cache, signal }) => {
      asked.push({ url, cache, signal });
      if (served === 'never') return new Promise(() => undefined);
      if (served === null) throw new TypeError('Failed to fetch');
      return { ok, text: async () => served };
    },
    location: { href: 'https://flags.test/#/play/map-find/nordics', reload: () => void reloads++ },
  };
  return { page: new BrowserPage(window, timer), timer, asked, reloads: () => reloads };
}

it('loads the page again where the site answers, after asking it past every cache', async () => {
  const site = pageOn('<!doctype html>');
  expect(await site.page.reloadIfReachable()).toBe(true);
  expect(site.reloads()).toBe(1);
  expect(site.asked).toEqual([{ url: 'https://flags.test/#/play/map-find/nordics', cache: 'no-store', signal: expect.any(AbortSignal) }]);
  expect(site.timer.isIdle).toBe(true);
});

it('keeps the page where the site can’t be reached or answers with an error', async () => {
  for (const site of [pageOn(null), pageOn('Bad gateway', false)]) {
    expect(await site.page.reloadIfReachable()).toBe(false);
    expect(site.reloads()).toBe(0);
    expect(site.timer.isIdle).toBe(true);
  }
});

it('keeps the page, and stops asking, where the site takes the request and never answers', async () => {
  const site = pageOn('never');
  let reloading: boolean | null = null;
  void site.page.reloadIfReachable().then((answer) => (reloading = answer));
  await site.timer.pass(ANSWERS_WITHIN_MS - 1);
  await flushPromises();
  expect(reloading).toBeNull();
  await site.timer.pass(1);
  await flushPromises();
  expect(reloading).toBe(false);
  expect(site.reloads()).toBe(0);
  expect(site.asked[0]!.signal.aborted).toBe(true);
});

it('loads the page again only where what the site serves is wanted', async () => {
  const site = pageOn('<script src="/assets/index-new.js"></script>');
  expect(await site.page.reloadIf((served) => served.includes('index-old.js'))).toBe(false);
  expect(site.reloads()).toBe(0);
  expect(await site.page.reloadIf((served) => served.includes('index-new.js'))).toBe(true);
  expect(site.reloads()).toBe(1);
});

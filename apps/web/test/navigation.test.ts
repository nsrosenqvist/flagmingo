// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createNavigation, hashOf, parseRoute, type Route } from '../src/presentation/navigation';
import { FakeWindow } from './support/app';

const ROUTES: readonly Route[] = [
  { name: 'home' },
  { name: 'settings' },
  { name: 'sources' },
  { name: 'game', mode: 'map-find' },
  { name: 'play', mode: 'map-find', region: 'nordics' },
];

describe('an address', () => {
  it.each(ROUTES)('opens the screen it was made from: %o', (route) => expect(parseRoute(hashOf(route))).toEqual(route));

  it.each(['', '#', '#/nowhere', '#/regions', '#/play/no-such-mode/world', '#/play/pairs'])('that names no screen (%s) opens home', (hash) => {
    expect(parseRoute(hash)).toEqual({ name: 'home' });
  });
});

describe('navigation', () => {
  it('goes back through the screens that were opened', () => {
    const navigation = createNavigation(new FakeWindow());
    navigation.go({ name: 'game', mode: 'map-find' });
    navigation.go({ name: 'play', mode: 'map-find', region: 'nordics' });
    navigation.back();
    expect(navigation.route.value).toEqual({ name: 'game', mode: 'map-find' });
    navigation.back();
    expect(navigation.route.value).toEqual({ name: 'home' });
  });

  it('goes home from a screen that was opened by its address', () => {
    const navigation = createNavigation(new FakeWindow('#/settings'));
    expect(navigation.route.value).toEqual({ name: 'settings' });
    navigation.back();
    expect(navigation.route.value).toEqual({ name: 'home' });
  });

  it('goes from a game opened by its address to its page, then home; from one without a page straight home', () => {
    const navigation = createNavigation(new FakeWindow('#/play/map-find/nordics'));
    navigation.back();
    expect(navigation.route.value).toEqual({ name: 'game', mode: 'map-find' });
    expect(navigation.backUnlessHome()).toBe(true);
    expect(navigation.route.value).toEqual({ name: 'home' });
    const explore = createNavigation(new FakeWindow('#/play/explore/world'));
    explore.back();
    expect(explore.route.value).toEqual({ name: 'home' });
  });

  it('puts the screen shown in the place of an address that named another, with the same under it', () => {
    const window = new FakeWindow();
    const navigation = createNavigation(window);
    navigation.go({ name: 'play', mode: 'map-find', region: 'atlantis' });
    navigation.correct({ name: 'game', mode: 'map-find' });
    expect([navigation.route.value, window.location.hash]).toEqual([{ name: 'game', mode: 'map-find' }, '#/regions/map-find']);
    navigation.back();
    expect(navigation.route.value).toEqual({ name: 'home' });
  });

  it('never has the same screen twice in a row: one that is under the address it corrects is gone back to', () => {
    const window = new FakeWindow();
    const played = createNavigation(window);
    played.go({ name: 'game', mode: 'map-find' });
    played.go({ name: 'play', mode: 'map-find', region: 'europe' });
    // The page loads again, and the level the game was played at wasn't kept: Europe isn't there on easy.
    const navigation = createNavigation(window);
    navigation.correct({ name: 'game', mode: 'map-find' });
    expect([navigation.route.value, window.location.hash]).toEqual([{ name: 'game', mode: 'map-find' }, '#/regions/map-find']);
    navigation.back();
    expect([navigation.route.value, window.location.hash]).toEqual([{ name: 'home' }, '#/']);
  });

  it('goes home with nothing behind it, also where a game was opened by its address', () => {
    for (const hash of ['', '#/settings']) {
      const window = new FakeWindow(hash);
      const navigation = createNavigation(window);
      navigation.go({ name: 'game', mode: 'map-find' });
      navigation.go({ name: 'play', mode: 'map-find', region: 'nordics' });
      navigation.home();
      expect(navigation.route.value).toEqual({ name: 'home' });
      expect(window.location.hash).toBe('#/');
      window.back();
      expect(navigation.route.value).toEqual({ name: 'home' });
      navigation.home();
      expect(navigation.route.value).toEqual({ name: 'home' });
    }
  });

  it('tells the phone’s Back when there is nothing left to close', () => {
    const navigation = createNavigation(new FakeWindow('#/settings'));
    navigation.openLayer(vi.fn());
    expect(navigation.backUnlessHome()).toBe(true);
    expect(navigation.route.value).toEqual({ name: 'settings' });
    expect(navigation.backUnlessHome()).toBe(true);
    expect(navigation.route.value).toEqual({ name: 'home' });
    expect(navigation.backUnlessHome()).toBe(false);
  });

  it('closes a sheet before the screen under it', () => {
    const window = new FakeWindow();
    const navigation = createNavigation(window);
    const close = vi.fn();
    navigation.go({ name: 'settings' });
    navigation.openLayer(close);
    window.back();
    expect(close).toHaveBeenCalledOnce();
    expect(navigation.route.value).toEqual({ name: 'settings' });
    window.back();
    expect(close).toHaveBeenCalledOnce();
    expect(navigation.route.value).toEqual({ name: 'home' });
  });

  it('takes a sheet that went away by itself out of the history', () => {
    const navigation = createNavigation(new FakeWindow());
    const close = vi.fn();
    navigation.go({ name: 'settings' });
    const release = navigation.openLayer(close);
    release();
    release();
    navigation.back();
    expect(close).not.toHaveBeenCalled();
    expect(navigation.route.value).toEqual({ name: 'home' });
  });

  it('puts a screen opened from a sheet in the sheet’s place', () => {
    const navigation = createNavigation(new FakeWindow());
    navigation.go({ name: 'settings' });
    const release = navigation.openLayer(() => undefined);
    navigation.go({ name: 'sources' });
    release();
    expect(navigation.route.value).toEqual({ name: 'sources' });
    navigation.back();
    expect(navigation.route.value).toEqual({ name: 'settings' });
  });
});

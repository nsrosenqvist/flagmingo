// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { packagedCatalog as catalog } from '../src/infrastructure/countries/packagedCatalog';
import { mayTakeOver, updateQuietly, type PageVisibility, type UpdateMoment } from '../src/presentation/appUpdate';
import type { Route } from '../src/presentation/navigation';
import { screenOf, type Screen } from '../src/presentation/screenShown';
import { FakeUpdates } from './support/app';

/** The screen an address shows, with every game on easy. */
const shown = (at: Route): Screen => screenOf(at, () => 'easy', catalog.regionOf('nordics'), catalog);
const HOME = shown({ name: 'home' });
const GAME = shown({ name: 'play', mode: 'map-find', region: 'nordics' });

describe('a newer version takes over', () => {
  it.each<[Screen, UpdateMoment, boolean]>([
    [HOME, 'start', true],
    [HOME, 'hidden', true],
    [shown({ name: 'settings' }), 'hidden', true],
    [shown({ name: 'regions', mode: 'map-find' }), 'start', true],
    [HOME, 'shown', false],
    [GAME, 'start', false],
    [GAME, 'hidden', false],
    [GAME, 'shown', false],
  ])('on %o at %s: %s', (screen, moment, takesOver) => expect(mayTakeOver(screen, moment)).toBe(takesOver));

  it('asks the screen shown, which an address can’t pass for', () => {
    // @ts-expect-error The address of a page that a game doesn’t have, and so starts it, isn't the screen shown.
    expect(mayTakeOver({ name: 'regions', mode: 'explore' }, 'start')).toBe(true);
    expect(mayTakeOver(shown({ name: 'regions', mode: 'explore' }), 'start')).toBe(false);
  });
});

class FakePage implements PageVisibility {
  hidden = false;
  private listener: (() => void) | undefined;
  addEventListener(_type: 'visibilitychange', listener: () => void): void {
    this.listener = listener;
  }
  removeEventListener(_type: 'visibilitychange', listener: () => void): void {
    if (this.listener === listener) this.listener = undefined;
  }
  turns(hidden: boolean): void {
    this.hidden = hidden;
    this.listener?.();
  }
}

function setUp(screen: Screen) {
  const [updates, page, at] = [new FakeUpdates(), new FakePage(), ref(screen)];
  const stop = updateQuietly(updates, at, page);
  return { updates, page, at, stop };
}

describe('updating quietly', () => {
  it('takes over at the start, out of a game', () => {
    const { updates } = setUp(HOME);
    updates.arrives(true);
    expect(updates.apply).toHaveBeenCalledOnce();
  });

  it('waits for the page to go out of sight when it downloads while the player looks', () => {
    const { updates, page } = setUp(HOME);
    updates.arrives(false);
    expect(updates.apply).not.toHaveBeenCalled();
    page.turns(true);
    expect(updates.apply).toHaveBeenCalledOnce();
  });

  it('takes over at once when it downloads out of sight', () => {
    const { updates, page } = setUp(HOME);
    page.hidden = true;
    updates.arrives(false);
    expect(updates.apply).toHaveBeenCalledOnce();
  });

  it('never in a game: it waits until the game is left and the page goes out of sight', () => {
    const { updates, page, at } = setUp(GAME);
    updates.arrives(true);
    page.turns(true);
    page.turns(false);
    expect(updates.apply).not.toHaveBeenCalled();
    at.value = HOME;
    page.turns(true);
    expect(updates.apply).toHaveBeenCalledOnce();
  });

  it('takes over once, and not with nothing newer', () => {
    const { updates, page } = setUp(HOME);
    page.turns(true);
    expect(updates.apply).not.toHaveBeenCalled();
    updates.arrives(true);
    page.turns(false);
    page.turns(true);
    expect(updates.apply).toHaveBeenCalledOnce();
  });

  it('asks for a newer version each time the page comes back in sight', () => {
    const { updates, page } = setUp(GAME);
    page.turns(true);
    expect(updates.check).not.toHaveBeenCalled();
    page.turns(false);
    expect(updates.check).toHaveBeenCalledOnce();
  });

  it('stops listening to the page when told', () => {
    const { updates, page, stop } = setUp(HOME);
    stop();
    updates.arrives(false);
    page.turns(true);
    page.turns(false);
    expect(updates.apply).not.toHaveBeenCalled();
    expect(updates.check).not.toHaveBeenCalled();
  });
});

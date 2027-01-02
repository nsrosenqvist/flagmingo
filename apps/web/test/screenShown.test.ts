// @vitest-environment node
import { expect, it } from 'vitest';
import { hasChoices, MODES, type Level } from '@flags/domain';
import { packagedCatalog as catalog } from '../src/infrastructure/countries/packagedCatalog';
import type { Route } from '../src/presentation/navigation';
import { entryOf, screenOf } from '../src/presentation/screenShown';

const NORDICS = catalog.regionOf('nordics');

it.each<[Route, Level, Route]>([
  [{ name: 'settings' }, 'easy', { name: 'settings' }],
  // A game's page, at any level of it: also where there is no choice of where, as its level is chosen there.
  [{ name: 'regions', mode: 'find-flag' }, 'medium', { name: 'regions', mode: 'find-flag' }],
  [{ name: 'regions', mode: 'find-flag' }, 'easy', { name: 'regions', mode: 'find-flag' }],
  [{ name: 'play', mode: 'map-find', region: 'nordics' }, 'easy', { name: 'play', mode: 'map-find', region: 'nordics' }],
  // A place the game doesn't have at its level, or that there isn't: its page.
  [{ name: 'play', mode: 'map-find', region: 'nordics' }, 'hard', { name: 'regions', mode: 'map-find' }],
  [{ name: 'play', mode: 'find-flag', region: 'atlantis' }, 'medium', { name: 'regions', mode: 'find-flag' }],
  // Nothing to choose: the game itself.
  [{ name: 'regions', mode: 'explore' }, 'easy', { name: 'play', mode: 'explore', region: 'world' }],
  [{ name: 'play', mode: 'explore', region: 'atlantis' }, 'easy', { name: 'play', mode: 'explore', region: 'world' }],
])('opens %o at %s as %o', (at, level, shown) => expect(screenOf(at, () => level, NORDICS, catalog)).toEqual(shown));

it('opens a game at its own level, whatever the others’', () => {
  const nordics = (mode: 'map-find' | 'which-flag'): Route => ({ name: 'play', mode, region: 'nordics' });
  const shown = (at: Route) => screenOf(at, (mode) => (mode === 'map-find' ? 'hard' : 'easy'), NORDICS, catalog);
  expect([shown(nordics('map-find')).name, shown(nordics('which-flag')).name]).toEqual(['regions', 'play']);
});

it('opens a game pressed at home on its page, or at once where there is nothing to choose', () => {
  for (const mode of MODES) expect(entryOf(mode, catalog)).toEqual(hasChoices(mode) ? { name: 'regions', mode } : { name: 'play', mode, region: 'world' });
});

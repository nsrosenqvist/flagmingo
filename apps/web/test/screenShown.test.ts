// @vitest-environment node
import { expect, it } from 'vitest';
import type { Level } from '@flags/domain';
import { packagedCatalog as catalog } from '../src/infrastructure/countries/packagedCatalog';
import type { Route } from '../src/presentation/navigation';
import { screenOf } from '../src/presentation/screenShown';

const NORDICS = catalog.regionOf('nordics');

it.each<[Route, Level, Route]>([
  [{ name: 'settings' }, 'easy', { name: 'settings' }],
  [{ name: 'regions', mode: 'find-flag' }, 'medium', { name: 'regions', mode: 'find-flag' }],
  // No choice of where: the game itself.
  [{ name: 'regions', mode: 'find-flag' }, 'easy', { name: 'play', mode: 'find-flag', region: 'world' }],
  [{ name: 'regions', mode: 'name-flag' }, 'easy', { name: 'home' }],
  [{ name: 'play', mode: 'map-find', region: 'nordics' }, 'easy', { name: 'play', mode: 'map-find', region: 'nordics' }],
  [{ name: 'play', mode: 'find-flag', region: 'atlantis' }, 'medium', { name: 'home' }],
  [{ name: 'play', mode: 'name-flag', region: 'europe' }, 'easy', { name: 'home' }],
])('opens %o on %s as %o', (at, level, shown) => expect(screenOf(at, level, NORDICS, catalog)).toEqual(shown));

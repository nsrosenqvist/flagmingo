import { regionsFor, startOf, type Places } from '@flags/app';
import type { Region } from '@flags/countries';
import type { Level } from '@flags/domain';
import type { Route } from './navigation';

declare const SHOWN: unique symbol;

/** The screen the app shows: a route that `screenOf` chose, which an address alone can't pass for. */
export type Screen = Route & { readonly [SHOWN]: true };

/**
 * The screen an address opens at a level: home when the level doesn't have its game, or not in that place. A game with no choice of where
 * skips the places. What the app shows, and what an update asks before it may reload (`updateQuietly`).
 */
export function screenOf(at: Route, level: Level, home: Region, places: Places): Screen {
  if (at.name !== 'regions' && at.name !== 'play') return at as Screen;
  const start = at.name === 'regions' && startOf(at.mode, level, places);
  if (start) return { name: 'play', mode: at.mode, region: start.id } as Screen;
  const regions = regionsFor(at.mode, level, home, places);
  return ((at.name === 'regions' ? regions.length > 0 : regions.some(({ id }) => id === at.region)) ? at : { name: 'home' }) as Screen;
}

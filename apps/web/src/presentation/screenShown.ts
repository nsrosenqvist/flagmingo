import { placesFor, regionsFor, startOf, type Places } from '@flags/app';
import type { Region } from '@flags/countries';
import { hasChoices, levelsOf, type Level, type ModeId } from '@flags/domain';
import type { Route } from './navigation';

declare const SHOWN: unique symbol;

/** The screen the app shows: a route that `screenOf` chose, which an address alone can't pass for. */
export type Screen = Route & { readonly [SHOWN]: true };

/** What a press on a game opens: its page (`regions`), where its level and place are chosen, or the game itself where there is nothing to choose. */
export function entryOf(mode: ModeId, places: Places): Route {
  const start = hasChoices(mode) ? undefined : startOf(mode, levelsOf(mode)[0], places);
  return start ? { name: 'play', mode, region: start.id } : { name: 'game', mode };
}

/**
 * The screen an address opens, each game at its level (`levelOf`): a game in a place that its page doesn't offer at that level opens as a
 * press on it does (`entryOf`), so it never starts at another level than the one it was last played at. The one exception is a game with
 * no page to offer places on (Learn the flags): an address opens it in any of its regions. What the app shows, and what an update asks
 * before it may reload (`updateQuietly`).
 */
export function screenOf(at: Route, levelOf: (mode: ModeId) => Level, home: Region, places: Places): Screen {
  if (at.name !== 'game' && at.name !== 'play') return at as Screen;
  const openIn = hasChoices(at.mode) ? placesFor : regionsFor;
  const isPlayed = at.name === 'play' && openIn(at.mode, levelOf(at.mode), home, places).some(({ id }) => id === at.region);
  return (isPlayed ? at : entryOf(at.mode, places)) as Screen;
}

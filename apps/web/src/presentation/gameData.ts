import type { CountryCatalog, SettingsCatalog } from '@flags/app';
import type { CountryCode, CountryName, Locale } from '@flags/countries';
import { inject, type InjectionKey } from 'vue';

/** The countries' names, one language at a time: fetched before the language is shown, and there from then on. */
export interface CountryNames {
  /** A country's name in all its forms, in a language whose names are here; an error in another. */
  readonly nameOf: (code: CountryCode, locale: Locale) => CountryName;
  /** Whether a language's names are here. */
  readonly hasNames: (locale: Locale) => boolean;
  /** Fetches a language's names; done at once where they are here. Awaited in one place, `loadLocale`. */
  readonly loadNames: (locale: Locale) => Promise<void>;
}

/**
 * The country data that no component may ask for (ADR 0007): what the games and the settings ask, and the names. Each part has one asker,
 * a file of the presentation that hands its answer on: a game's `session.ts`, the settings' store, the names' `wording.ts` and, with the
 * store, `i18n`. The architecture guard keeps this module from the screens, the components and the map.
 */
export interface GameData {
  readonly games: CountryCatalog;
  readonly settings: SettingsCatalog;
  readonly names: CountryNames;
}

export const GAME_DATA: InjectionKey<GameData> = Symbol('game data');

export function useGameData(): GameData {
  const data = inject(GAME_DATA);
  if (data === undefined) throw new Error('No game data provided');
  return data;
}

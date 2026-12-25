import type { Locale } from '@flags/countries';
import type { CountryNames } from './gameData';
import { loadLocale } from './i18n';

/**
 * Fetches the language the app starts in: the player's, so that the first screen never shows in another, else the game's own (`source`).
 * Rejects where neither came: the network was lost as the app started, and there is no game to show, as every one names countries.
 */
export const loadFirstLanguage = (wanted: Locale, source: Locale, names: CountryNames): Promise<void> =>
  loadLocale(wanted, names).catch(() => loadLocale(source, names));

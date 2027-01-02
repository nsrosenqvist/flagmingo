import type { Locale, Region } from '@flags/countries';
import { levelsOf, localeFor, MODES, type Level, type ModeId } from '@flags/domain';
import type { Places } from './places';
import { readJson, recordOf } from './json';
import type { KeyValueStore, SettingsCatalog } from './ports';

export interface Settings {
  /** The language of the text, the country names and the voice. */
  readonly language: 'device' | Locale;
  /** Whether the game speaks. */
  readonly voice: boolean;
  /** Whether the game plays its sound effects. */
  readonly sounds: boolean;
  /** What was on when a game's sound button silenced it, for the button to bring back (`toggleSound`); null when it didn't. */
  readonly silenced: Heard | null;
  /** The level each game was last played at (`playedAt`); none for a game never played. Read by `levelOf`. */
  readonly levels: Readonly<Partial<Record<ModeId, Level>>>;
  /** The player's part of the world (ADR 0003), a small region's id; null until chosen, the device's then (`homeOf`). */
  readonly home: string | null;
}

/** What is heard of the game, each on or off by itself. */
export type Heard = Pick<Settings, 'voice' | 'sounds'>;

export const DEFAULT_SETTINGS: Settings = { language: 'device', voice: true, sounds: true, silenced: null, levels: {}, home: null };

/** Where a player can be at home: the small regions, in their order. */
export const homeRegionsIn = ({ regions }: Places): readonly Region[] => regions.filter((region) => region.kind === 'small');

/** The home region with this id, if a player can be at home there: a continent or an unknown id is none. */
export function homeRegionOf(id: unknown, catalog: Places): Region | undefined {
  return homeRegionsIn(catalog).find((region) => region.id === id);
}

const KEY = 'settings.v1';

/**
 * What was kept, with the default for whatever is missing or not understood. The sounds were once turned off with the voice, so
 * settings kept before they had a switch of their own take the voice's.
 */
export function readSettings(store: KeyValueStore, catalog: SettingsCatalog): Settings {
  const { language, voice, sounds, silenced, levels, home } = recordOf(readJson(store, KEY));
  const voiceOn = typeof voice === 'boolean' ? voice : DEFAULT_SETTINGS.voice;
  const heard: Heard = { voice: voiceOn, sounds: typeof sounds === 'boolean' ? sounds : voiceOn };
  return {
    language: catalog.locales.find((locale) => locale === language) ?? DEFAULT_SETTINGS.language,
    ...heard,
    silenced: isSilent(heard) ? silencedFrom(silenced) : DEFAULT_SETTINGS.silenced,
    levels: levelsFrom(levels),
    home: homeRegionOf(home, catalog)?.id ?? DEFAULT_SETTINGS.home,
  };
}

/** The games' levels as they were kept: one that its game doesn't let a player choose, or a game there isn't, is left out. */
function levelsFrom(kept: unknown): Settings['levels'] {
  const levels = recordOf(kept);
  return Object.fromEntries(
    MODES.flatMap((mode) => {
      const level = levelsOf(mode).find((known) => known === levels[mode]);
      return level === undefined ? [] : [[mode, level]];
    }),
  );
}

/** The level a game is at: the one it was last played at, else its easiest. */
export const levelOf = ({ levels }: Pick<Settings, 'levels'>, mode: ModeId): Level => levels[mode] ?? levelsOf(mode)[0];

/** A game started at a level, which is the game's from then on. */
export const playedAt = (settings: Settings, mode: ModeId, level: Level): Settings => ({ ...settings, levels: { ...settings.levels, [mode]: level } });

/** What the sound button is to bring back, as it was kept. Nothing on, or nothing understood, is none. */
function silencedFrom(kept: unknown): Heard | null {
  const { voice, sounds } = recordOf(kept);
  const heard: Heard = { voice: voice === true, sounds: sounds === true };
  return isSilent(heard) ? null : heard;
}

/** Whether nothing of the game is heard: what a game's sound button shows. */
export const isSilent = ({ voice, sounds }: Heard): boolean => !voice && !sounds;

/**
 * A press on a game's sound button. With anything on it silences all, as its sign says. With all off it brings back what the button
 * silenced, or both where they were turned off in the settings.
 */
export function toggleSound(settings: Settings): Settings {
  const { voice, sounds, silenced } = settings;
  if (!isSilent(settings)) return { ...settings, voice: false, sounds: false, silenced: { voice, sounds } };
  return { ...settings, ...(silenced ?? { voice: true, sounds: true }), silenced: null };
}

/** The voice or the sounds turned on or off by itself, in the settings: the player's own choice, so there is nothing to bring back. */
export function turnHeard(settings: Settings, choice: Partial<Heard>): Settings {
  return { ...settings, ...choice, silenced: null };
}

export function writeSettings(store: KeyValueStore, settings: Settings): void {
  store.write(KEY, JSON.stringify(settings));
}

/**
 * The language to play in: the chosen one, else the first of the device's that the game is in, matched by language alone ("sv-FI" is
 * Swedish, "en-GB" English, "pt-BR" Portuguese), else English.
 */
export function localeOf(settings: Settings, deviceLanguages: readonly string[], { locales, sourceLocale }: SettingsCatalog): Locale {
  if (settings.language !== 'device') return settings.language;
  for (const tag of deviceLanguages) {
    const locale = localeFor(tag, locales);
    if (locale) return locale;
  }
  return sourceLocale;
}

/** Where an unknown place is at home: the United States', as an unknown language is English (en-US). */
const FALLBACK_COUNTRY = 'US';

/**
 * The player's home region: the chosen one, else the home of the country the device is set to (`sv-SE` is Sweden: the Nordics), else
 * the United States'. `deviceRegion` is the region of the device's language, an ISO 3166 code. A chosen id that is no home region
 * counts as none chosen.
 */
export function homeOf(settings: Settings, deviceRegion: string | null, catalog: SettingsCatalog): Region {
  return homeRegionOf(settings.home, catalog) ?? homeOfCountry(deviceRegion?.toUpperCase(), catalog) ?? homeOfCountry(FALLBACK_COUNTRY, catalog)!;
}

/** Every country has a home region (the country data's tests hold it); an unknown code has none. */
function homeOfCountry(code: string | undefined, catalog: SettingsCatalog): Region | undefined {
  return homeRegionOf(catalog.countries.find((country) => country.code === code)?.home, catalog);
}

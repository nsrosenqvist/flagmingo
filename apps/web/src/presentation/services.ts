import type { Aloud, KeyValueStore, Speaker, Timer } from '@flags/app';
import type { Country, CountryCode, Language, Locale, Region, ShapeCollection } from '@flags/countries';
import type { Random } from '@flags/domain';
import { inject, type InjectionKey } from 'vue';
import type { AppUpdates } from './appUpdate';

/** Which languages the device's voice can speak, for the settings and the mute button, and whether it waits for a tap. */
export interface DeviceVoices {
  /** Null while the device hasn't listed its voices. */
  hasVoice(locale: Locale): boolean | null;
  /** Whether the voice it speaks the language in is on the device itself, and needs no network. Null while the device hasn't listed its voices. */
  hasOwnVoice(locale: Locale): boolean | null;
  /**
   * Whether a line waits for the player's first tap, which a browser needs before it speaks: on a page opened by its address or loaded
   * again, the question is said only at that tap.
   */
  waitsForTap(): boolean;
  /** The player has touched the page without a click, as a held control makes none: it lets the browser speak as the first tap does. */
  letSpeak(): void;
  /** Calls `listener` when the device's voices change (browsers list them late), and when a line starts or stops waiting for a tap. Returns what ends it. */
  onChange(listener: () => void): () => void;
}

/** The device's voice: the browser's, or the phone's in the Android app. */
export interface DeviceSpeaker extends Speaker, DeviceVoices {}

/**
 * What the screens draw of the country data (ADR 0007), and nothing else: a country's name comes in words, from `useWording`, and what a
 * game or the settings ask of the data is theirs (`gameData.ts`). Its functions stand alone, so a component may take the ones it needs.
 */
export interface ScreenCatalog {
  /** The parts of the world, in the order they are listed. */
  readonly regions: readonly Region[];
  /** The languages in the order the picker lists them, each with its name for itself. */
  readonly languages: readonly Language[];
  /** Throws for a code no country has. */
  readonly countryOf: (code: CountryCode) => Country;
  /** Throws for an id no region has. */
  readonly regionOf: (id: string) => Region;
  readonly flagUrl: (code: CountryCode) => string;
  /** The countries' shapes: large, so fetched with the first map. */
  readonly loadShapes: () => Promise<ShapeCollection>;
}

/** The page the game runs in (`BrowserPage`). */
export interface Page {
  /** Loads the page again, if the site answers (it doesn't offline). Whether it is loading again; if not, nothing has changed. */
  reloadIfReachable(): Promise<boolean>;
}

/** What the device gives the screens, wired in `main.ts`. */
export interface Services {
  readonly catalog: ScreenCatalog;
  /** What the device's voice can speak. Saying anything goes through `aloud`. */
  readonly voices: DeviceVoices;
  /** The game's sounds and the voice, one at a time: the speaker's, and the sounds' (`WebAudioSounds`). */
  readonly aloud: Aloud;
  readonly storage: KeyValueStore;
  readonly timer: Timer;
  readonly random: Random;
  /** The languages the device is set to, its first choice first (`navigator.languages`), for the game's until the player chooses one. */
  readonly deviceLanguages: readonly string[];
  /** The country the device is set to (`deviceRegion`), for the player's home until they choose one. */
  readonly deviceRegion: string | null;
  /** A newer version of the app: the web app's offline copy. */
  readonly updates: AppUpdates;
  /** Loading the page again, to recover from what a new page fixes. */
  readonly page: Page;
}

export const SERVICES: InjectionKey<Services> = Symbol('services');

export function useServices(): Services {
  const services = inject(SERVICES);
  if (services === undefined) throw new Error('No services provided');
  return services;
}

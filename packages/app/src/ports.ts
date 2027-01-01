import type { Country, CountryCode, Locale, Region } from '@flags/countries';
import type { AcceptedNames, FlagDesign } from '@flags/domain';
import type { Line, Sound } from './spoken';

/**
 * What a game asks about countries (ADR 0007). It answers at once, so no game waits: a name is asked for only in the language shown, and
 * the client shows none, nor starts the app, before its names are here (`loadLocale`, `loadFirstLanguage`). A language whose names aren't
 * here is an error, never a game with names missing.
 */
export interface CountryCatalog {
  /** Every country there is. */
  readonly countries: readonly Country[];
  /** The flags that can be colored in, part by part. */
  readonly paintable: readonly FlagDesign[];
  /** What counts when a player writes a country's name in this language. */
  acceptedNamesIn(locale: Locale): AcceptedNames;
  /** The countries whose name in this language doesn't fit on a card: a game whose cards show names leaves them out. */
  tooLongForACardIn(locale: Locale): readonly CountryCode[];
}

/** What the settings ask, before a language is chosen and any name is here: the languages, and where a player can be at home. */
export interface SettingsCatalog {
  readonly countries: readonly Country[];
  /** The parts of the world, in the order they are listed. */
  readonly regions: readonly Region[];
  readonly locales: readonly Locale[];
  /** The one played in where the device speaks none of them. */
  readonly sourceLocale: Locale;
}

/** The device's voice (ADR 0002). A new line cuts the one being said. Without a voice for the language nothing is said. */
export interface Speaker {
  /** `onOver` is told once the line is over by itself: said to its end, or not said at all. Not where a new line or `stop` cut it. */
  speak(text: string, locale: Locale, onOver?: () => void): void;
  stop(): void;
}

/** What the device keeps between visits. Anything unreadable comes back as null. */
export interface KeyValueStore {
  read(key: string): string | null;
  write(key: string, value: string): void;
}

/** The device's speaker for the game's sounds, loaded before they are needed. A new sound cuts the one playing. */
export interface SoundPlayer {
  /** Starts the sound at once. Answers how long until words may follow it, on its tail: 0 when it isn't played. */
  play(sound: Sound): number;
  stop(): void;
}

/** Says lines and stops saying them, after a sound if there is one. The client words the lines and hands the text to `Aloud`. */
export interface Voice {
  /** Whether the player has the sounds on. Off, the words say what a sound would have told (`heardOf`). */
  readonly playsSounds: boolean;
  say(lines: readonly Line[], sound?: Sound | null): void;
  stop(): void;
}

/** Runs something once, later. Answers what cancels it. */
export interface Timer {
  after(milliseconds: number, run: () => void): () => void;
}

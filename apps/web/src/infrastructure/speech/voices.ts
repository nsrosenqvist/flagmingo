import type { Language, Locale } from '@flags/countries';
import { languageSubtag } from '@flags/domain';

/** What the choice of a voice needs to know of one: the browser's `SpeechSynthesisVoice` and the phone's both tell it. */
export interface VoiceFacts {
  /** The language's tag (BCP 47); some browsers write `en_US`. */
  readonly lang: string;
  /** Whether it speaks without a network. */
  readonly localService: boolean;
  /** How good it sounds, higher better, where the device rates its voices (Android's `Voice.getQuality`, 100 to 500). */
  readonly quality?: number;
}

/** What a speaker asks of the country data: a language, for its voice. */
export interface SpokenLanguages {
  readonly languageOf: (locale: Locale) => Language;
}

/** The tag a voice for `locale` has (BCP 47), as its language says. */
export const spokenIn = (locale: Locale, { languageOf }: SpokenLanguages): string => languageOf(locale).voice;
/** A little slower than the voice's own pace: the listener is a child. */
export const RATE = 0.9;

/**
 * The voice for a language's tag (`spokenIn`): one of its exact tag, else one of its base language (pt-BR for pt-PT); the device's own first, then the best
 * sounding, then the device's order. Null for none: another language's voice would read the words wrong, so nothing is said.
 */
export function voiceFor<Voice extends VoiceFacts>(voices: readonly Voice[], spoken: string): Voice | null {
  const wanted = spoken.toLowerCase();
  const tag = (voice: Voice) => voice.lang.replace('_', '-').toLowerCase();
  const better = (a: Voice, b: Voice) => Number(b.localService) - Number(a.localService) || (b.quality ?? 0) - (a.quality ?? 0);
  const pick = (list: readonly Voice[]) => [...list].sort(better)[0] ?? null;
  return pick(voices.filter((v) => tag(v) === wanted)) ?? pick(voices.filter((v) => languageSubtag(v.lang) === languageSubtag(wanted)));
}

import { registerPlugin } from '@capacitor/core';
import type { Locale } from '@flags/countries';
import type { DeviceSpeaker } from '../../presentation/services';
import { HeldLine } from './HeldLine';
import { RATE, spokenIn, voiceFor, type SpokenLanguages, type VoiceFacts } from './voices';

/** A voice of the phone's speech engine that can speak now. */
export interface PhoneVoice extends VoiceFacts {
  readonly id: string;
}

/** The app's own plugin (`SpeechPlugin.kt`): the phone's speech engine. */
export interface SpeechPlugin {
  /** Asks for the event `voices`; an engine that is still starting tells it once it has. */
  list(): Promise<void>;
  /**
   * Says `text`, cutting the line before. `starting` when it couldn't, since the engine is starting over (another was chosen in the
   * phone's settings): it tells its voices again once it has.
   */
  speak(line: { readonly text: string; readonly voice: string; readonly rate: number; readonly line: number }): Promise<{ readonly starting: boolean }>;
  stop(): Promise<void>;
  /** Tells that the line with this number is over: said, cut, or given up. */
  addListener(event: 'over', listener: (told: { readonly line: number }) => void): Promise<unknown>;
  /** In the same order at every start; none when the phone has no speech engine. */
  addListener(event: 'voices', listener: (told: { readonly voices: readonly PhoneVoice[] }) => void): Promise<unknown>;
}

/**
 * The phone's own voice (ADR 0002): one line at a time, a new one cuts the old, and without a voice for the language nothing is said.
 * An app may speak before the first tap. A line asked for while the speech engine starts, or starts over, is kept, the newest only,
 * and said once the engine has told its voices.
 */
export class AndroidSpeaker implements DeviceSpeaker {
  /** Null while the engine starts. */
  private voices: readonly PhoneVoice[] | null = null;
  private readonly held = new HeldLine(
    () => this.voices !== null,
    (text, locale, onOver) => this.say(text, locale, onOver),
  );
  /** Counts the lines asked for and the stops: an answer about an older line than the last is no news. */
  private asked = 0;
  /** Told when the last line asked for is over by itself. */
  private onOver: (() => void) | undefined;
  private readonly listeners = new Set<() => void>();

  public constructor(
    private readonly languages: SpokenLanguages,
    private readonly plugin: SpeechPlugin = registerPlugin<SpeechPlugin>('Speech'),
  ) {
    void plugin.addListener('voices', ({ voices }) => this.listed(voices));
    void plugin.addListener('over', ({ line }) => {
      if (line === this.asked) this.onOver?.();
    });
    void plugin.list();
  }

  public speak(text: string, locale: Locale, onOver?: () => void): void {
    this.held.speak(text, locale, onOver);
  }

  public stop(): void {
    this.asked++;
    this.held.forget();
    void this.plugin.stop();
  }

  public hasVoice(locale: Locale): boolean | null {
    return this.voices === null ? null : this.voiceIn(locale) !== null;
  }

  public hasOwnVoice(locale: Locale): boolean | null {
    return this.voices === null ? null : (this.voiceIn(locale)?.localService ?? false);
  }

  /** The phone speaks without a tap: a line held while its engine starts is said once it has. */
  public waitsForTap(): boolean {
    return false;
  }

  public letSpeak(): void {}

  public onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private voiceIn(locale: Locale): PhoneVoice | null {
    return voiceFor(this.voices!, spokenIn(locale, this.languages));
  }

  private say(text: string, locale: Locale, onOver?: () => void): void {
    const voice = this.voiceIn(locale);
    if (voice === null) {
      this.stop();
      return onOver?.();
    }
    const line = ++this.asked;
    this.onOver = onOver;
    void this.plugin.speak({ text, voice: voice.id, rate: RATE, line }).then(({ starting }) => {
      if (!starting || line !== this.asked) return;
      this.voices = null;
      this.held.speak(text, locale, onOver);
    });
  }

  private listed(voices: readonly PhoneVoice[]): void {
    this.voices = voices;
    for (const listener of this.listeners) listener();
    this.held.release();
  }
}

import type { Locale } from '@flags/countries';
import type { DeviceSpeaker } from '../../presentation/services';
import { HeldLine } from './HeldLine';
import { RATE, spokenIn, voiceFor, type SpokenLanguages } from './voices';

/** The parts of the browser's speech synthesis the speaker uses. */
export type Synthesis = Pick<SpeechSynthesis, 'speak' | 'cancel' | 'getVoices'> & Partial<Pick<SpeechSynthesis, 'addEventListener' | 'removeEventListener'>>;

/** A line whose end never comes is over after this: far longer than it takes to say. */
const stuckAfterMs = (text: string): number => 4_000 + text.length * 200;

const browserSynthesis = (): Synthesis | null =>
  'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;

/**
 * The browser's voice (ADR 0002): one line at a time, a new one cuts the old. Without a voice for the language nothing is said, once
 * the browser has listed its voices: some list them late, and until then the language alone picks one.
 *
 * Browsers refuse to speak before the first tap. What was to be said before it is kept, the newest line only, and said at that tap,
 * unless the tap itself has something to say. A tap with nothing to say gets an empty line: Safari only lets later lines through once
 * one was said inside a tap.
 */
export class BrowserSpeaker implements DeviceSpeaker {
  /** Held until it ends: a browser may collect an utterance nobody holds, and its end is then never told. */
  private current: SpeechSynthesisUtterance | null = null;
  /** Told when `current` is over by itself. */
  private onOver: (() => void) | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Whether lines are said at once: from the first tap on, before the tapped control hears it. */
  private tapped = false;
  private waited = false;
  private readonly listeners = new Set<() => void>();
  private readonly held = new HeldLine(
    () => this.tapped,
    (text, locale, onOver) => this.say(text, locale, onOver),
  );

  public constructor(
    private readonly languages: SpokenLanguages,
    private readonly synthesis: Synthesis | null = browserSynthesis(),
    private readonly utterance: (text: string) => SpeechSynthesisUtterance = (text) => new SpeechSynthesisUtterance(text),
    page: EventTarget = window,
  ) {
    // Before the tapped control hears it, then after.
    page.addEventListener('click', () => (this.tapped = true), { capture: true, once: true });
    page.addEventListener('click', () => this.afterFirstTap(), { once: true });
  }

  public speak(text: string, locale: Locale, onOver?: () => void): void {
    this.held.speak(text, locale, onOver);
    this.tellWait();
  }

  public stop(): void {
    this.held.forget();
    this.tellWait();
    if (this.current === null) return;
    this.end(this.current);
    this.synthesis?.cancel();
  }

  public hasVoice(locale: Locale): boolean | null {
    const voice = this.voiceIn(locale);
    return voice === undefined ? null : voice !== null;
  }

  public hasOwnVoice(locale: Locale): boolean | null {
    const voice = this.voiceIn(locale);
    return voice === undefined ? null : voice !== null && voice.localService;
  }

  /** The voice that speaks the language; null for none, undefined while the browser hasn't listed its voices. */
  private voiceIn(locale: Locale): SpeechSynthesisVoice | null | undefined {
    if (this.synthesis === null) return null;
    const voices = this.synthesis.getVoices();
    return voices.length === 0 ? undefined : voiceFor(voices, spokenIn(locale, this.languages));
  }

  public waitsForTap(): boolean {
    return this.synthesis !== null && this.held.holds;
  }

  public onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    this.synthesis?.addEventListener?.('voiceschanged', listener);
    return () => {
      this.listeners.delete(listener);
      this.synthesis?.removeEventListener?.('voiceschanged', listener);
    };
  }

  /** The first click still opens the voice after it: whether Safari takes a touch without one for a tap isn't known. */
  public letSpeak(): void {
    if (this.tapped) return;
    this.tapped = true;
    this.afterFirstTap();
  }

  /** Tells the listeners where a line has started or stopped waiting for the first tap. */
  private tellWait(): void {
    if (this.waitsForTap() === this.waited) return;
    this.waited = !this.waited;
    for (const listener of this.listeners) listener();
  }

  private say(text: string, locale: Locale, onOver?: () => void): void {
    this.stop();
    const voice = this.voiceIn(locale);
    if (voice === null) return onOver?.();
    const line = this.utterance(text);
    line.lang = spokenIn(locale, this.languages);
    line.rate = RATE;
    if (voice !== undefined) line.voice = voice;
    this.start(line, onOver);
  }

  private afterFirstTap(): void {
    const released = this.held.release();
    this.tellWait();
    if (released || this.current !== null || this.synthesis === null) return;
    const silence = this.utterance(' ');
    silence.volume = 0;
    this.start(silence);
  }

  private start(line: SpeechSynthesisUtterance, onOver?: () => void): void {
    this.current = line;
    this.onOver = onOver;
    const over = (): void => this.end(line)?.();
    line.onend = over;
    line.onerror = over;
    this.timer = setTimeout(() => {
      this.stop();
      onOver?.();
    }, stuckAfterMs(line.text));
    this.synthesis!.speak(line);
  }

  /** The end of `line`: answers who is to be told, where it ended by itself. One that was cut tells its end late, when another is being said. */
  private end(line: SpeechSynthesisUtterance): (() => void) | undefined {
    if (this.current !== line) return undefined;
    this.current = null;
    clearTimeout(this.timer);
    return this.onOver;
  }
}

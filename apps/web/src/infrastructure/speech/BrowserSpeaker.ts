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
  private timer: ReturnType<typeof setTimeout> | undefined;
  private tapped = false;
  private waited = false;
  private readonly listeners = new Set<() => void>();
  private readonly held = new HeldLine(
    () => this.tapped,
    (text, locale) => this.say(text, locale),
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

  public speak(text: string, locale: Locale): void {
    this.held.speak(text, locale);
    this.tellWait();
  }

  public stop(): void {
    this.held.forget();
    this.tellWait();
    if (this.current === null) return;
    this.over(this.current);
    this.synthesis?.cancel();
  }

  public hasVoice(locale: Locale): boolean | null {
    if (this.synthesis === null) return false;
    const voices = this.synthesis.getVoices();
    return voices.length === 0 ? null : voiceFor(voices, spokenIn(locale, this.languages)) !== null;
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

  /** Tells the listeners where a line has started or stopped waiting for the first tap. */
  private tellWait(): void {
    if (this.waitsForTap() === this.waited) return;
    this.waited = !this.waited;
    for (const listener of this.listeners) listener();
  }

  private say(text: string, locale: Locale): void {
    this.stop();
    if (this.synthesis === null) return;
    const voices = this.synthesis.getVoices();
    const spoken = spokenIn(locale, this.languages);
    const voice = voiceFor(voices, spoken);
    if (voice === null && voices.length > 0) return;
    const line = this.utterance(text);
    line.lang = spoken;
    line.rate = RATE;
    if (voice !== null) line.voice = voice;
    this.start(line);
  }

  private afterFirstTap(): void {
    const released = this.held.release();
    this.tellWait();
    if (released || this.current !== null || this.synthesis === null) return;
    const silence = this.utterance(' ');
    silence.volume = 0;
    this.start(silence);
  }

  private start(line: SpeechSynthesisUtterance): void {
    this.current = line;
    line.onend = () => this.over(line);
    line.onerror = () => this.over(line);
    this.timer = setTimeout(() => this.stop(), stuckAfterMs(line.text));
    this.synthesis!.speak(line);
  }

  /** The end of `line`; one that was cut tells its end late, when another is being said. */
  private over(line: SpeechSynthesisUtterance): void {
    if (this.current !== line) return;
    this.current = null;
    clearTimeout(this.timer);
  }
}

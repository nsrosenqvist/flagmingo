import type { Locale } from '@flags/countries';
import type { SoundPlayer, Speaker, Timer } from './ports';
import type { Sound } from './spoken';

/**
 * All the game makes heard, one thing at a time: a sound, then words. A new one cuts what is playing, and words still waiting. The
 * player turns the words (`voiceOn`) and the sounds (`soundsOn`) on and off, each by itself.
 *
 * The device's side of what a session says, not a use case: the client words the lines and hands it the text.
 *
 * The words start on the sound's tail, not after its end: a speech engine takes a moment to begin, and a right answer moves on after
 * `PAUSE_MS`, so waiting for the end would leave a gap and the next question would cut the name off.
 */
export class Aloud {
  readonly #speaker: Speaker;
  readonly #sounds: SoundPlayer;
  readonly #timer: Timer;
  #waiting: (() => void) | null = null;
  #voiceOn = true;
  #soundsOn = true;

  constructor({ speaker, sounds, timer }: { speaker: Speaker; sounds: SoundPlayer; timer: Timer }) {
    this.#speaker = speaker;
    this.#sounds = sounds;
    this.#timer = timer;
  }

  /** Whether words are said, the player's setting. Turning it off cuts them, also those still waiting; a sound plays on. */
  get voiceOn(): boolean {
    return this.#voiceOn;
  }

  set voiceOn(on: boolean) {
    this.#voiceOn = on;
    if (!on) this.#stopWords();
  }

  /** Whether sounds are played, the player's setting. Turning it off cuts the one playing; words said or waiting are still said. */
  get soundsOn(): boolean {
    return this.#soundsOn;
  }

  set soundsOn(on: boolean) {
    this.#soundsOn = on;
    if (!on) this.#sounds.stop();
  }

  /**
   * Plays the sound, if any, and says the text on its tail; at once without a sound, or when it is turned off or can't be played.
   * Nothing to hear cuts nothing.
   */
  say(text: string, locale: Locale, sound: Sound | null = null): void {
    const words = this.#voiceOn ? text : '';
    const played = this.#soundsOn ? sound : null;
    if (words === '' && played === null) return;
    this.stop();
    const lead = played === null ? 0 : this.#sounds.play(played);
    if (words === '') return;
    if (lead <= 0) return this.#speaker.speak(words, locale);
    this.#waiting = this.#timer.after(lead, () => {
      this.#waiting = null;
      this.#speaker.speak(words, locale);
    });
  }

  stop(): void {
    this.#sounds.stop();
    this.#stopWords();
  }

  #stopWords(): void {
    this.#waiting?.();
    this.#waiting = null;
    this.#speaker.stop();
  }
}

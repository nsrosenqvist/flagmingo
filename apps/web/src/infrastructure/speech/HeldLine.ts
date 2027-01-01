import type { Locale } from '@flags/countries';

/**
 * What a speaker is asked to say before it can: the browser before the first tap, the phone while its engine starts. The newest line
 * only is kept, said once the speaker is ready, and forgotten when speech is stopped. A blank line says nothing and keeps nothing.
 */
export class HeldLine {
  private line: { readonly text: string; readonly locale: Locale; readonly onOver?: () => void } | null = null;

  /** `isReady` says whether the speaker can speak now; `say` speaks a line that isn't blank. */
  public constructor(
    private readonly isReady: () => boolean,
    private readonly say: (text: string, locale: Locale, onOver?: () => void) => void,
  ) {}

  /** Says `text` now, or keeps it in place of the one kept before. `onOver` goes with it (`Speaker.speak`). */
  public speak(text: string, locale: Locale, onOver?: () => void): void {
    if (text.trim() === '') return onOver?.();
    if (this.isReady()) return this.say(text, locale, onOver);
    this.line = { text, locale, onOver };
  }

  /** Whether a line is kept. */
  public get holds(): boolean {
    return this.line !== null;
  }

  public forget(): void {
    this.line = null;
  }

  /** The speaker has become ready: says the kept line, once. Whether there was one. */
  public release(): boolean {
    const { line } = this;
    this.line = null;
    if (line === null) return false;
    this.speak(line.text, line.locale, line.onOver);
    return true;
  }
}

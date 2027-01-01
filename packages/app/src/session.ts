import type { Level, ModeId, Progress, Random } from '@flags/domain';
import type { GameChoice } from './choice';
import type { CountryCatalog, KeyValueStore, Timer, Voice } from './ports';
import { readProgress, writeProgress } from './progressStore';
import { cueForEnd, cueOf, heardOf, linesForOpening, opened, type Cue, type Line } from './spoken';

/** What a game needs from outside. */
export interface GamePorts {
  readonly catalog: CountryCatalog;
  readonly random: Random;
  readonly timer: Timer;
  /** Silent while the player has turned it off, the words or the sounds: the device's side knows (`Aloud`). */
  readonly voice: Voice;
  readonly store: KeyValueStore;
}

/** How long a right answer, or two unlike cards, stay before the game goes on by itself. */
export const PAUSE_MS = 1500;
/**
 * After a right answer, or as the traveler leaves, how long a tap doesn't go on: a child's finger often comes down twice. It holds the
 * player's `next` only: the game going on by itself after its pause doesn't pass through it, whichever is longer.
 */
export const GO_ON_GUARD_MS = 600;

/** A game being played: what a screen shows, what a player does, and nothing to decide between them. */
export abstract class GameSession<View, Target> {
  readonly #ports: GamePorts;
  readonly #listeners = new Set<() => void>();
  #cancel: (() => void) | null = null;
  /** How long the pause that is running, or was cut short, lasts. */
  #wait = PAUSE_MS;
  /** Ends the moment in which a tap doesn't go on (`holdNext`); null outside it. */
  #guard: (() => void) | null = null;
  #cue: Cue = cueOf([]);
  #left = false;
  #resting = false;
  /** The progress from before this game, once it has been added to: what is kept again replaces what was. */
  #before: Progress | null = null;

  constructor(ports: GamePorts) {
    this.#ports = ports;
  }

  /** What to show now. A new object when something has changed. */
  abstract readonly view: View;

  /** What there was to say about the last thing that happened, for the screen to show in words: also with the voice off. */
  get said(): readonly Line[] {
    return this.#cue.shown;
  }

  /**
   * What the question bar holds now, for the screen to show in words: what the game asks, or what it said of the answer. Each game says
   * which; a press on the bar says it again (`repeat`).
   */
  abstract readonly asked: readonly Line[];

  /** Called after every change of `view` or `said`. Answers what ends it. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** An option, a country on the map, or a card. One that is inactive does nothing. */
  abstract tap(target: Target): void;

  /** A press on the question: says it again. */
  abstract repeat(): void;

  /**
   * The player goes on without waiting for the pause to end. Nothing while the player has something to answer, or in the first moment
   * after an answer where the game holds it (`holdNext`): a double tap is one answer.
   */
  next(): void {
    if (this.#guard === null) this.goOn();
  }

  /** The player's `next` does nothing for a moment (`GO_ON_GUARD_MS`). */
  protected holdNext(): void {
    this.#endGuard();
    this.#guard = this.#ports.timer.after(GO_ON_GUARD_MS, () => (this.#guard = null));
  }

  /** Back from a pause or gone, a tap is no second tap of the answer. */
  #endGuard(): void {
    this.#guard?.();
    this.#guard = null;
  }

  /** Goes on: at the pause's end, or at the player's `next`. Nothing while the player has something to answer. */
  protected abstract goOn(): void;

  /** The app goes out of sight: nothing is said or happens until `resume`. What was found is kept, should the app not come back. */
  pause(): void {
    if (this.#left) return;
    this.#resting = this.#cancel !== null;
    this.stopWaiting();
    this.#endGuard();
    this.#ports.voice.stop();
    this.keep();
  }

  /** Back in sight: a pause that was cut short starts over. */
  resume(): void {
    if (this.#left || !this.#resting) return;
    this.#resting = false;
    this.goOnSoon(this.#wait);
  }

  /** The player leaves, or the screen closes: nothing more is said or happens. What was found is kept. */
  leave(): void {
    if (this.#left) return;
    this.#left = true;
    this.keep();
    this.stopWaiting();
    this.#endGuard();
    this.#ports.voice.stop();
    this.#listeners.clear();
  }

  /** The player's progress with this game in it, as far as it has come. */
  protected abstract addedTo(progress: Progress): Progress;

  /** Keeps the progress: at the end, or when the player leaves before it. The game counts once, however often it is kept. */
  protected keep(): void {
    this.#before ??= readProgress(this.#ports.store);
    writeProgress(this.#ports.store, this.addedTo(this.#before));
  }

  protected get left(): boolean {
    return this.#left;
  }

  /** What there is to show and hear now: `said` becomes its words. */
  protected say(cue: Cue): void {
    this.#cue = cue;
    const { voice } = this.#ports;
    const { sound, spoken } = heardOf(cue, voice);
    if (sound !== null || spoken.length > 0) voice.say(spoken, sound);
  }

  /** The first thing a game says: on its first round, what was opened comes first (`linesForOpening`). */
  protected open({ level, region, firstRound }: GameChoice, mode: ModeId, cue: Cue): void {
    this.say(opened(firstRound ? linesForOpening(level, mode, region) : [], cue));
  }

  /** The last cue again, sound and all. */
  protected sayAgain(): void {
    this.say(this.#cue);
  }

  /** The game is over: it is kept, and the end is said, the same in every game. */
  protected finish(level: Level): void {
    this.keep();
    this.say(cueForEnd(level));
  }

  protected changed(): void {
    for (const listener of this.#listeners) listener();
  }

  /** Goes on by itself after the pause, unless the player does first. */
  protected goOnSoon(wait = PAUSE_MS): void {
    this.stopWaiting();
    this.#wait = wait;
    this.#cancel = this.#ports.timer.after(wait, () => {
      this.#cancel = null;
      this.goOn();
    });
  }

  protected stopWaiting(): void {
    this.#cancel?.();
    this.#cancel = null;
  }
}

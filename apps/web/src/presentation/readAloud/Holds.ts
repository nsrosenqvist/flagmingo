import type { Timer } from '@flags/app';
import { SLIDE } from '../map/taps';

/** How long a finger rests on a control before it is a hold: what phones take for one. */
export const HOLD_MS = 500;

interface Down<Target> {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly target: Target;
  isHeld: boolean;
}

/**
 * Tells a hold from a tap and a scroll, by the fingers' events: one finger that rests on a control for `HOLD_MS`, without sliding further
 * than a child's tap may (`SLIDE`), without a second finger, and without the browser taking it to scroll.
 */
export class Holds<Target> {
  #down: Down<Target> | null = null;
  #cancelWait = (): void => undefined;
  readonly #timer: Timer;
  readonly #held: (target: Target) => void;

  /** `held` is called as soon as it is a hold, the finger still down. */
  constructor(timer: Timer, held: (target: Target) => void) {
    this.#timer = timer;
    this.#held = held;
  }

  press(id: number, x: number, y: number, target: Target): void {
    this.cancel();
    this.#down = { id, x, y, target, isHeld: false };
    this.#cancelWait = this.#timer.after(HOLD_MS, () => this.hold());
  }

  move(id: number, x: number, y: number): void {
    const down = this.#down;
    if (down?.id === id && !down.isHeld && Math.hypot(x - down.x, y - down.y) > SLIDE) this.cancel();
  }

  /**
   * It is a hold now: the time is up, or the phone says so itself, whose own long press may be set shorter. A phone makes no click of a press
   * it took for a long one, so waiting for ours would leave a moment in which a press does nothing at all.
   */
  hold(): void {
    const down = this.#down;
    if (down === null || down.isHeld) return;
    this.#cancelWait();
    down.isHeld = true;
    this.#held(down.target);
  }

  /** The finger came up. Whether it was a hold, and so no press. */
  release(id: number): boolean {
    const down = this.#down;
    if (down?.id !== id) return false;
    this.cancel();
    return down.isHeld;
  }

  /** Its control is gone from the page before it was a hold. */
  forget(target: Target): void {
    if (this.#down?.target === target && !this.#down.isHeld) this.cancel();
  }

  /** Neither a hold nor a tap: a scroll, or a second finger. */
  cancel(): void {
    this.#cancelWait();
    this.#down = null;
  }
}

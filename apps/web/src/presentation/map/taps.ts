/** How far a finger may slide, in pixels, and still tap: a small child's does. The map pans only past it. */
export const SLIDE = 24;

interface Down {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** Another finger came down, it slid too far, or it was taken from the page: not a tap. */
  spoiled: boolean;
}

/**
 * Tells a tap from a pan or a pinch, by the pointers' events: one finger (or the main mouse button) that went down and up without a
 * second one, without sliding further than `SLIDE` and without being cancelled. The browser's own click allows a slide of only a few
 * pixels on a touch screen, so a child's tap would often be lost.
 */
export class Taps {
  private down: Down | null = null;
  private readonly pressed = new Set<number>();

  /** A pointer went down; `main` is false for a mouse's other buttons. */
  public press(id: number, x: number, y: number, main = true): void {
    this.pressed.add(id);
    if (this.pressed.size > 1 && this.down !== null) this.down.spoiled = true;
    else if (this.pressed.size === 1) this.down = { id, x, y, spoiled: !main };
  }

  public move(id: number, x: number, y: number): void {
    const down = this.down;
    if (down?.id === id && Math.hypot(x - down.x, y - down.y) > SLIDE) down.spoiled = true;
  }

  /** A pointer came up: where it went down, when that was a tap. */
  public release(id: number, x: number, y: number): { x: number; y: number } | null {
    this.move(id, x, y);
    this.pressed.delete(id);
    const down = this.down;
    if (down?.id !== id) return null;
    this.down = null;
    return down.spoiled ? null : { x: down.x, y: down.y };
  }

  public cancel(id: number): void {
    this.pressed.delete(id);
    if (this.down?.id === id) this.down = null;
  }
}

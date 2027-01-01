import {
  chooseLayout,
  earlierGames,
  paintAt,
  paintPart,
  pickColor,
  settlePaint,
  startPaint,
  viewOfPaint,
  withPaint,
  type Paint,
  type PaintGame,
  type PaintOutcome,
  type PaintView,
  type Progress,
} from '@flags/domain';
import { countriesOf, type GameChoice } from './choice';
import { readProgress } from './progressStore';
import { GameSession, type GamePorts } from './session';
import { cueForPaint, cueForPaintStep, cueOf, linesForPaint, type Line } from './spoken';

/**
 * What a player taps: a layout to choose by its index, a color, or the flag, at a point in its own units (`view.size`), drawn at
 * `unitsPerPx` of them to a pixel, or at a part by its index, for a keyboard.
 */
export type PaintTarget =
  | { readonly kind: 'layout'; readonly index: number }
  | { readonly kind: 'color'; readonly color: Paint }
  | { readonly kind: 'point'; readonly x: number; readonly y: number; readonly unitsPerPx: number }
  | { readonly kind: 'part'; readonly index: number };

/** Starts a round of coloring in flags: a mode whose definition's `play` is `paint`. */
export function playPaint(choice: GameChoice, ports: GamePorts): PaintSession {
  return new PaintSession(choice, ports);
}

export class PaintSession extends GameSession<PaintView, PaintTarget> {
  #game: PaintGame;
  #view: PaintView;

  constructor(choice: GameChoice, ports: GamePorts) {
    const { level } = choice;
    const { catalog, random } = ports;
    super(ports);
    this.#game = startPaint({
      level,
      countries: countriesOf(choice, catalog),
      designs: catalog.paintable,
      earlier: earlierGames(readProgress(ports.store)),
      random,
    });
    this.#view = viewOfPaint(this.#game);
    // Where there is nothing to color, the round is over before it starts.
    if (this.#view.over) this.finish(level);
    else this.open(choice, 'paint', cueForPaint(this.#view));
  }

  get view(): PaintView {
    return this.#view;
  }

  /** The flag to color, its layout first on hard. */
  get asked(): readonly Line[] {
    return linesForPaint(this.#view);
  }

  tap(target: PaintTarget): void {
    if (this.left) return;
    const { game, outcome } = this.#step(target);
    if (outcome.kind === 'ignored') return;
    this.#show(game);
    // Whatever the game will settle (a slip, the right layout cheered, a finished flag) settles after the pause: the domain says which.
    if (settlePaint(game) !== game) this.goOnSoon();
    this.say(cueForPaintStep(outcome));
    this.changed();
  }

  #step(target: PaintTarget): { game: PaintGame; outcome: PaintOutcome } {
    const game = this.#game;
    if (target.kind === 'layout') return chooseLayout(game, target.index);
    if (target.kind === 'color') return pickColor(game, target.color);
    if (target.kind === 'part') return paintPart(game, target.index);
    return paintAt(game, target.x, target.y, target.unitsPerPx);
  }

  /** Says the question again: the flag to color, or the end. */
  repeat(): void {
    if (this.left) return;
    if (this.#view.over) this.sayAgain();
    else this.say(cueForPaint(this.#view));
    this.changed();
  }

  protected goOn(): void {
    const settled = settlePaint(this.#game);
    if (this.left || settled === this.#game) return;
    const { at, stage } = this.#game;
    this.stopWaiting();
    this.#show(settled);
    // A part that went blank again is the player's to color: nothing is said of it. A flag to color, new or now laid out, is asked for.
    if (this.#view.over) this.finish(this.#view.level);
    else this.say(settled.at === at && settled.stage === stage ? cueOf([]) : cueForPaint(this.#view));
    this.changed();
  }

  #show(game: PaintGame): void {
    this.#game = game;
    this.#view = viewOfPaint(game);
  }

  protected addedTo(progress: Progress): Progress {
    return withPaint(progress, this.#game);
  }
}

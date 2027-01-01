import type { Locale } from '@flags/countries';
import {
  answer,
  answerTyped,
  earlierGames,
  next,
  startRound,
  viewOf,
  withRound,
  type AcceptedNames,
  type ModeId,
  type Outcome,
  type Progress,
  type Round,
  type RoundView,
} from '@flags/domain';
import { readProgress } from './progressStore';
import { countriesOf, type GameChoice } from './choice';
import { GameSession, type GamePorts } from './session';
import { cueForAnswer, cueForQuestion, linesForQuestion, type Line } from './spoken';

/** A round's choice. A written answer is compared with every country's name in `locale` (`CountryCatalog.acceptedNamesIn`). */
export interface RoundChoice extends GameChoice {
  readonly mode: ModeId;
  /** The language names are written in. */
  readonly locale: Locale;
}

/** Starts a round: a mode whose definition's `play` is `questions`. The first question is said at once, after the opening. */
export function playRound(choice: RoundChoice, ports: GamePorts): RoundSession {
  return new RoundSession(choice, ports);
}

export class RoundSession extends GameSession<RoundView, string> {
  readonly #names: AcceptedNames;
  #round: Round;
  #view: RoundView;

  constructor(choice: RoundChoice, ports: GamePorts) {
    const { mode, level, region, locale } = choice;
    super(ports);
    this.#names = ports.catalog.acceptedNamesIn(locale);
    const progress = readProgress(ports.store);
    this.#round = startRound({
      mode,
      level,
      countries: countriesOf(choice, ports.catalog),
      region: region.id,
      random: ports.random,
      options: progress.options[mode],
      earlier: earlierGames(progress),
    });
    this.#view = viewOf(this.#round);
    this.open(choice, mode, cueForQuestion(this.#view));
  }

  get view(): RoundView {
    return this.#view;
  }

  /** The question while it is open, without the opening said with the first; once it is answered, what was said of the answer, then the end. */
  get asked(): readonly Line[] {
    return this.#view.question !== null && this.#view.answered === null ? linesForQuestion(this.#view) : this.said;
  }

  tap(code: string): void {
    if (!this.left) this.#answered(answer(this.#round, code));
  }

  /** A written answer, when the player is done writing it. */
  type(text: string): void {
    if (!this.left) this.#answered(answerTyped(this.#round, text, this.#names));
  }

  /** The question again; once the round is over, the end. */
  repeat(): void {
    if (this.left) return;
    if (this.#view.over) this.sayAgain();
    else this.say(cueForQuestion(this.#view));
    this.changed();
  }

  protected goOn(): void {
    if (this.left || !this.#view.answered) return;
    this.stopWaiting();
    this.#show(next(this.#round));
    if (this.#view.over) this.finish(this.#view.level);
    else this.say(cueForQuestion(this.#view));
    this.changed();
  }

  #answered({ round, outcome }: { round: Round; outcome: Outcome }): void {
    if (outcome.kind === 'ignored') return;
    this.#show(round);
    if (outcome.kind === 'right') {
      this.goOnSoon();
      this.holdNext();
    }
    this.say(cueForAnswer(this.#view, outcome));
    this.changed();
  }

  #show(round: Round): void {
    this.#round = round;
    this.#view = viewOf(round);
  }

  protected addedTo(progress: Progress): Progress {
    return withRound(progress, this.#round);
  }
}

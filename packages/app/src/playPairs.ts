import type { CountryCode, Locale } from '@flags/countries';
import { dealtInPairs, earlierGames, settle, startPairs, turn, viewOfPairs, withPairs, type PairsGame, type PairsView, type Progress } from '@flags/domain';
import { countriesOf, type GameChoice } from './choice';
import { readProgress } from './progressStore';
import { GameSession, type GamePorts } from './session';
import { cueForCard, cueOf, type Line } from './spoken';

/** A game of pairs' choice. A game whose cards show names deals no country whose name in `locale` is too long for one (`CountryCatalog.tooLongForACardIn`). */
export interface PairsChoice extends GameChoice {
  /** The language the cards' names are in. */
  readonly locale: Locale;
}

/** Starts a game of pairs: a mode whose definition's `play` is `pairs`. A card is tapped by its index. */
export function playPairs(choice: PairsChoice, ports: GamePorts): PairsSession {
  return new PairsSession(choice, ports);
}

export class PairsSession extends GameSession<PairsView, number> {
  /** Every country the level can deal, wherever it is played: cards are laid out for the longest of their names, so every game's are alike. */
  readonly dealt: readonly CountryCode[];
  #game: PairsGame;
  #view: PairsView;

  constructor(choice: PairsChoice, ports: GamePorts) {
    const { level, locale } = choice;
    const { catalog, random } = ports;
    super(ports);
    const tooLongForACard = catalog.tooLongForACardIn(locale);
    this.dealt = dealtInPairs(level, catalog.countries, tooLongForACard).map(({ code }) => code);
    this.#game = startPairs({ level, countries: countriesOf(choice, catalog), tooLongForACard, earlier: earlierGames(readProgress(ports.store)), random });
    this.#view = viewOfPairs(this.#game);
    this.open(choice, 'pairs', cueOf([]));
  }

  get view(): PairsView {
    return this.#view;
  }

  /** What was said last: a card shows a flag, and only the voice would tell whose. The game's name while nothing has been: it asks nothing. */
  get asked(): readonly Line[] {
    return this.said.length > 0 ? this.said : [{ kind: 'game', mode: 'pairs' }];
  }

  tap(cardIndex: number): void {
    if (this.left) return;
    const { game, outcome } = turn(this.#game, cardIndex);
    if (outcome.kind === 'ignored') return;
    this.stopWaiting();
    this.#show(game);
    if (outcome.kind !== 'turned') this.goOnSoon();
    this.say(cueForCard(this.#view, outcome));
    this.changed();
  }

  /** Says the last thing again, sound and all, or what the bar holds while nothing has been said. */
  repeat(): void {
    if (this.left) return;
    if (this.said.length > 0) return this.sayAgain();
    this.say(cueOf(this.asked));
    this.changed();
  }

  protected goOn(): void {
    const settled = settle(this.#game);
    if (this.left || settled === this.#game) return;
    this.stopWaiting();
    this.#show(settled);
    // The cards turned back are secret again: so is what was said of them.
    if (settled.over) this.finish(this.#view.level);
    else this.say(cueOf([]));
    this.changed();
  }

  #show(game: PairsGame): void {
    this.#game = game;
    this.#view = viewOfPairs(game);
  }

  protected addedTo(progress: Progress): Progress {
    return withPairs(progress, this.#game);
  }
}

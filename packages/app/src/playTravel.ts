import {
  earlierGames,
  flyTo,
  goOnFrom,
  laidOut,
  land,
  onMap,
  questionsAhead,
  startTrip,
  turnTicket,
  viewOfTrip,
  withTrip,
  type MapSize,
  type Progress,
  type Random,
  type Trip,
  type TripView,
} from '@flags/domain';
import { countriesOf, type GameChoice } from './choice';
import { readProgress } from './progressStore';
import { GameSession, type GamePorts } from './session';
import { cueForLanding, cueForPress, cueForTicket, cueForTrip, linesForTrip, type Line } from './spoken';
import { TRIP_TIMES } from './tripTimes';

export interface TravelChoice extends GameChoice {
  /** The country the device is set to, if any: the trip starts there, where it is in the player's home region. */
  readonly own: string | null;
  /** Whether the traveler flies over the map. Not where the device asks for less motion: it is there at once. */
  readonly flies: boolean;
  /** The size of the map it is flown on, as it starts (`TravelSession.onMap`). */
  readonly map: MapSize;
}

/** What the question bar may come to hold (`TravelSession.askedAhead`). */
export interface AskedAhead {
  readonly lines: readonly Line[];
  readonly hasFlag: boolean;
}

/** Starts a trip: a mode whose definition's `play` is `travel`. A country on the map is tapped by its code. */
export function playTravel(choice: TravelChoice, ports: GamePorts): TravelSession {
  return new TravelSession(choice, ports);
}

export class TravelSession extends GameSession<TripView, string> {
  readonly #flies: boolean;
  readonly #random: Random;
  #trip: Trip;
  #view: TripView;

  constructor(choice: TravelChoice, ports: GamePorts) {
    const { level, region, home, own, flies, map } = choice;
    const { catalog, random, store } = ports;
    super(ports);
    this.#flies = flies;
    this.#random = random;
    const progress = readProgress(store);
    this.#trip = startTrip({
      level,
      countries: countriesOf(choice, catalog),
      bounds: region.bounds,
      home: catalog.countries.filter(({ code }) => home.countries.includes(code)),
      own,
      map,
      trips: progress.trips,
      options: progress.options.travel,
      random,
      earlier: earlierGames(progress),
    });
    this.#view = viewOfTrip(this.#trip);
    // Where there is nowhere to fly, the trip is over before it starts.
    if (this.#view.stage === 'over') this.finish(level);
    else this.open(choice, 'travel', cueForTrip(this.#view));
  }

  get view(): TripView {
    return this.#view;
  }

  /** Where to fly, until the traveler is there; then what was said of it, and at last the end. */
  get asked(): readonly Line[] {
    const { stage } = this.#view;
    return stage === 'landed' || stage === 'over' ? this.said : linesForTrip(this.#view);
  }

  /**
   * All that the question bar may come to hold on this trip, and whether a flag stands beside it: a screen keeps room for the longest, so
   * that the map under it stands still. They name the countries ahead, which are answers: for measuring only, never to be shown or said.
   */
  get askedAhead(): readonly AskedAhead[] {
    return questionsAhead(this.#trip).map((ahead) => ({
      lines: ahead.stage === 'landed' ? cueForLanding({ kind: 'arrived', code: ahead.question.code }).shown : linesForTrip(ahead),
      hasFlag: ahead.question.showsFlag,
    }));
  }

  /** The size the map came to have as the trip starts, the bar over it as high as the trip's lines make it: the first countries are chosen for that. */
  laidOut(map: MapSize): void {
    this.#show(laidOut(this.#trip, map, this.#random));
    this.changed();
  }

  /** The map has another size, as where a phone is turned: the next asks are chosen for it. The countries of this one stay as they are. */
  onMap(map: MapSize): void {
    this.#trip = onMap(this.#trip, map);
  }

  protected press(code: string): void {
    const { trip, outcome } = flyTo(this.#trip, code);
    if (outcome.kind === 'ignored') return;
    this.#show(trip);
    if (outcome.kind === 'left') this.#takeOff();
    else this.say(cueForPress(this.#view, outcome));
    this.changed();
  }

  /** A press on the question: turns the ticket, over or up again; else says the ask again, and once the trip is over, the end. */
  repeat(): void {
    if (this.left) return;
    const turned = turnTicket(this.#trip);
    if (turned !== this.#trip) {
      this.#show(turned);
      this.say(cueForTicket(this.#view));
      // The button that turns it lies on the map, and is gone: a finger that comes down twice would press a country.
      this.holdTap();
    } else if (this.#view.stage === 'over') this.sayAgain();
    else this.say(cueForTrip(this.#view));
    this.changed();
  }

  /** On the way, at the landing; once landed, at the next ask, or at the end. */
  protected goOn(): void {
    const { stage } = this.#view;
    if (this.left || (stage !== 'flying' && stage !== 'landed')) return;
    this.stopWaiting();
    if (stage === 'flying') this.#land();
    else this.#goOn();
    this.changed();
  }

  /** The traveler has left: it lands when the flight is over, at a press before that, or at once where nothing flies. */
  #takeOff(): void {
    if (!this.#flies) return this.#land();
    this.goOnSoon(TRIP_TIMES.flight);
    this.holdNext(TRIP_TIMES.doubleTap);
  }

  #land(): void {
    const { trip, outcome } = land(this.#trip);
    this.#show(trip);
    this.goOnSoon(TRIP_TIMES.landed);
    this.holdNext(TRIP_TIMES.doubleTap);
    this.say(cueForLanding(outcome));
  }

  #goOn(): void {
    this.#show(goOnFrom(this.#trip, this.#random));
    if (this.#view.stage === 'over') this.finish(this.#view.level);
    else this.say(cueForTrip(this.#view));
  }

  #show(trip: Trip): void {
    this.#trip = trip;
    this.#view = viewOfTrip(trip);
  }

  protected addedTo(progress: Progress): Progress {
    return withTrip(progress, this.#trip);
  }
}

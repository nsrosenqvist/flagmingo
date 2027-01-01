import type { TripView } from '@flags/domain';
import type { Traveler } from '../../map/board';
import type { CountryState } from '../../map/looks';

/** What the map shows of a trip, as `QuizMap` takes it. */
export interface TravelBoard {
  readonly states: Readonly<Record<string, CountryState>>;
  /** The countries to press, lit up. */
  readonly lit: readonly string[];
  /** Those of them that show their flag. */
  readonly flagged: readonly string[];
  readonly traveler: Traveler;
}

/**
 * The one place a trip becomes a map: the countries to press lit up, or pointed out, the ones the trip has been to with their flags, and the
 * traveler, who flies for `flightMs`.
 */
export function travelBoardOf({ places, question, traveler }: Pick<TripView, 'places' | 'question' | 'traveler'>, flightMs: number): TravelBoard {
  const hinted = question?.hint ? question.code : null;
  const open = places.filter(({ isOpen }) => isOpen);
  return {
    states: Object.fromEntries(places.map(({ code, isOpen }) => [code, !isOpen ? 'found' : code === hinted ? 'hint' : 'open'])),
    lit: open.map(({ code }) => code),
    flagged: open.filter(({ showsFlag }) => showsFlag).map(({ code }) => code),
    traveler: { at: traveler.at, from: traveler.from, flightMs: traveler.flying ? flightMs : null },
  };
}

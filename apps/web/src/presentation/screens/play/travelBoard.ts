import type { TripView } from '@flags/domain';
import type { Traveler } from '../../map/board';
import type { CountryState } from '../../map/looks';

/** What the map shows of a trip, as `QuizMap` takes it. */
export interface TravelBoard {
  readonly states: Readonly<Record<string, CountryState>>;
  /** The countries to press, where they are lit up. */
  readonly lit: readonly string[];
  /** The countries that were pressed and weren't the one: each shows whose it is. */
  readonly flagged: readonly string[];
  readonly traveler: Traveler;
}

/**
 * The one place a trip becomes a map: the countries to press, lit up where they are few, or pointed out; the wrong ones; where the trip
 * has come to; and the traveler, who flies for `flightMs`. Where it starts is only the dot: its country looks like those round it, plain land
 * where a few are lit up, and open where all are.
 */
export function travelBoardOf(
  { places, question, traveler, lights }: Pick<TripView, 'places' | 'question' | 'traveler' | 'lights'>,
  flightMs: number,
): TravelBoard {
  const hinted = question?.hint ? question.code : null;
  const codesIn = (which: TripView['places'][number]['state']): string[] => places.filter(({ state }) => state === which).map(({ code }) => code);
  return {
    states: Object.fromEntries(
      places.flatMap(({ code, state }): [string, CountryState][] => {
        if (state === 'start') return lights ? [] : [[code, 'open']];
        return [[code, code === hinted ? 'hint' : state]];
      }),
    ),
    lit: lights ? codesIn('open') : [],
    flagged: codesIn('wrong'),
    traveler: { at: traveler.at, from: traveler.from, flightMs: traveler.flying ? flightMs : null },
  };
}

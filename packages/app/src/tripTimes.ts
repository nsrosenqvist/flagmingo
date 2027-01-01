import { DOUBLE_TAP_MS } from './session';

/**
 * How long each thing on a trip takes, in milliseconds: all of a trip's pace is here. From a press to the next ask it is `flight` and then
 * `landed`, and the map moves (`camera`) as that ask is said.
 */
export const TRIP_TIMES = {
  /** A flight, near or far. */
  flight: 1000,
  /** How long the traveler stands where it landed before the trip goes on: long enough to hear the country's name. */
  landed: 1200,
  /** How long after a press another on the map neither lands a flight nor goes on: the second of a double tap. */
  doubleTap: DOUBLE_TAP_MS,
  /** How long the map takes to where the next countries are. They can be pressed all the while. */
  camera: 600,
} as const;

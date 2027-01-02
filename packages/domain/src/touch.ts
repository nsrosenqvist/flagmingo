/**
 * How far from a target, in screen pixels, a child's tap still means it: half a finger, so that a target in play is at least twice it
 * across (docs/ui.md). Every board that takes a tap near a thing reads it here: coloring in's parts, and the map's countries.
 */
export const FINGER_REACH_PX = 28;

/** A finger's target: the least a thing to tap is across, in screen pixels, twice a finger's reach. Cards on a board, and countries. */
export const FINGER_TARGET_PX = 2 * FINGER_REACH_PX;

/**
 * The one exception: how high a name to choose from is at least, where four of them don't fit a low screen at a target's height each (a
 * phone held sideways). A name a little lower is easier on a child than one out of sight, it is as wide as half the screen, and the gap
 * to the next stays. 48 px is what Android asks of a target.
 */
export const LOW_NAME_PX = 48;

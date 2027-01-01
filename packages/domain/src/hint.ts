/** When the right one is pointed out, in every game that does: one rule, so that no child presses on alone (ADR 0002). */

const WRONG_BEFORE_HINT = 2;
/** With no more than these left to choose from, one wrong is enough: the other would only be pressed to be rid of it. */
const LEFT_BEFORE_HINT = 2;

/** Whether it is, after `wrong` wrong ones. `left` is how many are still there to press, the right one too, where a game counts them. */
export const isPointedOut = (wrong: number, left = Infinity): boolean => wrong >= WRONG_BEFORE_HINT || (wrong > 0 && left <= LEFT_BEFORE_HINT);

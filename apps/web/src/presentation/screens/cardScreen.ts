import type { Cards } from '../components/game/boardGrid';
import { CHOICE_CARD } from '../components/ui/choiceCard';

/** The narrowest a big card stands on a screen of them, in rem: about a phone's, whose names are read at two to a row. */
export const LEAST_CARD = 10;

/**
 * How a screen of `count` big cards (`ChoiceCard`, CardScreen.vue) lays them out by the board's one rule (`gridFor`): each its picture
 * over its name, at least `LEAST_CARD` wide, a short last row centered, and rows that scroll where they can't all be that wide on the
 * screen. `rem` is the root font's size and `gap` the board's, in pixels.
 */
export const cardsOf = (count: number, rem: number, gap: number): Cards => ({
  count,
  gap,
  padding: 0,
  border: CHOICE_CARD.border,
  least: { width: LEAST_CARD * rem, height: 0 },
  picture: { shape: CHOICE_CARD.picture },
  caption: CHOICE_CARD.caption * rem,
  shortRow: true,
  scroll: true,
});

import type { Cards, Size } from '../components/game/boardGrid';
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

/** How much of a card alone its name takes beside the picture, at least (ChoiceCard.vue's `min-w-2/5`), and how low such a card may be, in rem. */
const NAME_BESIDE = 2 / 5;
const LEAST_BESIDE = 5;

/**
 * How high a card alone in `room` is where its picture is drawn larger with the name beside it than over it, as on a phone held sideways:
 * all the height there is. Null where the picture stands over the name.
 */
export function besideIn({ width, height }: Size, rem: number): number | null {
  const inner = { width: width - 2 * CHOICE_CARD.border, height: height - 2 * CHOICE_CARD.border };
  const over = Math.min(inner.width, (inner.height - CHOICE_CARD.caption * rem) * CHOICE_CARD.picture);
  const beside = Math.min(inner.width * (1 - NAME_BESIDE), inner.height * CHOICE_CARD.picture);
  return beside > over ? Math.max(height, LEAST_BESIDE * rem) : null;
}

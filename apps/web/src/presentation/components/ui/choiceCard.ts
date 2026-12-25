/**
 * A big choice's sizes (`ChoiceCard`), the one source for them: its border (px), the shape of its picture (width over height), and the
 * height its name has at least (rem), two lines of a label. `CardScreen` lays the cards out by them and gives them to the cards.
 */
export const CHOICE_CARD = { border: 2, picture: 4 / 3, caption: 4 } as const;

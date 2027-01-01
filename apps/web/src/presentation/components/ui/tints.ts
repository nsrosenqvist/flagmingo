/**
 * The tints a card's picture may lie on (`ChoiceCard`'s `tint`): styles.css's `tint-*` roles, light and dark, each one a picture's `on-tint`
 * shows on (test/styles.test.ts). The class is written whole, so that Tailwind finds it.
 */
export const TINTS = {
  flamingo: 'bg-tint-flamingo',
  sun: 'bg-tint-sun',
  ocean: 'bg-tint-ocean',
  leaf: 'bg-tint-leaf',
  orange: 'bg-tint-orange',
  grape: 'bg-tint-grape',
  teal: 'bg-tint-teal',
  lime: 'bg-tint-lime',
  orchid: 'bg-tint-orchid',
} as const;
export type Tint = keyof typeof TINTS;

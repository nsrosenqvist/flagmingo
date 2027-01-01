import type { ModeId } from '@flags/domain';
import type { Tint } from '../components/ui/tints';

/**
 * Each game's color on the home screen: the ground of its card's picture (ChoiceCard `tint`). Every game has its own; no two
 * share it.
 */
export const MODE_TINTS: Readonly<Record<ModeId, Tint>> = {
  'find-flag': 'flamingo',
  'which-flag': 'sun',
  'map-find': 'ocean',
  pairs: 'leaf',
  explore: 'orange',
  paint: 'grape',
  'name-flag': 'lime',
  'name-country': 'teal',
  travel: 'orchid',
};

import type { FlagDesign } from '../src/index';

/** Flags drawn part by part, as the country data describes them. */
export const SE: FlagDesign = {
  code: 'SE',
  size: [16, 10],
  shades: { blue: '#006aa7', yellow: '#fecc00' },
  layout: { kind: 'cross', field: 'blue', crosses: [{ color: 'yellow', x: [5, 7], y: [4, 6] }] },
};
export const NO: FlagDesign = {
  code: 'NO',
  size: [1100, 800],
  shades: { red: '#ef2b2d', white: '#ffffff', blue: '#002868' },
  layout: {
    kind: 'cross',
    field: 'red',
    crosses: [
      { color: 'white', x: [300, 500], y: [300, 500] },
      { color: 'blue', x: [350, 450], y: [350, 450] },
    ],
  },
};
export const CH: FlagDesign = {
  code: 'CH',
  size: [320, 320],
  shades: { red: '#d52b1e', white: '#ffffff' },
  layout: { kind: 'cross', field: 'red', crosses: [{ color: 'white', x: [130, 190], y: [130, 190], box: [60, 60, 260, 260] }] },
};
export const DE: FlagDesign = {
  code: 'DE',
  size: [5, 3],
  shades: { black: '#000000', red: '#dd0000', yellow: '#ffce00' },
  layout: {
    kind: 'horizontal',
    stripes: [
      { color: 'black', size: 1 },
      { color: 'red', size: 1 },
      { color: 'yellow', size: 1 },
    ],
  },
};
export const FR: FlagDesign = {
  code: 'FR',
  size: [3, 2],
  shades: { blue: '#002395', white: '#ffffff', red: '#ed2939' },
  layout: {
    kind: 'vertical',
    stripes: [
      { color: 'blue', size: 1 },
      { color: 'white', size: 1 },
      { color: 'red', size: 1 },
    ],
  },
};
export const JP: FlagDesign = {
  code: 'JP',
  size: [900, 600],
  shades: { white: '#ffffff', red: '#bc002d' },
  layout: { kind: 'disc', field: 'white', disc: { color: 'red', cx: 450, cy: 300, r: 180 } },
};
export const BW: FlagDesign = {
  code: 'BW',
  size: [36, 24],
  shades: { blue: '#75aadb', white: '#ffffff', black: '#000000' },
  layout: {
    kind: 'horizontal',
    stripes: [
      { color: 'blue', size: 9 },
      { color: 'white', size: 1 },
      { color: 'black', size: 4 },
      { color: 'white', size: 1 },
      { color: 'blue', size: 9 },
    ],
  },
};
export const DESIGNS = [SE, NO, CH, DE, FR, JP, BW];

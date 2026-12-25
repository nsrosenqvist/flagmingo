import type { CountryCode } from './index';

/**
 * The flags a child can color in, each described part by part, in the shape of the game's `FlagDesign` (packages/domain), which
 * defines the colors a part can have and what each field means: the web app's adapter hands these over as those, so a description out
 * of that shape doesn't build. Hand-written from the flags in `generated/flags` and checked against them by `test/paintable.test.ts`
 * (the same colors where the parts are, the same proportions). Only flags without an emblem are here.
 */

type Size = readonly [number, number];

/** Stripes of one size. */
const stripes = <const Kind extends string, const Color extends string>(kind: Kind, size: number, colors: readonly Color[]) => ({
  kind,
  stripes: colors.map((color) => ({ color, size })),
});

const flag = <const Shades, const Layout>(code: CountryCode, size: Size, shades: Shades, layout: Layout) => ({ code, size, shades, layout });

/** A cross whose bars are centered on the same lines, each layer narrower than the one behind. */
const nordic = <const Color extends string>(field: Color, x: number, y: number, layers: readonly (readonly [Color, number])[]) => ({
  kind: 'cross' as const,
  field,
  crosses: layers.map(([color, width]) => ({ color, x: [x - width / 2, x + width / 2] as const, y: [y - width / 2, y + width / 2] as const })),
});

export const PAINTABLE_FLAGS = [
  // Crosses
  flag('SE', [16, 10], { blue: '#006aa7', yellow: '#fecc00' }, nordic('blue', 6, 5, [['yellow', 2]])),
  flag(
    'NO',
    [1100, 800],
    { red: '#ef2b2d', white: '#ffffff', blue: '#002868' },
    nordic('red', 400, 400, [
      ['white', 200],
      ['blue', 100],
    ]),
  ),
  flag('DK', [370, 280], { red: '#c60c30', white: '#ffffff' }, nordic('red', 140, 140, [['white', 40]])),
  flag('FI', [1800, 1100], { white: '#ffffff', blue: '#003580' }, nordic('white', 650, 550, [['blue', 300]])),
  flag(
    'IS',
    [2500, 1800],
    { blue: '#003897', white: '#ffffff', red: '#d72828' },
    nordic('blue', 900, 900, [
      ['white', 400],
      ['red', 200],
    ]),
  ),
  flag(
    'CH',
    [320, 320],
    { red: '#d52b1e', white: '#ffffff' },
    { kind: 'cross', field: 'red', crosses: [{ color: 'white', x: [130, 190], y: [130, 190], box: [60, 60, 260, 260] }] },
  ),
  // A disc
  flag('JP', [900, 600], { white: '#ffffff', red: '#bc002d' }, { kind: 'disc', field: 'white', disc: { color: 'red', cx: 450, cy: 300, r: 180 } }),
  flag('BD', [20, 12], { green: '#006a4e', red: '#f42a41' }, { kind: 'disc', field: 'green', disc: { color: 'red', cx: 9, cy: 6, r: 4 } }),
  flag('PW', [800, 500], { blue: '#4aadd6', yellow: '#ffde00' }, { kind: 'disc', field: 'blue', disc: { color: 'yellow', cx: 350, cy: 250, r: 150 } }),
  // Stripes across
  flag('DE', [5, 3], { black: '#000000', red: '#dd0000', yellow: '#ffce00' }, stripes('horizontal', 1, ['black', 'red', 'yellow'])),
  flag('PL', [16, 10], { white: '#ffffff', red: '#dc143c' }, stripes('horizontal', 5, ['white', 'red'])),
  flag('NL', [9, 6], { red: '#ae1c28', white: '#ffffff', blue: '#21468b' }, stripes('horizontal', 2, ['red', 'white', 'blue'])),
  flag('AT', [900, 600], { red: '#ed2939', white: '#ffffff' }, stripes('horizontal', 200, ['red', 'white', 'red'])),
  flag('EE', [33, 21], { blue: '#4891d9', black: '#000000', white: '#ffffff' }, stripes('horizontal', 7, ['blue', 'black', 'white'])),
  flag(
    'LV',
    [1200, 600],
    { red: '#9e3039', white: '#ffffff' },
    {
      kind: 'horizontal',
      stripes: [
        { color: 'red', size: 240 },
        { color: 'white', size: 120 },
        { color: 'red', size: 240 },
      ],
    },
  ),
  flag('LT', [5, 3], { yellow: '#fdb913', green: '#006a44', red: '#c1272d' }, stripes('horizontal', 1, ['yellow', 'green', 'red'])),
  flag('UA', [1200, 800], { blue: '#005bbb', yellow: '#ffd500' }, stripes('horizontal', 400, ['blue', 'yellow'])),
  flag('RU', [9, 6], { white: '#ffffff', blue: '#0039a6', red: '#d52b1e' }, stripes('horizontal', 2, ['white', 'blue', 'red'])),
  flag(
    'TH',
    [900, 600],
    { red: '#a51931', white: '#f4f5f8', blue: '#2d2a4a' },
    {
      kind: 'horizontal',
      stripes: [
        { color: 'red', size: 100 },
        { color: 'white', size: 100 },
        { color: 'blue', size: 200 },
        { color: 'white', size: 100 },
        { color: 'red', size: 100 },
      ],
    },
  ),
  flag('HU', [6, 3], { red: '#cd2a3e', white: '#ffffff', green: '#436f4d' }, stripes('horizontal', 1, ['red', 'white', 'green'])),
  flag('BG', [5, 3], { white: '#ffffff', green: '#00966e', red: '#d62612' }, stripes('horizontal', 1, ['white', 'green', 'red'])),
  flag('LU', [1000, 600], { red: '#ed2939', white: '#ffffff', blue: '#00a1de' }, stripes('horizontal', 200, ['red', 'white', 'blue'])),
  flag(
    'CO',
    [6, 4],
    { yellow: '#fcd116', blue: '#003893', red: '#ce1126' },
    {
      kind: 'horizontal',
      stripes: [
        { color: 'yellow', size: 2 },
        { color: 'blue', size: 1 },
        { color: 'red', size: 1 },
      ],
    },
  ),
  flag('AM', [1200, 600], { red: '#d90012', blue: '#0033a0', orange: '#f2a800' }, stripes('horizontal', 200, ['red', 'blue', 'orange'])),
  flag('ID', [3, 2], { red: '#ce1126', white: '#ffffff' }, stripes('horizontal', 1, ['red', 'white'])),
  flag('GA', [400, 300], { green: '#009e60', yellow: '#fcd116', blue: '#3a75c4' }, stripes('horizontal', 100, ['green', 'yellow', 'blue'])),
  flag('SL', [450, 300], { green: '#1eb53a', white: '#ffffff', blue: '#0072c6' }, stripes('horizontal', 100, ['green', 'white', 'blue'])),
  flag('YE', [450, 300], { red: '#ce1126', white: '#ffffff', black: '#000000' }, stripes('horizontal', 100, ['red', 'white', 'black'])),
  flag(
    'BW',
    [36, 24],
    { blue: '#75aadb', white: '#ffffff', black: '#000000' },
    {
      kind: 'horizontal',
      stripes: [
        { color: 'blue', size: 9 },
        { color: 'white', size: 1 },
        { color: 'black', size: 4 },
        { color: 'white', size: 1 },
        { color: 'blue', size: 9 },
      ],
    },
  ),
  flag('MU', [6, 4], { red: '#ea2839', blue: '#1a206d', yellow: '#ffd500', green: '#00a551' }, stripes('horizontal', 1, ['red', 'blue', 'yellow', 'green'])),
  // Stripes down
  flag('IE', [600, 300], { green: '#169b62', white: '#ffffff', orange: '#ff883e' }, stripes('vertical', 200, ['green', 'white', 'orange'])),
  flag('FR', [3, 2], { blue: '#002395', white: '#ffffff', red: '#ed2939' }, stripes('vertical', 1, ['blue', 'white', 'red'])),
  flag('IT', [3, 2], { green: '#009246', white: '#ffffff', red: '#ce2b37' }, stripes('vertical', 1, ['green', 'white', 'red'])),
  flag('BE', [450, 390], { black: '#000000', yellow: '#fae042', red: '#ed2939' }, stripes('vertical', 150, ['black', 'yellow', 'red'])),
  flag('RO', [3, 2], { blue: '#002b7f', yellow: '#fcd116', red: '#ce1126' }, stripes('vertical', 1, ['blue', 'yellow', 'red'])),
  flag('NG', [6, 3], { green: '#008751', white: '#ffffff' }, stripes('vertical', 2, ['green', 'white', 'green'])),
  flag('CI', [450, 300], { orange: '#f77f00', white: '#ffffff', green: '#009e60' }, stripes('vertical', 150, ['orange', 'white', 'green'])),
  flag('ML', [450, 300], { green: '#14b53a', yellow: '#fcd116', red: '#ce1126' }, stripes('vertical', 150, ['green', 'yellow', 'red'])),
  flag('GN', [3, 2], { red: '#ce1126', yellow: '#fcd116', green: '#009460' }, stripes('vertical', 1, ['red', 'yellow', 'green'])),
];

export type PaintableFlag = (typeof PAINTABLE_FLAGS)[number];

/** The flag's description, if it is one a child can color in. */
export function paintableOf(code: CountryCode): PaintableFlag | undefined {
  return PAINTABLE_FLAGS.find((candidate) => candidate.code === code);
}

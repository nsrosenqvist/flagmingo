import { describe, expect, it } from 'vitest';
import {
  chooseLayout,
  colorsOf,
  definitionOf,
  NO_PROGRESS,
  outlineOf,
  PAINT_SHADES,
  PAINTS,
  paintAt,
  paintPart,
  pickColor,
  settlePaint,
  startPaint,
  viewOfPaint,
  withPaint,
  type CountryFacts,
  type FlagDesign,
  type Level,
  type PaintGame,
  type Tier,
} from '../src/index';
import { DESIGNS, NO } from './designs';
import { seeded } from './fixtures';

/** The designs' countries and more of each, the first ones tier 1: twelve flags in all. */
const more = (design: FlagDesign, index: number): FlagDesign => ({ ...design, code: `${design.code}${index}` });
const ALL_DESIGNS = [...DESIGNS, ...DESIGNS.slice(0, 5).map(more)];
const tierOf = (index: number): Tier => (index < 7 ? 1 : index < 10 ? 2 : 3);
const COUNTRIES: CountryFacts[] = ALL_DESIGNS.map(({ code }, index) => ({ code, tier: tierOf(index), lookalikes: [] }));

const start = (level: Level, seed = 1) => startPaint({ level, countries: COUNTRIES, designs: ALL_DESIGNS, random: seeded(seed) });

/** Colors the flag being played right, part by part. */
function paintRight(game: PaintGame): PaintGame {
  const design = game.flags[game.at]!.design;
  let each = game;
  colorsOf(design).forEach((color, part) => {
    each = paintPart(pickColor(each, color).game, part).game;
  });
  return each;
}

/** Chooses the flag's own layout and waits out the cheer. */
function chooseRight(game: PaintGame): PaintGame {
  const flag = game.flags[game.at]!;
  return settlePaint(chooseLayout(game, flag.layouts.indexOf(flag.design.layout.kind)).game);
}

describe('coloring in flags', () => {
  it.each([
    ['easy', 5, 3, true, 'own', false],
    ['medium', 10, 5, false, 'all', false],
    ['hard', 10, 5, false, 'all', true],
  ] as const)('%s colors %i flags of up to %i parts', (level, flags, parts, model, palette, chooses) => {
    expect(definitionOf('paint', level)).toMatchObject({ play: 'paint', flags, parts, model, palette, chooseLayout: chooses, regions: ['world'] });
  });

  it('colors on easy only flags of few parts, the best known ones first', () => {
    for (let seed = 1; seed < 20; seed++) {
      const game = start('easy', seed);
      expect(game.flags).toHaveLength(5);
      for (const { design } of game.flags) expect(['SE', 'NO', 'CH', 'DE', 'FR', 'JP']).toContain(design.code);
    }
    expect(start('hard').flags).toHaveLength(10);
    expect(start('hard').flags.some(({ design }) => design.code === 'BW')).toBe(true);
  });

  it('leaves out a flag with a part too thin for a finger', () => {
    const sliver: FlagDesign = {
      code: 'XX',
      size: [100, 100],
      shades: {},
      layout: {
        kind: 'horizontal',
        stripes: [
          { color: 'red', size: 1 },
          { color: 'white', size: 99 },
        ],
      },
    };
    const game = startPaint({ level: 'hard', countries: [{ code: 'XX', tier: 1, lookalikes: [] }], designs: [sliver], random: seeded(1) });
    expect(game.flags).toEqual([]);
  });

  it('has no flags to color where there are no designs, and is over at once', () => {
    const game = startPaint({ level: 'medium', countries: COUNTRIES, designs: [], random: seeded(1) });
    expect(viewOfPaint(game)).toMatchObject({ over: true, code: null, flags: 0, parts: [], palette: [] });
    expect(settlePaint(game)).toBe(game);
  });

  it('offers on easy the flag’s own colors, in its shades, and two others', () => {
    for (let seed = 1; seed < 20; seed++) {
      const game = start('easy', seed);
      const { palette } = viewOfPaint(game);
      const { design } = game.flags[0]!;
      const own = colorsOf(design);
      expect(palette).toHaveLength(new Set(own).size + 2);
      expect(palette.map((swatch) => swatch.color)).toEqual(PAINTS.filter((color) => palette.some((swatch) => swatch.color === color)));
      for (const { color, shade } of palette) expect(shade).toBe(own.includes(color) ? design.shades[color] : PAINT_SHADES[color]);
    }
  });

  it('offers on medium and hard every color, in shades that are the same for every flag', () => {
    for (const level of ['medium', 'hard'] as const) {
      const game = start(level);
      expect(game.flags.every((flag) => flag.palette.length === PAINTS.length)).toBe(true);
      expect(game.flags[0]!.palette).toEqual(PAINTS.map((color) => ({ color, shade: PAINT_SHADES[color], name: color })));
    }
  });

  it('colors a part in its own color, and shows its own for a moment where another was picked', () => {
    let game = start('medium');
    const design = game.flags[0]!.design;
    const [first] = colorsOf(design);
    const other = PAINTS.find((color) => !colorsOf(design).includes(color))!;
    expect(viewOfPaint(game)).toMatchObject({ picking: true, nudges: 0 });
    const unpicked = paintPart(game, 0);
    expect(unpicked.outcome).toEqual({ kind: 'no-color' });
    expect(viewOfPaint(unpicked.game).nudges).toBe(1);
    expect(viewOfPaint(paintPart(unpicked.game, 0).game).nudges).toBe(2);
    ({ game } = pickColor(paintPart(unpicked.game, 0).game, other));
    expect(viewOfPaint(game)).toMatchObject({ brush: other, nudges: 0 });
    const slip = paintPart(game, 0);
    expect(slip.outcome).toEqual({ kind: 'slip', name: first });
    expect(viewOfPaint(slip.game).parts[0]).toMatchObject({ state: 'slip', color: first });
    game = settlePaint(slip.game);
    expect(viewOfPaint(game).parts[0]).toMatchObject({ state: 'blank', color: null, shade: null, name: null });
    expect(settlePaint(game)).toBe(game);
    ({ game } = pickColor(game, first!));
    const painted = paintPart(game, 0);
    expect(painted.outcome).toEqual({ kind: 'painted' });
    expect(viewOfPaint(painted.game).parts[0]).toMatchObject({ state: 'painted', color: first });
    expect(paintPart(painted.game, 0).outcome).toEqual({ kind: 'ignored' });
    expect(paintPart(painted.game, 99).outcome).toEqual({ kind: 'ignored' });
  });

  it.each(['easy', 'medium', 'hard'] as const)(
    'shows each part in the flag’s own shade at once on %s, on a slip and painted, and leaves the palette as it is',
    (level) => {
      // A blue far from the palette's.
      const luxembourg: FlagDesign = {
        code: 'LU',
        size: [1000, 600],
        shades: { red: '#ed2939', white: '#ffffff', blue: '#00a1de' },
        layout: { kind: 'horizontal', stripes: (['red', 'white', 'blue'] as const).map((color) => ({ color, size: 200 })) },
      };
      let game = startPaint({ level, countries: [{ code: 'LU', tier: 1, lookalikes: [] }], designs: [luxembourg], random: seeded(1) });
      if (level === 'hard') game = chooseRight(game);
      const { palette } = viewOfPaint(game);
      const shades = (each: PaintGame) => viewOfPaint(each).parts.map(({ shade }) => shade);
      const slip = paintPart(pickColor(game, 'red').game, 2).game;
      expect(shades(slip)).toEqual([null, null, '#00a1de']);
      expect(viewOfPaint(slip).palette).toEqual(palette);
      game = paintPart(pickColor(settlePaint(slip), 'blue').game, 2).game;
      expect(viewOfPaint(game).stage).toBe('paint');
      expect(shades(game)).toEqual([null, null, '#00a1de']);
      expect(viewOfPaint(game).palette).toEqual(palette);
      game = paintRight(game);
      expect(viewOfPaint(game).stage).toBe('done');
      expect(shades(game)).toEqual(['#ed2939', '#ffffff', '#00a1de']);
      expect(viewOfPaint(game).palette).toEqual(palette);
    },
  );

  it.each([
    ['easy', 'dark-blue'],
    ['medium', 'blue'],
    ['hard', 'blue'],
  ] as const)('calls a very dark blue dark blue where it is shown, and its swatch on %s %s', (level, swatch) => {
    const thailand: FlagDesign = {
      code: 'TH',
      size: [900, 600],
      shades: { red: '#a51931', blue: '#2d2a4a' },
      layout: { kind: 'horizontal', stripes: (['red', 'blue'] as const).map((color) => ({ color, size: 300 })) },
    };
    let game = startPaint({ level, countries: [{ code: 'TH', tier: 1, lookalikes: [] }], designs: [thailand], random: seeded(1) });
    if (level === 'hard') game = chooseRight(game);
    expect(viewOfPaint(game).palette.find(({ color }) => color === 'blue')!.name).toBe(swatch);
    const slip = paintPart(pickColor(game, 'red').game, 1);
    expect(slip.outcome).toEqual({ kind: 'slip', name: 'dark-blue' });
    expect(viewOfPaint(slip.game).parts[1]).toMatchObject({ color: 'blue', name: 'dark-blue' });
    const picked = pickColor(settlePaint(slip.game), 'blue');
    expect(picked.outcome).toEqual({ kind: 'picked', name: swatch });
    expect(viewOfPaint(paintPart(picked.game, 1).game).parts[1]).toMatchObject({ state: 'painted', color: 'blue', name: 'dark-blue' });
  });

  it('gives a tap near a part not yet colored in the color picked to that part', () => {
    const norway = startPaint({ level: 'medium', countries: [{ code: 'NO', tier: 1, lookalikes: [] }], designs: [NO], random: seeded(1) });
    // The red, by the white: the white's with white picked, the red's with red.
    expect(paintAt(pickColor(norway, 'white').game, 280, 100, 2).game.painted).toEqual([null, 'white', null]);
    expect(paintAt(pickColor(norway, 'red').game, 280, 100, 2).game.painted).toEqual(['red', null, null]);
    // Once the white is colored, the tap is the red's, and a slip.
    const whiteDone = paintPart(pickColor(norway, 'white').game, 1).game;
    expect(paintAt(whiteDone, 280, 100, 2).outcome).toEqual({ kind: 'slip', name: 'red' });
    expect(paintAt(norway, -100, 100, 2).outcome).toEqual({ kind: 'ignored' });
    expect(paintAt(settlePaint(paintRight(norway)), 280, 100, 2).outcome).toEqual({ kind: 'ignored' });
  });

  it('turns a part shown after a slip blank again when another is tapped', () => {
    let { game } = pickColor(start('medium'), 'white');
    const design = game.flags[0]!.design;
    const wrongTwice = colorsOf(design).findIndex((color) => color !== 'white');
    game = paintPart(game, wrongTwice).game;
    const whitePart = colorsOf(design).indexOf('white');
    const next = whitePart === -1 ? paintPart(game, wrongTwice === 0 ? 1 : 0).game : paintPart(game, whitePart).game;
    expect(viewOfPaint(next).parts.filter((part) => part.state === 'slip').length).toBeLessThanOrEqual(1);
    if (whitePart !== -1) expect(viewOfPaint(next).parts[wrongTwice]!.state).toBe('blank');
  });

  it('never tells a blank part’s color', () => {
    const view = viewOfPaint(pickColor(start('hard'), 'red').game);
    expect(view.parts.every((part) => part.color === null && part.shade === null)).toBe(true);
    const medium = viewOfPaint(start('medium'));
    expect(medium.parts.length).toBeGreaterThan(0);
    expect(medium.parts.every((part) => part.state === 'blank' && part.shade === null)).toBe(true);
  });

  it('ignores a color that isn’t in the palette', () => {
    const game = start('easy');
    const missing = PAINTS.find((color) => !game.flags[0]!.palette.some((swatch) => swatch.color === color))!;
    expect(pickColor(game, missing)).toEqual({ game, outcome: { kind: 'ignored' } });
  });

  it('finishes a flag, goes on to the next, and counts those right at the first try', () => {
    let game = start('medium');
    const codes = game.flags.map((flag) => flag.design.code);
    game = paintRight(game);
    expect(viewOfPaint(game)).toMatchObject({ stage: 'done', finished: 1, done: [codes[0]], firstTry: 1 });
    expect(pickColor(game, 'red').outcome).toEqual({ kind: 'ignored' });
    game = settlePaint(game);
    expect(viewOfPaint(game)).toMatchObject({ stage: 'paint', code: codes[1], brush: null, finished: 1 });
    // A slip on the second one.
    game = paintPart(
      pickColor(
        game,
        PAINTS.find((color) => !colorsOf(game.flags[1]!.design).includes(color))!,
      ).game,
      0,
    ).game;
    game = settlePaint(paintRight(game));
    for (let flag = 2; flag < codes.length; flag++) {
      const last = paintPart(pickColor(game, colorsOf(game.flags[flag]!.design).at(-1)!).game, colorsOf(game.flags[flag]!.design).length - 1);
      game = flag === codes.length - 1 ? paintRight(last.game) : settlePaint(paintRight(last.game));
    }
    expect(viewOfPaint(game)).toMatchObject({ over: false, stage: 'done' });
    game = settlePaint(game);
    expect(viewOfPaint(game)).toMatchObject({ over: true, code: null, finished: 10, flags: 10, done: codes, firstTry: 9 });
    expect(settlePaint(game)).toBe(game);
    expect(paintPart(game, 0).outcome).toEqual({ kind: 'ignored' });
  });

  it('says the last part finished the flag', () => {
    const game = start('easy');
    const design = game.flags[0]!.design;
    const colors = colorsOf(design);
    let each = game;
    colors.slice(0, -1).forEach((color, part) => {
      each = paintPart(pickColor(each, color).game, part).game;
    });
    expect(paintPart(pickColor(each, colors.at(-1)!).game, colors.length - 1).outcome).toEqual({ kind: 'finished', code: design.code });
  });

  it('doesn’t count on easy', () => {
    expect(viewOfPaint(paintRight(start('easy'))).firstTry).toBeNull();
    expect(viewOfPaint(start('easy')).model).toBe(true);
    expect(viewOfPaint(start('medium')).model).toBe(false);
  });

  it('on hard has the layout chosen first, among three of different kinds, the flag’s own one of them', () => {
    let game = start('hard');
    for (const flag of game.flags) {
      expect(flag.layouts).toHaveLength(3);
      expect(new Set(flag.layouts).size).toBe(3);
      expect(flag.layouts).toContain(flag.design.layout.kind);
    }
    const view = viewOfPaint(game);
    expect(view).toMatchObject({ stage: 'layout', parts: [], picking: false });
    expect(view.layouts.map(({ state, active }) => [state, active])).toEqual([
      ['open', true],
      ['open', true],
      ['open', true],
    ]);
    view.layouts.forEach((layout) => expect(layout.shapes).toEqual(outlineOf(layout.kind, game.flags[0]!.design)));
    expect(pickColor(game, 'red').outcome).toEqual({ kind: 'ignored' });
    expect(paintPart(game, 0).outcome).toEqual({ kind: 'ignored' });
    const flag = game.flags[0]!;
    const own = flag.layouts.indexOf(flag.design.layout.kind);
    const wrong = own === 0 ? 1 : 0;
    const tried = chooseLayout(game, wrong);
    expect(tried.outcome).toEqual({ kind: 'layout-wrong', layout: flag.layouts[wrong] });
    expect(viewOfPaint(tried.game).layouts[wrong]).toMatchObject({ state: 'wrong', active: false });
    expect(chooseLayout(tried.game, wrong).outcome).toEqual({ kind: 'ignored' });
    expect(chooseLayout(tried.game, 7).outcome).toEqual({ kind: 'ignored' });
    // The right one is cheered for a moment, and nothing else is taken meanwhile; then its parts are colored.
    const right = chooseLayout(tried.game, own);
    expect(right.outcome).toEqual({ kind: 'layout-right', layout: flag.design.layout.kind });
    expect(viewOfPaint(right.game)).toMatchObject({ stage: 'layout', picking: false });
    expect(viewOfPaint(right.game).layouts[own]!.state).toBe('right');
    expect(viewOfPaint(right.game).layouts.some(({ active }) => active)).toBe(false);
    expect(chooseLayout(right.game, own).outcome).toEqual({ kind: 'ignored' });
    expect(
      chooseLayout(
        right.game,
        [0, 1, 2].find((index) => index !== own && index !== wrong)!,
      ).outcome,
    ).toEqual({ kind: 'ignored' });
    game = settlePaint(right.game);
    expect(viewOfPaint(game)).toMatchObject({ stage: 'paint', layouts: [], picking: true });
    expect(viewOfPaint(game).parts).toHaveLength(colorsOf(flag.design).length);
    expect(chooseLayout(game, 0).outcome).toEqual({ kind: 'ignored' });
    game = settlePaint(paintRight(game));
    expect(viewOfPaint(game).stage).toBe('layout');
    expect(viewOfPaint(chooseRight(game)).firstTry).toBe(0);
  });

  it('counts a flag finished as a flag found', () => {
    const game = settlePaint(paintRight(start('medium')));
    const progress = withPaint(NO_PROGRESS, game);
    expect(progress.countries[game.flags[0]!.design.code]).toEqual({ found: 1, missed: null, met: 1, foundOnEasy: false });
    expect(withPaint(NO_PROGRESS, start('medium'))).toBe(NO_PROGRESS);
  });
});

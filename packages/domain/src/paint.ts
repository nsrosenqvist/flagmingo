import {
  anchorsOf,
  colorsOf,
  fitsAFinger,
  LAYOUT_KINDS,
  leastHeightOf,
  nameOfColor,
  outlineOf,
  PAINT_SHADES,
  PAINTS,
  partAt,
  shadeOf,
  shapesOf,
  type ColorName,
  type FlagDesign,
  type LayoutKind,
  type Paint,
  type PartShape,
  type Point,
} from './flagDesign';
import { definitionOf, type CountryFacts, type Level, type PaintDefinition } from './modes';
import { askable, asked, NO_GAMES_YET, type EarlierGames } from './pool';
import { shuffled, type Random } from './random';

/** Coloring in flags: a color is picked, then a part of the flag tapped. A part takes only its own color. */

/** A color to pick, the shade its swatch is in, and what it is called in that shade. */
export interface Swatch {
  readonly color: Paint;
  readonly shade: string;
  readonly name: ColorName;
}

const swatchOf = (color: Paint, shade: string): Swatch => ({ color, shade, name: nameOfColor(color, shade) });
/** A color as a flag has it: in its own shade. */
const ownSwatch = (design: FlagDesign, color: Paint): Swatch => swatchOf(color, shadeOf(design, color));

/** The colors on `own` palettes besides the flag's own. */
const OTHER_COLORS = 2;
/** The layouts to choose from, the flag's own one of them. */
const LAYOUT_CHOICES = 3;

interface PaintFlag {
  readonly design: FlagDesign;
  readonly palette: readonly Swatch[];
  /** The layouts to choose from, in the order shown, the flag's own one of them; empty where the layout isn't chosen. */
  readonly layouts: readonly LayoutKind[];
}

/** A round being played. Plain data: every step answers a new one. Show `viewOfPaint` it, not its fields. */
export interface PaintGame {
  readonly definition: PaintDefinition;
  readonly flags: readonly PaintFlag[];
  /** The flag being colored, by index; `flags.length` once the round is over. */
  readonly at: number;
  readonly stage: 'layout' | 'paint' | 'done';
  /** The layouts tried that weren't it, by index, and the flag's own once it is chosen: it is cheered for a moment. */
  readonly wrongLayouts: readonly number[];
  readonly rightLayout: number | null;
  readonly brush: Paint | null;
  /** Each part's color once it has its own. */
  readonly painted: readonly (Paint | null)[];
  /** A part just given a color that isn't its own: it shows its own for a moment. */
  readonly slip: number | null;
  /** How often a part of this flag was tapped before a color was picked: the palette is pointed to each time. */
  readonly nudges: number;
  /** Whether anything on this flag was tried that wasn't it. */
  readonly slipped: boolean;
  /** The countries whose flags were finished, in order, and those of them finished with nothing wrong. */
  readonly done: readonly string[];
  readonly firstTry: readonly string[];
}

export interface PaintView {
  readonly level: Level;
  readonly over: boolean;
  /** The country whose flag it is. Null once the round is over. */
  readonly code: string | null;
  readonly stage: 'layout' | 'paint' | 'done';
  /** `[width, height]` of the flag, in the units of the shapes. */
  readonly size: readonly [number, number];
  /** The least height, in pixels, the flag is to be drawn at: smaller, a finger doesn't find each part. */
  readonly leastHeight: number;
  /** The real flag is shown beside it, to copy. */
  readonly model: boolean;
  /** The parts, the one behind first; none while the layout is chosen. A blank part's color is in nothing here: it is the answer. */
  readonly parts: readonly PartView[];
  /** At the `layout` stage: the outlines to choose from. */
  readonly layouts: readonly LayoutView[];
  readonly palette: readonly Swatch[];
  /** Whether a color can be picked now: only while the flag is being colored. */
  readonly picking: boolean;
  readonly brush: Paint | null;
  /**
   * Counts up each time a part is tapped before a color is picked: while it is above 0 the palette is pointed to, from that tap on. It is 0
   * again once a color is picked.
   */
  readonly nudges: number;
  /** How many flags were finished, of how many. */
  readonly finished: number;
  readonly flags: number;
  /** The countries whose flags were finished, in order. */
  readonly done: readonly string[];
  /** How many were finished with nothing wrong; null where the round isn't scored. */
  readonly firstTry: number | null;
}

export interface PartView {
  readonly shape: PartShape;
  /** Where on the flag the part shows, for a mark on it. */
  readonly anchor: Point;
  /** `blank`: not colored yet. `slip`: given another color than its own, and showing its own for a moment. */
  readonly state: 'blank' | 'painted' | 'slip';
  /**
   * The color it shows, the flag's own shade of it, which may be another than its swatch's, and what it is called in that shade: null while
   * blank.
   */
  readonly color: Paint | null;
  readonly shade: string | null;
  readonly name: ColorName | null;
}

export interface LayoutView {
  readonly kind: LayoutKind;
  /** Its parts, blank, in the flag's units. */
  readonly shapes: readonly PartShape[];
  /** `right`: the flag's own, just chosen, cheered for a moment. */
  readonly state: 'open' | 'wrong' | 'right';
  /** Whether it can be chosen: open, and the flag's own not chosen yet. */
  readonly active: boolean;
}

/** What a step came to, a color by what it is called in the shade it was picked or shown in. `ignored`: nothing to do there now. */
export type PaintOutcome =
  | { readonly kind: 'picked'; readonly name: ColorName }
  | { readonly kind: 'layout-right'; readonly layout: LayoutKind }
  | { readonly kind: 'layout-wrong'; readonly layout: LayoutKind }
  /** A part was tapped before a color was picked. */
  | { readonly kind: 'no-color' }
  | { readonly kind: 'painted' }
  /** The part's color isn't the one picked: `name` is its own's. */
  | { readonly kind: 'slip'; readonly name: ColorName }
  /** The last part: the flag is finished. */
  | { readonly kind: 'finished'; readonly code: string }
  | { readonly kind: 'ignored' };

type Step = { readonly game: PaintGame; readonly outcome: PaintOutcome };

/** The flags a level colors: those with few enough parts, each part of which a finger can tap on a phone. */
function paintableAt(level: Level, designs: readonly FlagDesign[]): readonly FlagDesign[] {
  const { parts } = paintDefinition(level);
  return designs.filter((design) => colorsOf(design).length <= parts && fitsAFinger(design));
}

function paintDefinition(level: Level): PaintDefinition {
  const definition = definitionOf('paint', level);
  if (definition?.play !== 'paint') throw new RangeError(`no painting at ${level}`);
  return definition;
}

export function startPaint({
  level,
  countries,
  designs,
  earlier = NO_GAMES_YET,
  random,
}: {
  level: Level;
  countries: readonly CountryFacts[];
  designs: readonly FlagDesign[];
  /** What was met before: the flags are drawn by it. A first game's without it. */
  earlier?: EarlierGames;
  random: Random;
}): PaintGame {
  const definition = paintDefinition(level);
  const designOf = new Map(paintableAt(level, designs).map((design) => [design.code, design]));
  const pool = askable(
    countries.filter((country) => designOf.has(country.code)),
    definition,
    definition.flags,
    earlier,
    random,
  );
  // A miss is of a question, which coloring doesn't ask: none comes back here.
  const flags = asked(pool, definition.flags, { ...earlier, missed: [] }, random).map((country): PaintFlag => {
    const design = designOf.get(country.code)!;
    return { design, palette: paletteFor(definition, design, random), layouts: definition.chooseLayout ? layoutsFor(design, random) : [] };
  });
  const start: PaintGame = {
    definition,
    flags,
    at: 0,
    stage: 'paint',
    wrongLayouts: [],
    rightLayout: null,
    brush: null,
    painted: [],
    slip: null,
    nudges: 0,
    slipped: false,
    done: [],
    firstTry: [],
  };
  return begin(start, 0);
}

/** The game at its flag `at`, nothing on it colored yet. */
function begin(game: PaintGame, at: number): PaintGame {
  const flag = game.flags[at];
  return {
    ...game,
    at,
    stage: flag?.layouts.length ? 'layout' : 'paint',
    wrongLayouts: [],
    rightLayout: null,
    brush: null,
    nudges: 0,
    painted: flag ? colorsOf(flag.design).map(() => null) : [],
    slip: null,
    slipped: false,
  };
}

function paletteFor(definition: PaintDefinition, design: FlagDesign, random: Random): readonly Swatch[] {
  if (definition.palette === 'all') return PAINTS.map((color) => swatchOf(color, PAINT_SHADES[color]));
  const own = new Set(colorsOf(design));
  const others = shuffled(
    PAINTS.filter((color) => !own.has(color)),
    random,
  ).slice(0, OTHER_COLORS);
  return PAINTS.filter((color) => own.has(color) || others.includes(color)).map((color) => ownSwatch(design, color));
}

/** The flag's layout and others of other kinds, in an order of their own. */
function layoutsFor({ layout }: FlagDesign, random: Random): readonly LayoutKind[] {
  const others = shuffled(
    LAYOUT_KINDS.filter((kind) => kind !== layout.kind),
    random,
  ).slice(0, LAYOUT_CHOICES - 1);
  return shuffled([layout.kind, ...others], random);
}

/** A layout chosen, by its index among the ones shown. The flag's own is cheered for a moment before it is colored. */
export function chooseLayout(game: PaintGame, index: number): Step {
  const flag = game.flags[game.at];
  const chosen = flag?.layouts[index];
  if (game.stage !== 'layout' || !chosen || game.rightLayout !== null || game.wrongLayouts.includes(index)) return { game, outcome: { kind: 'ignored' } };
  if (chosen === flag.design.layout.kind) return { game: { ...game, rightLayout: index }, outcome: { kind: 'layout-right', layout: chosen } };
  return { game: { ...game, wrongLayouts: [...game.wrongLayouts, index], slipped: true }, outcome: { kind: 'layout-wrong', layout: chosen } };
}

/** A color picked from the palette. */
export function pickColor(game: PaintGame, color: Paint): Step {
  const swatch = game.flags[game.at]?.palette.find((each) => each.color === color);
  if (game.stage !== 'paint' || !swatch) return { game, outcome: { kind: 'ignored' } };
  return { game: { ...game, brush: color }, outcome: { kind: 'picked', name: swatch.name } };
}

/** A part tapped with the color picked. A part showing its own color after a slip goes blank first. */
export function paintPart(game: PaintGame, part: number): Step {
  const flag = game.flags[game.at];
  if (game.stage !== 'paint' || !flag || part < 0 || part >= game.painted.length || game.painted[part]) return { game, outcome: { kind: 'ignored' } };
  if (game.brush === null) return { game: { ...game, nudges: game.nudges + 1 }, outcome: { kind: 'no-color' } };
  const color = colorsOf(flag.design)[part]!;
  if (color !== game.brush) return { game: { ...game, slip: part, slipped: true }, outcome: { kind: 'slip', name: ownSwatch(flag.design, color).name } };
  const painted = game.painted.map((each, index) => (index === part ? color : each));
  if (painted.some((each) => each === null)) return { game: { ...game, painted, slip: null }, outcome: { kind: 'painted' } };
  const { code } = flag.design;
  const finished = {
    ...game,
    painted,
    slip: null,
    stage: 'done' as const,
    done: [...game.done, code],
    firstTry: game.slipped ? game.firstTry : [...game.firstTry, code],
  };
  return { game: finished, outcome: { kind: 'finished', code } };
}

/**
 * The flag tapped at a point in its own units, drawn at `unitsPerPx`: the part a finger meant there (`partAt`), a part not yet colored
 * in the color picked before the others.
 */
export function paintAt(game: PaintGame, x: number, y: number, unitsPerPx: number): Step {
  const flag = game.flags[game.at];
  if (!flag) return { game, outcome: { kind: 'ignored' } };
  const colors = colorsOf(flag.design);
  const part = partAt(flag.design, x, y, unitsPerPx, (index) => game.painted[index] === null && colors[index] === game.brush);
  return part === null ? { game, outcome: { kind: 'ignored' } } : paintPart(game, part);
}

/**
 * After a pause: a part showing its own color goes blank again, the flag's layout once cheered is colored, or a finished flag makes
 * way for the next. Otherwise it is the same game: so a game that settles to another is one to pause on, and this is the one list of
 * what waits.
 */
export function settlePaint(game: PaintGame): PaintGame {
  if (game.slip !== null) return { ...game, slip: null };
  if (game.rightLayout !== null) return { ...game, rightLayout: null, stage: 'paint' };
  return game.stage === 'done' && game.at < game.flags.length ? begin(game, game.at + 1) : game;
}

export function viewOfPaint(game: PaintGame): PaintView {
  const { definition } = game;
  const flag = game.flags[game.at];
  const base = {
    level: definition.level,
    nudges: game.brush === null ? game.nudges : 0,
    finished: game.done.length,
    flags: game.flags.length,
    done: game.done,
    firstTry: definition.scored ? game.firstTry.length : null,
  };
  if (!flag) {
    return {
      ...base,
      over: true,
      code: null,
      stage: 'done',
      size: [1, 1],
      leastHeight: 0,
      model: false,
      parts: [],
      layouts: [],
      palette: [],
      picking: false,
      brush: null,
    };
  }
  const { design, palette } = flag;
  const colors = colorsOf(design);
  const anchors = anchorsOf(design);
  return {
    ...base,
    over: false,
    code: design.code,
    stage: game.stage,
    size: design.size,
    // The flags colored are all ones a finger fits (`paintableAt`).
    leastHeight: leastHeightOf(design) ?? 0,
    model: definition.model,
    // While the layout is being chosen, the parts would tell it.
    parts: (game.stage === 'layout' ? [] : shapesOf(design)).map((shape, index): PartView => {
      const anchor = anchors[index]!;
      const painted = game.painted[index];
      if (painted) return { shape, anchor, state: 'painted', ...ownSwatch(design, painted) };
      const own = colors[index]!;
      return game.slip === index
        ? { shape, anchor, state: 'slip', ...ownSwatch(design, own) }
        : { shape, anchor, state: 'blank', color: null, shade: null, name: null };
    }),
    layouts:
      game.stage === 'layout'
        ? flag.layouts.map((kind, index) => ({
            kind,
            shapes: outlineOf(kind, design),
            state: game.rightLayout === index ? 'right' : game.wrongLayouts.includes(index) ? 'wrong' : 'open',
            active: game.rightLayout === null && !game.wrongLayouts.includes(index),
          }))
        : [],
    palette,
    picking: game.stage === 'paint',
    brush: game.brush,
  };
}

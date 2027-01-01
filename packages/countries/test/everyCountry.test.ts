import {
  answer,
  atHome,
  colorsOf,
  definitionOf,
  earlierGames,
  fitsAFinger,
  LEVELS,
  next,
  NO_PROGRESS,
  paintPart,
  pickColor,
  settlePaint,
  startPaint,
  startPairs,
  startRound,
  turn,
  viewOf,
  viewOfPaint,
  viewOfPairs,
  withPaint,
  withPairs,
  withRound,
  type FlagDesign,
  type Level,
  type Progress,
  type Random,
} from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { COUNTRIES, countryOf, PAINTABLE_FLAGS, regionOf } from '../src/index';

/** Whether games go through the real regions' countries: how many a level asks about, and which look alike, is the country data's. */

const DESIGNS: readonly FlagDesign[] = PAINTABLE_FLAGS;
const SEEDS = [1, 2, 3, 4, 5, 6];

/** Chance with a seed (Lehmer's): the same one plays the same games. */
function seeded(seed: number): Random {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

/** A region as a child at home in Sweden plays it. */
const countriesIn = (region: string) =>
  atHome(
    COUNTRIES.filter(({ code }) => regionOf(region).countries.includes(code)),
    regionOf(countryOf('SE').home).countries,
  );

interface Game {
  readonly asked: readonly string[];
  readonly after: Progress;
}

/** A round of questions, each missed at first with the chance `misses`. */
function round(region: string, level: Level, before: Progress, random: Random, misses: number): Game {
  let game = startRound({ mode: 'find-flag', level, countries: countriesIn(region), region, random, earlier: earlierGames(before) });
  const asked: string[] = [];
  for (let { question } = viewOf(game); question !== null; { question } = viewOf(game)) {
    const { code, options } = question;
    asked.push(code);
    if (random() < misses) game = answer(game, options.find((option) => option.code !== code)!.code).round;
    game = next(answer(game, code).round);
  }
  return { asked, after: withRound(before, game) };
}

function pairs(region: string, level: Level, before: Progress, random: Random): Game {
  let game = startPairs({ level, countries: countriesIn(region), tooLongForACard: [], random, earlier: earlierGames(before) });
  const asked = [...new Set(viewOfPairs(game).cards.map(({ code }) => code))];
  for (const code of asked) for (const [index, card] of game.cards.entries()) if (card.code === code) game = turn(game, index).game;
  return { asked, after: withPairs(before, game) };
}

function paint(region: string, level: Level, before: Progress, random: Random): Game {
  let game = startPaint({ level, countries: countriesIn(region), designs: DESIGNS, random, earlier: earlierGames(before) });
  const asked = game.flags.map(({ design }) => design.code);
  // The layout chosen for it, where a level asks for one: what is under test is which flags come.
  for (game = { ...game, stage: 'paint' }; !viewOfPaint(game).over; game = { ...settlePaint(game), stage: 'paint' }) {
    for (const [part, color] of colorsOf(game.flags[game.at]!.design).entries()) game = paintPart(pickColor(game, color).game, part).game;
  }
  return { asked, after: withPaint(before, game) };
}

/** `count` games one after another, as a player's. */
function played(count: number, seed: number, play: (before: Progress, random: Random) => Game): (readonly string[])[] {
  const random = seeded(seed);
  let progress = NO_PROGRESS;
  return Array.from({ length: count }, () => {
    const { asked, after } = play(progress, random);
    progress = after;
    return asked;
  });
}

/** The countries a level asks about. */
const askedAt = (region: string, level: Level) =>
  countriesIn(region)
    .filter(({ tier }) => definitionOf('find-flag', level)!.tiers.includes(tier))
    .map(({ code }) => code);
const metIn = (games: readonly (readonly string[])[]) => [...new Set(games.flat())].sort();
const sharedBy = (one: readonly string[], other: readonly string[]) => one.filter((code) => other.includes(code)).length;
const LENGTH = { easy: 5, medium: 10, hard: 10 } as const;

describe.each(['europe', 'world'])('games one after another, %s', (region) => {
  describe.each(LEVELS)('%s', (level) => {
    const all = askedAt(region, level).sort();
    const length = LENGTH[level];
    const fewest = Math.ceil(all.length / length);

    it('meet every country in as few games as there can be, and again and again, where nothing is missed', () => {
      for (const seed of SEEDS) {
        const games = played(4 * fewest, seed, (before, random) => round(region, level, before, random, 0));
        expect(metIn(games.slice(0, fewest))).toEqual(all);
        // From any game on: one country is kept waiting a game longer than the rest at the most.
        for (let from = 1; from + fewest < games.length; from++) expect(metIn(games.slice(from, from + fewest + 1)), `from ${from}`).toEqual(all);
      }
    });

    it.each([0.3, 1])('meet every country though some are missed and come again (chance %d), in the games their third leaves', (misses) => {
      // Those missed take up to a third of a game: the rest of it goes on through the others.
      const most = Math.ceil(all.length / (length - Math.floor(length / 3))) + 1;
      for (const seed of SEEDS) expect(metIn(played(most, seed, (before, random) => round(region, level, before, random, misses)))).toEqual(all);
    });

    it('share no more countries with the one before than they must, and aren’t the same few games over and over', () => {
      const mustShare = Math.max(0, 2 * length - all.length);
      for (const seed of SEEDS) {
        const games = played(30, seed, (before, random) => round(region, level, before, random, 0));
        for (const [index, asked] of games.slice(1).entries()) expect(sharedBy(asked, games[index]!)).toBe(mustShare);
        // Europe's 15 on easy would be three games for ever, if those met longest ago always came first.
        expect(new Set(games.map((asked) => [...asked].sort().join(' '))).size).toBeGreaterThan(10);
      }
    });

    it('share only those missed, up to a third, where some were', () => {
      for (const seed of SEEDS) {
        const games = played(30, seed, (before, random) => round(region, level, before, random, 0.3));
        for (const [index, asked] of games.slice(1).entries()) expect(sharedBy(asked, games[index]!)).toBeLessThanOrEqual(Math.floor(length / 3));
      }
    });
  });
});

describe.each(LEVELS)('the other games that choose some countries, %s', (level) => {
  it.each(['europe', 'world'])('pairs, %s: every country is dealt, those that look alike in games of their own', (region) => {
    const definition = definitionOf('pairs', level)!;
    if (definition.play !== 'pairs') throw new Error('not pairs');
    const all = askedAt(region, level).sort();
    const most = Math.ceil(all.length / definition.pairs) + 2;
    for (const seed of SEEDS) {
      const games = played(2 * most, seed, (before, random) => pairs(region, level, before, random));
      expect(metIn(games.slice(0, most))).toEqual(all);
      for (const [index, asked] of games.slice(1).entries()) expect(sharedBy(asked, games[index]!)).toBe(0);
    }
  });

  it('coloring in: every flag a level has comes to be colored', () => {
    const definition = definitionOf('paint', level)!;
    if (definition.play !== 'paint') throw new Error('not coloring');
    const fits = DESIGNS.filter((design) => colorsOf(design).length <= definition.parts && fitsAFinger(design)).map(({ code }) => code);
    const all = askedAt('world', level)
      .filter((code) => fits.includes(code))
      .sort();
    const fewest = Math.ceil(all.length / definition.flags);
    for (const seed of SEEDS) expect(metIn(played(fewest + 1, seed, (before, random) => paint('world', level, before, random)))).toEqual(all);
  });
});

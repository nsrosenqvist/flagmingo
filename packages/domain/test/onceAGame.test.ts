import { describe, expect, it } from 'vitest';
import {
  answer,
  answerTyped,
  definitionOf,
  earlierGames,
  LEVELS,
  next,
  NO_GAMES_YET,
  NO_PROGRESS,
  startPaint,
  startPairs,
  startRound,
  viewOf,
  viewOfPairs,
  withRound,
  type CountryFacts,
  type Level,
  type ModeId,
  type Progress,
  type Random,
  type Round,
} from '../src/index';
import { modesFor } from './modesFor';
import { DE } from './designs';
import { codesOf, countries, seeded } from './fixtures';

/** In each nine, the first three have a twin among the next three, as well known and like it, as the world's are. */
const COUNTRIES: readonly CountryFacts[] = countries(60).map((country, index, all) => {
  const at = index % 9;
  const twin = at < 3 ? all[index + 3] : at < 6 ? all[index - 3] : undefined;
  return twin ? { ...country, twin: twin.code } : country;
});
const twinOf = (code: string) => COUNTRIES.find((country) => country.code === code)!.twin ?? null;
/** The twins both among these. */
const bothOf = (codes: readonly string[]) => codes.filter((code) => codes.includes(twinOf(code) ?? '')).length / 2;
const NAMES = { articles: [], countries: Object.fromEntries(COUNTRIES.map(({ code }) => [code, [`Land ${code}`]])) };
const SEEDS = Array.from({ length: 40 }, (_, seed) => seed);
/** From a region of one country to the world, with fewer than a game wants and just as many. */
const COUNTS = [1, 2, 3, 5, 9, 10, 11, 60];

const GAMES = LEVELS.flatMap((level) => modesFor(level).map((mode) => ({ mode, level, plays: definitionOf(mode, level)!.play })));
const gamesOf = (plays: string) => GAMES.filter((game) => game.plays === plays);

/** Plays a round to its end, each try right, wrong, twice or a twin's by chance. The countries asked about, in order. */
function playedOut(started: Round, random: Random): { round: Round; asked: string[] } {
  let round = started;
  const asked: string[] = [];
  for (let tries = 0, view = viewOf(round); !view.over; tries++, view = viewOf(round)) {
    if (tries > 5000) throw new Error('a round that doesn’t end');
    const { answered, question, done } = view;
    const { code, options, answer: kind } = question!;
    // A segment is filled while its answer is celebrated, the last one's too. Compared by hand first: `expect` at each of the
    // hundreds of thousands of tries is what took the time.
    const filled = asked.length + (answered ? 1 : 0);
    if (done !== filled) expect(done).toBe(filled);
    if (answered) {
      asked.push(code);
      round = next(round);
    } else if (random() < 0.4) round = answerOf(round, kind, code);
    else round = answerOf(round, kind, options.length ? options[Math.floor(random() * options.length)]!.code : COUNTRIES[tries % 60]!.code);
  }
  return { round, asked };
}
const answerOf = (round: Round, kind: string, code: string): Round =>
  (kind === 'typed' ? answerTyped(round, `Land ${code}`, NAMES) : answer(round, code)).round;

const start = (mode: ModeId, level: Level, count: number, random: Random, progress: Progress) =>
  startRound({
    mode,
    level,
    countries: COUNTRIES.slice(0, count),
    region: 'some',
    random,
    options: progress.options[mode],
    earlier: earlierGames(progress),
  });

// Thousands of whole games: seconds on a quiet machine, several times that on a busy one.
describe('a country comes once a game', { timeout: 30_000 }, () => {
  it.each(gamesOf('questions'))('$mode, $level: whatever is answered, and whatever was missed in the games before', ({ mode, level }) => {
    const definition = definitionOf(mode, level)!;
    if (definition.play !== 'questions') throw new Error('not a round');
    for (const count of COUNTS) {
      for (const seed of SEEDS) {
        const random = seeded(seed * 1000 + count);
        let progress = NO_PROGRESS;
        for (let game = 0; game < 3; game++) {
          const { round, asked } = playedOut(start(mode, level, count, random, progress), random);
          const wanted = definition.questions === 'all' ? count : Math.min(definition.questions, count);
          expect(asked).toHaveLength(wanted);
          expect(new Set(asked).size).toBe(wanted);
          expect(viewOf(round)).toMatchObject({ done: wanted, total: wanted });
          expect(codesOf(viewOf(round).found)).toEqual(asked);
          progress = withRound(progress, round);
        }
      }
    }
  });

  it('though it is named twice among those missed before', () => {
    const earlier = { ...NO_GAMES_YET, missed: ['AA', 'AA', 'AB'] };
    const round = startRound({ mode: 'find-flag', level: 'medium', countries: COUNTRIES, region: 'some', random: seeded(1), earlier });
    const { asked } = playedOut(round, seeded(2));
    expect(asked).toEqual(expect.arrayContaining(['AA', 'AB']));
    expect(new Set(asked).size).toBe(10);
  });

  it.each(gamesOf('pairs'))('$mode, $level: one pair of cards', ({ level }) => {
    for (const count of COUNTS) {
      for (const seed of SEEDS) {
        const view = viewOfPairs(startPairs({ level, countries: COUNTRIES.slice(0, count), tooLongForACard: ['AC'], random: seeded(seed) }));
        const codes = codesOf(view.cards);
        expect(codes).toHaveLength(2 * view.pairs);
        expect(new Set(codes).size).toBe(view.pairs);
      }
    }
  });

  it.each(gamesOf('paint'))('$mode, $level: one flag to color', ({ level }) => {
    const designs = COUNTRIES.map(({ code }) => ({ ...DE, code }));
    for (const count of COUNTS) {
      for (const seed of SEEDS) {
        const { flags } = startPaint({ level, countries: COUNTRIES.slice(0, count), designs, random: seeded(seed) });
        expect(flags.length).toBeGreaterThan(0);
        expect(new Set(flags.map(({ design }) => design.code)).size).toBe(flags.length);
      }
    }
  });
});

describe('two countries whose flags look the same', () => {
  const picking = gamesOf('questions').filter(({ mode, level }) => {
    const definition = definitionOf(mode, level)!;
    return definition.play === 'questions' && definition.questions !== 'all';
  });

  it.each(picking)('$mode, $level: never share a game that has others to ask about, and either may come', ({ mode, level }) => {
    const definition = definitionOf(mode, level)!;
    const seen = new Set<string>();
    for (const count of COUNTS) {
      const known = codesOf(COUNTRIES.slice(0, count).filter(({ tier }) => definition.tiers.includes(tier)));
      for (const seed of SEEDS) {
        const random = seeded(seed * 1000 + count);
        let progress = NO_PROGRESS;
        for (let game = 0; game < 3; game++) {
          const { round, asked } = playedOut(start(mode, level, count, random, progress), random);
          // Only as many as it takes for a game of full length.
          if (known.length >= asked.length) expect(bothOf(asked)).toBe(Math.max(0, asked.length - (known.length - bothOf(known))));
          progress = withRound(progress, round);
          for (const code of asked) seen.add(code);
        }
      }
    }
    for (const code of ['AA', 'AD']) expect(seen).toContain(code);
  });

  it.each(picking)('$mode, $level: the one missed goes before its twin, and the latest of two missed', ({ mode, level }) => {
    for (const seed of SEEDS) {
      for (const [missed, comes, stays] of [
        [['AA'], 'AA', 'AD'],
        [['AD'], 'AD', 'AA'],
        [['AD', 'AA'], 'AD', 'AA'],
      ] as const) {
        const random = seeded(seed);
        const { asked } = playedOut(startRound({ mode, level, countries: COUNTRIES, region: 'some', random, earlier: { ...NO_GAMES_YET, missed } }), random);
        expect(asked).toContain(comes);
        expect(asked).not.toContain(stays);
      }
    }
  });

  it('are both asked about on a map that asks about all of its region', () => {
    const { asked } = playedOut(start('map-find', 'hard', 60, seeded(1), NO_PROGRESS), seeded(2));
    expect(bothOf(asked)).toBe(bothOf(codesOf(COUNTRIES)));
  });
});

it('a level of just three games’ countries is not the same three games for ever, and no two in a row share any', () => {
  // Tiers 1 and 2 of 45: thirty countries, ten a game. Those met longest ago, and no others, would be the same ten each time.
  const thirty = countries(45);
  const random = seeded(1);
  let progress = NO_PROGRESS;
  const games: string[][] = [];
  for (let game = 0; game < 30; game++) {
    let round = startRound({ mode: 'find-flag', level: 'medium', countries: thirty, region: 'some', random, earlier: earlierGames(progress) });
    while (!viewOf(round).over) round = next(answer(round, viewOf(round).question!.code).round);
    games.push(codesOf(viewOf(round).found));
    progress = withRound(progress, round);
  }
  for (const [index, asked] of games.slice(1).entries()) expect(asked.filter((code) => games[index]!.includes(code))).toEqual([]);
  expect(new Set(games.map((asked) => asked.toSorted().join(' '))).size).toBeGreaterThan(20);
});

describe('a country missed', () => {
  it.each(gamesOf('questions'))('$mode, $level: comes back in the next game, until it is right at the first try', ({ mode, level }) => {
    for (const seed of SEEDS) {
      const random = seeded(seed);
      let round = start(mode, level, 60, random, NO_PROGRESS);
      const { code, answer: kind, options } = viewOf(round).question!;
      const twin = twinOf(code);
      const other =
        options.find((option) => option.code !== code && option.code !== twin)?.code ?? COUNTRIES.find((c) => c.code !== code && c.code !== twin)!.code;
      round = answerOf(answerOf(round, kind, other), kind, code);
      for (round = next(round); !viewOf(round).over;) round = next(answerOf(round, kind, viewOf(round).question!.code));
      const missed = withRound(NO_PROGRESS, round);
      expect(earlierGames(missed).missed).toContain(code);

      let later = start(mode, level, 60, random, missed);
      const asked: string[] = [];
      while (!viewOf(later).over) {
        asked.push(viewOf(later).question!.code);
        later = next(answerOf(later, kind, asked.at(-1)!));
      }
      expect(asked.filter((each) => each === code)).toHaveLength(1);
      expect(earlierGames(withRound(missed, later)).missed).toEqual([]);
    }
  });
});

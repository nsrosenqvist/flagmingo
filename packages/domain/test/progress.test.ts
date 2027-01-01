import { describe, expect, it } from 'vitest';
import {
  answer,
  collected,
  earlierGames,
  next,
  NO_PROGRESS,
  startPairs,
  startRound,
  turn,
  viewOf,
  withPairs,
  withRound,
  type Progress,
  type Round,
} from '../src/index';
import { countries, seeded } from './fixtures';

const start = (count: number, level: 'easy' | 'medium' = 'easy') =>
  startRound({ mode: 'find-flag', level, countries: countries(count), region: 'world', random: seeded(1) });
const right = (round: Round) => next(answer(round, viewOf(round).question!.code).round);
const wrong = (round: Round) => {
  const { code, options } = viewOf(round).question!;
  return answer(round, options.find((option) => option.code !== code)!.code).round;
};

describe('progress', () => {
  it('collects what a round found, and remembers what it missed', () => {
    let round = start(2);
    const missed = viewOf(round).question!.code;
    round = right(right(wrong(round)));
    const progress = withRound(NO_PROGRESS, round);
    expect(progress.rounds).toBe(1);
    expect([...collected(progress)].sort()).toEqual(['AA', 'AB']);
    expect(progress.countries[missed]).toEqual({ found: 1, missed: 1, met: 1, foundOnEasy: true });
    expect(earlierGames(progress).missed).toEqual([missed]);
  });

  it('forgets a miss once the country is right at the first try in a later round', () => {
    const before: Progress = { rounds: 3, countries: { AA: { found: 2, missed: 3, met: 3, foundOnEasy: false } }, options: {}, trips: 0 };
    const after = withRound(before, right(start(1)));
    expect(after.countries).toEqual({ AA: { found: 3, missed: null, met: 4, foundOnEasy: true } });
    expect(earlierGames(after).missed).toEqual([]);
  });

  it('asks again about the latest missed first, and nothing on a first play', () => {
    expect(earlierGames(NO_PROGRESS).missed).toEqual([]);
    const missed = (round: number | null) => ({ found: 1, missed: round, met: round, foundOnEasy: false });
    expect(earlierGames({ rounds: 9, countries: { AA: missed(2), AB: missed(null), AC: missed(8) }, options: {}, trips: 0 }).missed).toEqual(['AC', 'AA']);
  });

  it('remembers the last round a country was met in, right or wrong, but not for one that asks about the whole region', () => {
    const before: Progress = { rounds: 3, countries: { AA: { found: 1, missed: null, met: 2, foundOnEasy: false } }, options: {}, trips: 0 };
    const round = (mode: 'find-flag' | 'map-find', level: 'easy' | 'hard') =>
      wrong(right(startRound({ mode, level, countries: countries(2), region: 'world', random: seeded(1) })));
    expect(earlierGames(withRound(before, round('find-flag', 'easy'))).met).toEqual({ AA: 4, AB: 4 });
    const after = withRound(before, round('map-find', 'hard'));
    expect(Object.keys(after.countries)).toEqual(expect.arrayContaining(['AA', 'AB']));
    expect(earlierGames(after).met).toEqual({ AA: 2 });
  });

  it('remembers what an easy question was answered with, and not what was found on another level, by turning cards or on the whole map', () => {
    const found = (round: Round) => earlierGames(withRound(NO_PROGRESS, right(round)));
    const facts = { countries: countries(1), region: 'world', random: seeded(1) };
    expect(found(start(1)).foundOnEasy).toEqual(['AA']);
    for (const other of [start(1, 'medium'), startRound({ mode: 'map-find', level: 'easy', ...facts })]) {
      expect(found(other)).toMatchObject({ found: ['AA'], foundOnEasy: [] });
    }
    const pairs = startPairs({ level: 'easy', tooLongForACard: [], ...facts });
    expect(earlierGames(withPairs(NO_PROGRESS, turn(turn(pairs, 0).game, 1).game))).toMatchObject({ found: ['AA'], foundOnEasy: [] });
    // Once it has been, it stays so.
    const before = withRound(NO_PROGRESS, right(start(1)));
    expect(earlierGames(withRound(before, right(start(1, 'medium')))).foundOnEasy).toEqual(['AA']);
  });

  it('counts a round that was left, up to there, and not one where nothing happened', () => {
    expect(withRound(NO_PROGRESS, start(5))).toBe(NO_PROGRESS);
    const left = withRound(NO_PROGRESS, wrong(right(start(5))));
    expect(collected(left)).toHaveLength(1);
    expect(earlierGames(left).missed).toHaveLength(1);
  });

  it('keeps how far the options had grown, only where they grow', () => {
    expect(withRound(NO_PROGRESS, right(right(right(start(5))))).options).toEqual({ 'find-flag': 3 });
    expect(withRound(NO_PROGRESS, right(start(5, 'medium'))).options).toEqual({});
  });

  it('collects the flags of pairs, and leaves misses as they were', () => {
    let game = startPairs({ level: 'easy', countries: countries(1), tooLongForACard: [], random: seeded(1) });
    expect(withPairs(NO_PROGRESS, game)).toBe(NO_PROGRESS);
    game = turn(turn(game, 0).game, 1).game;
    const before: Progress = { rounds: 1, countries: { AA: { found: 0, missed: 1, met: 1, foundOnEasy: false } }, options: {}, trips: 0 };
    expect(withPairs(before, game)).toEqual({ rounds: 2, countries: { AA: { found: 1, missed: 1, met: 2, foundOnEasy: false } }, options: {}, trips: 0 });
  });
});

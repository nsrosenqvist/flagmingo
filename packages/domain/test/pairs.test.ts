import { describe, expect, it } from 'vitest';
import { LEVELS, dealtInPairs, settle, startPairs, turn, viewOfPairs, type Level, type PairsGame } from '../src/index';
import { codesOf, countries, seeded } from './fixtures';

const start = (level: Level, count = 60, seed = 1) => startPairs({ level, countries: countries(count), tooLongForACard: [], random: seeded(seed) });
const states = (game: PairsGame) => viewOfPairs(game).cards.map((card) => card.state);
const turnAll = (game: PairsGame, ...indexes: number[]) => indexes.reduce((each, index) => turn(each, index).game, game);

/** The indexes of a pair, and of another card. */
function aPair(game: PairsGame): [number, number, number] {
  const { code } = game.cards[0]!;
  const second = game.cards.findIndex((card, index) => index > 0 && card.code === code);
  return [0, second, game.cards.findIndex((card) => card.code !== code)];
}

describe('pairs', () => {
  it.each([
    ['easy', 3, ['flag', 'flag']],
    ['medium', 6, ['flag', 'flag']],
    ['hard', 9, ['flag', 'name']],
  ] as const)('%s has %i pairs', (level, pairs, faces) => {
    const { cards, pairs: count } = viewOfPairs(start(level));
    expect(count).toBe(pairs);
    expect(cards).toHaveLength(pairs * 2);
    for (const { code } of cards)
      expect(
        cards
          .filter((card) => card.code === code)
          .map((card) => card.face)
          .sort(),
      ).toEqual(faces);
    expect(new Set(cards.map((card) => card.state))).toEqual(new Set(['down']));
  });

  it('leaves a country whose name is too long for a card out of hard, whose cards show names, and deals it where they show flags', () => {
    const list = countries(10).map((country, index) => (index === 4 ? { ...country, code: 'VC' } : country));
    const dealt = (level: Level, seed: number) => codesOf(startPairs({ level, countries: list, tooLongForACard: ['VC'], random: seeded(seed) }).cards);
    for (let seed = 1; seed <= 20; seed++) expect(dealt('hard', seed)).not.toContain('VC');
    expect(Array.from({ length: 20 }, (_, seed) => dealt('medium', seed + 1)).some((codes) => codes.includes('VC'))).toBe(true);
  });

  it('tells which countries a level may deal', () => {
    const list = [{ code: 'SE' }, { code: 'VC' }];
    expect(codesOf(dealtInPairs('hard', list, ['VC']))).toEqual(['SE']);
    expect(codesOf(dealtInPairs('hard', list, []))).toEqual(['SE', 'VC']);
    expect(codesOf(dealtInPairs('medium', list, ['VC']))).toEqual(['SE', 'VC']);
  });

  it('turns a card, then finds a pair', () => {
    const game = start('medium');
    const [first, second] = aPair(game);
    const one = turn(game, first);
    expect(one.outcome).toMatchObject({ kind: 'turned', code: game.cards[first]!.code });
    expect(states(one.game)[first]).toBe('up');
    const two = turn(one.game, second);
    expect(two.outcome.kind).toBe('matched');
    expect([states(two.game)[first], states(two.game)[second]]).toEqual(['matched', 'matched']);
    expect(viewOfPairs(two.game)).toMatchObject({ matched: [game.cards[first]!.code], turns: 1, over: false });
    expect(turn(two.game, first).outcome.kind).toBe('ignored');
    expect(settle(two.game)).toBe(two.game);
  });

  it('shows two unlike cards until they are settled, or a third is turned', () => {
    const game = start('medium');
    const [first, second, other] = aPair(game);
    const unlike = turn(turn(game, first).game, other);
    expect(unlike.outcome.kind).toBe('unlike');
    expect(states(unlike.game).filter((state) => state === 'up')).toHaveLength(2);
    expect(new Set(states(settle(unlike.game)))).toEqual(new Set(['down']));
    const third = turn(unlike.game, second);
    expect(third.outcome.kind).toBe('turned');
    expect(states(third.game).flatMap((state, index) => (state === 'up' ? [index] : []))).toEqual([second]);
  });

  it('ignores a card already up, also the second of two unlike ones, and a card that is not there', () => {
    const game = start('medium');
    const [first, , other] = aPair(game);
    const one = turnAll(game, first);
    expect(turn(one, first)).toEqual({ game: one, outcome: { kind: 'ignored' } });
    const two = turnAll(one, other);
    expect(turn(two, other)).toEqual({ game: two, outcome: { kind: 'ignored' } });
    expect(turn(game, 99).outcome.kind).toBe('ignored');
  });

  it('counts turns on medium and hard only', () => {
    expect(LEVELS.map((level) => viewOfPairs(start(level)).turns)).toEqual([null, 0, 0]);
  });

  it('never puts two flags that look alike in a game, unless there are no others', () => {
    for (let seed = 0; seed < 30; seed++) {
      const codes = new Set(codesOf(start('hard', 60, seed).cards));
      for (const country of countries(60)) {
        if (codes.has(country.code)) for (const other of country.lookalikes) expect(codes.has(other)).toBe(false);
      }
    }
    const two = [
      { code: 'RO', tier: 1, lookalikes: ['TD'] },
      { code: 'TD', tier: 1, lookalikes: [] },
    ] as const;
    expect(startPairs({ level: 'easy', countries: two, tooLongForACard: [], random: seeded(1) }).cards).toHaveLength(4);
  });

  it('is played to its end by anyone, from any pool', () => {
    for (const level of LEVELS) {
      for (const count of [0, 1, 2, 7, 60]) {
        const random = seeded(count);
        let game = start(level, count, count);
        for (let taps = 0; !viewOfPairs(game).over; taps++) {
          expect(taps).toBeLessThan(5000);
          game = turn(game, Math.floor(random() * game.cards.length)).game;
          if (random() < 0.3) game = settle(game);
        }
        expect(new Set(game.matched).size).toBe(game.cards.length / 2);
        expect(settle(game)).toBe(game);
      }
    }
  });
});

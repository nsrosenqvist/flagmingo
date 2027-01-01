import { describe, expect, it } from 'vitest';
import { DOUBLE_TAP_MS, PAUSE_MS, playPairs, readProgress, type PairsSession } from '../src/index';
import { COUNTRIES, EUROPE, HOME, MemoryCatalog, ports, region } from './fixtures';

const play = (level: 'easy' | 'medium' | 'hard', where = EUROPE, outside = ports()) => ({
  outside,
  session: playPairs({ level, region: where, home: HOME, firstRound: false, locale: 'en-US' }, outside),
});
const up = (session: PairsSession) => session.view.cards.filter((card) => card.state === 'up').length;

/** The indexes of a pair, and of another card. */
function aPair(session: PairsSession): [number, number, number] {
  const { cards } = session.view;
  const second = cards.findIndex((card, index) => index > 0 && card.code === cards[0]!.code);
  return [0, second, cards.findIndex((card) => card.code !== cards[0]!.code)];
}

describe('pairs being played', () => {
  it('leaves out on hard the countries whose name is too long for a card in the language shown', () => {
    const outside = ports(1, new MemoryCatalog({ tooLongForACard: { sv: ['SE', 'NO', 'DK'], 'en-US': ['IS'] } }));
    const choice = { level: 'hard', region: EUROPE, home: HOME, firstRound: false } as const;
    const codesIn = (locale: 'sv' | 'en-US') => new Set(playPairs({ ...choice, locale }, outside).view.cards.map((card) => card.code));
    const swedish = codesIn('sv');
    expect(swedish.size).toBe(9);
    for (const code of ['SE', 'NO', 'DK']) expect(swedish.has(code), code).toBe(false);
    expect(codesIn('en-US').has('IS')).toBe(false);
  });

  it('tells every country the level can deal, wherever it is played: those left out only where cards show names', () => {
    const outside = ports(1, new MemoryCatalog({ tooLongForACard: { 'en-US': ['SE', 'NO'] } }));
    const all = [...COUNTRIES.map(({ code }) => code), 'US'];
    expect(play('hard', region('DK', 'FI'), outside).session.dealt).toEqual(all.filter((code) => !['SE', 'NO'].includes(code)));
    expect(play('medium', region('DK', 'FI'), outside).session.dealt).toEqual(all);
  });

  it('names the game at a press before anything is said, a flag turned, cheers a pair, and says it again at a press', () => {
    const { session, outside } = play('easy');
    const [first, second] = aPair(session);
    const { code } = session.view.cards[first]!;
    session.repeat();
    expect([outside.voice.take(), session.said]).toEqual([[{ kind: 'game', mode: 'pairs' }], [{ kind: 'game', mode: 'pairs' }]]);
    session.tap(first);
    expect(outside.voice.take()).toEqual(['turn', { kind: 'name', code }]);
    session.tap(first);
    expect(outside.voice.take()).toEqual([]);
    session.tap(second);
    expect(outside.voice.take()).toEqual(['right', { kind: 'name', code }]);
    expect(session.said).toEqual([{ kind: 'right', code }]);
    session.repeat();
    expect(outside.voice.take()).toEqual(['right', { kind: 'name', code }]);
    expect(session.view.matched).toEqual([code]);
  });

  it('turns two unlike cards back after the pause, or at next', () => {
    const { session, outside } = play('medium');
    const [first, second, other] = aPair(session);
    session.next();
    session.tap(first);
    session.next();
    expect(up(session)).toBe(1);
    session.tap(other);
    expect(up(session)).toBe(2);
    outside.timer.pass(PAUSE_MS);
    expect(up(session)).toBe(0);
    session.tap(first);
    session.tap(other);
    session.next();
    expect(up(session)).toBe(0);
    outside.timer.pass(DOUBLE_TAP_MS);
    expect(outside.timer.waiting).toBe(0);
    // A third card turned in the pause: the pause doesn't turn it back.
    session.tap(first);
    session.tap(other);
    session.tap(second);
    expect([up(session), outside.timer.waiting]).toEqual([1, 0]);
  });

  it('forgets what it said of cards once they are turned back, or where it names none', () => {
    const { session, outside } = play('easy');
    const [first, , other] = aPair(session);
    session.tap(first);
    session.tap(other);
    expect(session.said).toEqual([{ kind: 'name', code: session.view.cards[other]!.code }]);
    outside.timer.pass(PAUSE_MS);
    expect(session.said).toEqual([]);
  });

  it('says its name as it opens on easy, in the first round only', () => {
    const outside = ports();
    playPairs({ level: 'easy', region: EUROPE, home: HOME, firstRound: true, locale: 'en-US' }, outside);
    expect(outside.voice.take()).toEqual([{ kind: 'game', mode: 'pairs' }]);
    playPairs({ level: 'easy', region: EUROPE, home: HOME, firstRound: false, locale: 'en-US' }, outside);
    playPairs({ level: 'medium', region: EUROPE, home: HOME, firstRound: true, locale: 'en-US' }, outside);
    expect(outside.voice.take()).toEqual([]);
  });

  it('holds in its bar the game’s name until something is said, then what was said: what a press says again', () => {
    const { session } = play('medium');
    expect([session.said, session.asked]).toEqual([[], [{ kind: 'game', mode: 'pairs' }]]);
    session.repeat();
    expect(session.said).toEqual(session.asked);
    const [first] = aPair(session);
    session.tap(first);
    expect(session.asked).toEqual([{ kind: 'name', code: session.view.cards[first]!.code }]);
    expect(session.asked).toEqual(session.said);
  });

  it('turns a flag in silence where its name is the card to find', () => {
    const { session, outside } = play('hard');
    const { cards } = session.view;
    const flag = cards.findIndex((card) => card.face === 'flag');
    const name = cards.findIndex((card) => card.face === 'name' && card.code !== cards[flag]!.code);
    session.tap(flag);
    expect(outside.voice.take()).toEqual(['turn']);
    session.tap(name);
    expect(outside.voice.take()).toEqual(['turn', { kind: 'name', code: cards[name]!.code }]);
    outside.timer.pass(PAUSE_MS);
    session.tap(name);
    session.tap(flag);
    expect(session.said).toEqual([]);
  });

  it('shows the last pair for a pause, then ends and keeps the flags', () => {
    const { session, outside } = play('easy', region('SE'));
    session.tap(0);
    session.tap(1);
    expect(session.view.over).toBe(false);
    outside.timer.pass(PAUSE_MS);
    expect(session.view.over).toBe(true);
    expect(session.said).toEqual([{ kind: 'round-over' }, { kind: 'play-again' }]);
    expect(outside.voice.take().slice(-2)).toEqual(['end', { kind: 'play-again' }]);
    expect(readProgress(outside.store)).toMatchObject({ rounds: 1, countries: { SE: { found: 1 } } });
  });

  it('stops when left, and keeps what was matched', () => {
    const { session, outside } = play('medium');
    const [first, second, other] = aPair(session);
    const { code } = session.view.cards[first]!;
    session.tap(first);
    session.tap(second);
    session.leave();
    outside.voice.take();
    const { view } = session;
    session.tap(other);
    session.next();
    session.repeat();
    outside.timer.pass(PAUSE_MS);
    expect([session.view, outside.voice.take(), outside.voice.stops]).toEqual([view, [], 1]);
    expect(Object.keys(readProgress(outside.store).countries)).toEqual([code]);
  });
});

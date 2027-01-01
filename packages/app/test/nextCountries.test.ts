import { describe, expect, it } from 'vitest';
import { PAUSE_MS, playPaint, playPairs, playRound, playTravel, TRIP_TIMES, writeProgress } from '../src/index';
import { EUROPE, HOME, ports } from './fixtures';

const choice = { level: 'easy', region: EUROPE, home: HOME, firstRound: false, locale: 'en-US' } as const;

/** Every game that chooses its countries reads what the player has met: which come then is the domain's (`asked`). */
describe('a game’s countries are those not met yet', () => {
  /** A device on which all of Europe's countries but these have been met. */
  const metAllBut = (fresh: readonly string[], seed = 1) => {
    const outside = ports(seed);
    const met = EUROPE.countries.filter((code) => !fresh.includes(code));
    writeProgress(outside.store, {
      rounds: 3,
      countries: Object.fromEntries(met.map((code) => [code, { found: 1, missed: null, met: 3, foundOnEasy: true }])),
      options: {},
      trips: 0,
    });
    return outside;
  };

  it('in a round of questions', () => {
    const fresh = ['AT', 'DE', 'ES', 'FR', 'IT'];
    const outside = metAllBut(fresh);
    const session = playRound({ ...choice, mode: 'find-flag' }, outside);
    for (; !session.view.over; outside.timer.pass(PAUSE_MS)) session.tap(session.view.question!.code);
    expect(session.view.found.map(({ code }) => code).sort()).toEqual(fresh);
  });

  it('in pairs', () => {
    const fresh = ['FI', 'IE', 'IT'];
    const session = playPairs(choice, metAllBut(fresh));
    expect([...new Set(session.view.cards.map(({ code }) => code))].sort()).toEqual(fresh);
  });

  it.each(['medium', 'hard'] as const)('on a trip, %s', (level) => {
    const fresh = ['AT', 'DE', 'ES', 'FR', 'IT'];
    const outside = metAllBut(fresh);
    const session = playTravel({ ...choice, level, own: null, flies: false, map: { width: 320, height: 440 } }, outside);
    if (level === 'hard') session.repeat();
    const start = session.view.start;
    for (let taps = 0; session.view.stage !== 'over'; taps++) {
      if (session.view.stage === 'ticket') session.repeat();
      if (session.view.stage === 'asking') session.tap(session.view.question!.code);
      outside.timer.pass(TRIP_TIMES.landed);
    }
    expect(session.view.found).toEqual(expect.arrayContaining(fresh.filter((code) => code !== start)));
  });

  it('in coloring', () => {
    const fresh = ['DE', 'FR', 'IE', 'NO', 'SE'];
    for (let seed = 1; seed <= 10; seed++) expect(fresh).toContain(playPaint(choice, metAllBut(fresh, seed)).view.code);
  });
});

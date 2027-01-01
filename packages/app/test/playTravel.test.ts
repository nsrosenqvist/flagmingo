import { describe, expect, it } from 'vitest';
import { FLIGHT_MS, GO_ON_GUARD_MS, PAUSE_MS, playTravel, readProgress, writeProgress, type TravelChoice, type TravelSession } from '../src/index';
import { NO_PROGRESS } from '@flags/domain';
import { COUNTRIES, EUROPE, HOME, MemoryCatalog, ports } from './fixtures';

/** The fixtures' countries where they lie, more or less: a trip asks how far apart they are. */
const CENTERS: Readonly<Record<string, readonly [number, number]>> = {
  SE: [15, 62],
  NO: [9, 61],
  DK: [9, 56],
  FI: [26, 63],
  IS: [-18, 65],
  IE: [-8, 53],
  NL: [5, 52],
  DE: [10, 51],
  FR: [2, 46],
  AT: [14, 47],
  ES: [-3, 40],
  IT: [12, 43],
};
const catalog = new MemoryCatalog({ countries: COUNTRIES.map((country) => ({ ...country, center: CENTERS[country.code]! })) });
const REGION = { ...EUROPE, bounds: [-24, 34, 32, 71] } as const;

const play = (level: 'easy' | 'medium', more: Partial<TravelChoice> = {}, outside = ports(1, catalog)) => ({
  outside,
  session: playTravel({ level, region: REGION, home: HOME, firstRound: false, own: 'SE', flies: true, ...more }, outside),
});
const asked = (session: TravelSession): string => session.view.question!.code;
const wrong = (session: TravelSession): string => session.view.places.find(({ code, isOpen }) => isOpen && code !== asked(session))!.code;
/** Flies to the country asked for, and on to the next ask. */
function flyThere({ session, outside }: ReturnType<typeof play>): void {
  session.tap(asked(session));
  outside.timer.pass(FLIGHT_MS);
  outside.timer.pass(PAUSE_MS);
}

describe('a trip being flown', () => {
  it('asks for a country, flies there, says its name on landing, and asks for the next', () => {
    const { session, outside } = play('easy');
    const code = asked(session);
    expect(outside.voice.take()).toEqual([{ kind: 'fly-to', code }]);
    session.tap(code);
    expect(session.view.stage).toBe('flying');
    expect([session.asked, outside.voice.take()]).toEqual([[{ kind: 'fly-to', code }], []]);
    outside.timer.pass(FLIGHT_MS - 1);
    expect(session.view.stage).toBe('flying');
    outside.timer.pass(1);
    expect(session.view).toMatchObject({ stage: 'landed', stops: [code] });
    expect(session.asked).toEqual([{ kind: 'right', code }]);
    expect(outside.voice.take()).toEqual(['right', { kind: 'name', code }]);
    outside.timer.pass(PAUSE_MS);
    expect(session.view.stage).toBe('asking');
    expect(outside.voice.take()).toEqual([{ kind: 'fly-to', code: asked(session) }]);
  });

  it('lands at a press on the way, but not at the second tap of a double one, and goes on at another', () => {
    const { session, outside } = play('easy');
    session.tap(asked(session));
    session.next();
    expect(session.view.stage).toBe('flying');
    outside.timer.pass(GO_ON_GUARD_MS);
    session.next();
    expect(session.view.stage).toBe('landed');
    session.next();
    expect(session.view.stage).toBe('landed');
    outside.timer.pass(GO_ON_GUARD_MS);
    session.next();
    expect(session.view.stage).toBe('asking');
    session.next();
    expect([session.view.stage, outside.timer.waiting]).toEqual(['asking', 0]);
  });

  it('is there at once where the device asks for less motion', () => {
    const { session, outside } = play('easy', { flies: false });
    const code = asked(session);
    session.tap(code);
    expect(session.view).toMatchObject({ stage: 'landed', stops: [code] });
    for (let legs = 1; legs < 8; legs++) {
      outside.timer.pass(PAUSE_MS);
      session.tap(asked(session));
    }
    outside.timer.pass(PAUSE_MS);
    expect(session.view.stage).toBe('over');
  });

  it('asks back to where it has been after two new countries, flies home after the last, and ends', () => {
    const game = play('easy');
    const { session, outside } = game;
    flyThere(game);
    flyThere(game);
    expect(session.asked).toEqual([{ kind: 'fly-back', code: session.view.stops[0] }]);
    for (let legs = 2; legs < 8; legs++) flyThere(game);
    expect(session.view).toMatchObject({ stage: 'flying', traveler: { at: 'SE' } });
    expect(session.asked).toEqual([{ kind: 'fly-home' }]);
    outside.voice.take();
    session.repeat();
    expect(outside.voice.take()).toEqual([{ kind: 'fly-home' }]);
    outside.timer.pass(FLIGHT_MS);
    expect(session.view).toMatchObject({ stage: 'over', firstTry: null });
    expect(outside.voice.take()).toEqual(['end', { kind: 'play-again' }]);
    session.repeat();
    expect(outside.voice.take()).toEqual(['end', { kind: 'play-again' }]);
    session.leave();
    expect(readProgress(outside.store)).toMatchObject({ rounds: 1, trips: 1 });
  });

  it('says where a detour came to, with no sound, and on easy what was asked again', () => {
    const game = play('easy');
    const { session, outside } = game;
    flyThere(game);
    flyThere(game);
    const [code, detour] = [asked(session), wrong(session)];
    session.tap(detour);
    outside.voice.take();
    outside.timer.pass(FLIGHT_MS);
    const said = [
      { kind: 'this-is', code: detour },
      { kind: 'fly-back', code },
    ];
    expect([outside.voice.take(), session.said]).toEqual([said, said]);
    expect(session.view.stage).toBe('asking');
    expect(outside.timer.waiting).toBe(0);
  });

  it('never says the name on medium before the landing, pointed out or not', () => {
    const { session, outside } = play('medium');
    const code = asked(session);
    expect(outside.voice.take()).toEqual([{ kind: 'where' }]);
    for (let detours = 0; detours < 2; detours++) {
      const detour = wrong(session);
      session.tap(detour);
      outside.timer.pass(FLIGHT_MS);
      expect(outside.voice.take()).toEqual([{ kind: 'this-is', code: detour }]);
      expect(session.asked).toEqual([{ kind: 'where' }]);
    }
    expect(session.view.question!.hint).toBe(true);
    session.repeat();
    expect(outside.voice.take()).toEqual([{ kind: 'where' }]);
    session.tap(code);
    outside.timer.pass(FLIGHT_MS);
    expect(outside.voice.take()).toEqual(['right', { kind: 'name', code }]);
    session.repeat();
    expect(outside.voice.take()).toEqual([{ kind: 'name', code }]);
  });

  it('points the right one out by its name on easy', () => {
    const game = play('easy', {}, ports(3, catalog));
    const { session, outside } = game;
    // On to an ask with three to choose from.
    while (session.view.places.filter(({ isOpen }) => isOpen).length < 3) flyThere(game);
    const code = asked(session);
    for (let detours = 0; detours < 2; detours++) {
      session.tap(wrong(session));
      outside.timer.pass(FLIGHT_MS);
    }
    expect(session.asked).toEqual([{ kind: 'here', code }]);
  });

  it('says what it is as it opens on easy', () => {
    const { session, outside } = play('easy', { firstRound: true, region: { ...REGION, kind: 'world', id: 'world' } });
    expect(outside.voice.take()).toEqual([
      { kind: 'game', mode: 'travel' },
      { kind: 'fly-to', code: asked(session) },
    ]);
  });

  it('rests out of sight, flies the way again when it is back, and does nothing once it is left', () => {
    const { session, outside } = play('easy');
    session.tap(asked(session));
    outside.timer.pass(FLIGHT_MS - 100);
    session.pause();
    outside.timer.pass(FLIGHT_MS);
    expect(session.view.stage).toBe('flying');
    session.resume();
    outside.timer.pass(FLIGHT_MS - 1);
    expect(session.view.stage).toBe('flying');
    outside.timer.pass(1);
    expect(session.view.stage).toBe('landed');
    session.leave();
    session.next();
    session.repeat();
    session.tap('NO');
    outside.timer.pass(PAUSE_MS);
    expect(session.view.stage).toBe('landed');
    expect(Object.keys(readProgress(outside.store).countries)).toEqual(session.view.stops);
  });

  it('counts what is right at the first try on medium, and keeps it', () => {
    const game = play('medium');
    const { session, outside } = game;
    session.tap(wrong(session));
    outside.timer.pass(FLIGHT_MS);
    const first = asked(session);
    while (session.view.question !== null) flyThere(game);
    outside.timer.pass(FLIGHT_MS);
    expect(session.view).toMatchObject({ stage: 'over', total: 10, firstTry: 9 });
    const { countries, trips } = readProgress(outside.store);
    expect([countries[first], trips]).toEqual([{ found: 1, missed: 1 }, 0]);
  });

  it('is over as it opens where there is nowhere to fly', () => {
    const { session, outside } = play('medium', { region: { ...REGION, countries: ['SE'] } });
    expect([session.view.stage, outside.voice.take()]).toEqual(['over', ['end']]);
  });

  it('takes the trips finished before into account', () => {
    const outside = ports(1, catalog);
    writeProgress(outside.store, { ...NO_PROGRESS, trips: 9 });
    expect(play('easy', {}, outside).session.view.total).toBe(5);
  });
});

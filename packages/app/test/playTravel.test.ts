import { describe, expect, it, vi } from 'vitest';
import { DOUBLE_TAP_MS, playTravel, readProgress, TRIP_TIMES, writeProgress, type TravelChoice, type TravelSession } from '../src/index';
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

const MAP = { width: 320, height: 440 };

const play = (level: 'easy' | 'medium' | 'hard', more: Partial<TravelChoice> = {}, outside = ports(1, catalog)) => ({
  outside,
  session: playTravel({ level, region: REGION, home: HOME, firstRound: false, own: 'SE', flies: true, map: MAP, ...more }, outside),
});
const asked = (session: TravelSession): string => session.view.question!.code;
const wrong = (session: TravelSession): string => session.view.places.find(({ code, state }) => state === 'open' && code !== asked(session))!.code;
/** Flies to the country asked for, and on to the next ask. */
function flyThere({ session, outside }: ReturnType<typeof play>): void {
  session.tap(asked(session));
  outside.timer.pass(TRIP_TIMES.flight);
  outside.timer.pass(TRIP_TIMES.landed);
}

describe('a trip being flown', () => {
  it('chooses the first countries again once the map is laid out, and says nothing more', () => {
    const { session, outside } = play('medium');
    const code = asked(session);
    outside.voice.take();
    const heard = vi.fn();
    session.subscribe(heard);
    session.laidOut({ width: 500, height: 150 });
    expect(heard).toHaveBeenCalledOnce();
    expect([asked(session), outside.voice.take()]).toEqual([code, []]);
    expect(session.view.places.filter(({ state }) => state === 'open').length).toBeLessThan(6);
  });

  it('keeps the countries lit up where the map changes its size, and lights fewer on a small one from the next ask', () => {
    const lit = ({ session }: ReturnType<typeof play>) => session.view.places.filter(({ state }) => state === 'open').length;
    const [still, turned] = [play('medium'), play('medium')];
    expect(lit(turned)).toBe(6);
    turned.session.onMap({ width: 500, height: 150 });
    expect(lit(turned)).toBe(6);
    flyThere(turned);
    flyThere(still);
    expect(lit(turned)).toBeLessThan(lit(still));
  });

  it('asks for a country, flies there, says its name on landing, and asks for the next', () => {
    const { session, outside } = play('easy');
    const code = asked(session);
    expect(outside.voice.take()).toEqual([{ kind: 'fly-to', code }]);
    session.tap(code);
    expect(session.view.stage).toBe('flying');
    expect([session.asked, outside.voice.take()]).toEqual([[{ kind: 'fly-to', code }], []]);
    outside.timer.pass(TRIP_TIMES.flight - 1);
    expect(session.view.stage).toBe('flying');
    outside.timer.pass(1);
    expect(session.view).toMatchObject({ stage: 'landed', stops: [code] });
    expect(session.asked).toEqual([{ kind: 'right', code }]);
    expect(outside.voice.take()).toEqual(['right', { kind: 'name', code }]);
    outside.timer.pass(TRIP_TIMES.landed);
    expect(session.view.stage).toBe('asking');
    expect(outside.voice.take()).toEqual([{ kind: 'fly-to', code: asked(session) }]);
  });

  it('lands at a press on the way, but not at the second tap of a double one, and goes on at another', () => {
    const { session, outside } = play('easy');
    session.tap(asked(session));
    session.next();
    expect(session.view.stage).toBe('flying');
    outside.timer.pass(TRIP_TIMES.doubleTap);
    session.next();
    expect(session.view.stage).toBe('landed');
    session.next();
    expect(session.view.stage).toBe('landed');
    outside.timer.pass(TRIP_TIMES.doubleTap);
    session.next();
    expect(session.view.stage).toBe('asking');
    session.next();
    expect(session.view.stage).toBe('asking');
    outside.timer.pass(TRIP_TIMES.flight);
    expect([session.view.stage, outside.timer.waiting]).toEqual(['asking', 0]);
  });

  it('takes the second tap of a double one that goes on for no answer, nor one on the button that turns the ticket, and a later one at once', () => {
    for (const level of ['medium', 'hard'] as const) {
      const game = play(level);
      const { session, outside } = game;
      if (level === 'hard') session.repeat();
      else {
        flyThere(game);
        session.tap(asked(session));
        outside.timer.pass(TRIP_TIMES.flight);
        outside.timer.pass(TRIP_TIMES.doubleTap);
        session.next();
      }
      expect(session.view.stage).toBe('asking');
      outside.voice.take();
      const other = wrong(session);
      outside.timer.pass(DOUBLE_TAP_MS - 1);
      session.tap(other);
      expect([outside.voice.take(), session.view.places.some(({ state }) => state === 'wrong')]).toEqual([[], false]);
      outside.timer.pass(1);
      session.tap(other);
      expect(outside.voice.take()[0]).toBe('wrong');
    }
  });

  it('is there at once where the device asks for less motion', () => {
    const { session, outside } = play('easy', { flies: false });
    const code = asked(session);
    session.tap(code);
    expect(session.view).toMatchObject({ stage: 'landed', stops: [code] });
    for (let stops = 1; stops < 8; stops++) {
      outside.timer.pass(TRIP_TIMES.landed);
      session.tap(asked(session));
    }
    outside.timer.pass(TRIP_TIMES.landed);
    expect(session.view.stage).toBe('over');
  });

  it('asks back to where it has been after two new countries, and ends once it has landed at the last', () => {
    const game = play('easy');
    const { session, outside } = game;
    flyThere(game);
    flyThere(game);
    expect(session.asked).toEqual([{ kind: 'fly-back', code: session.view.stops[0] }]);
    for (let stops = 2; stops < 7; stops++) flyThere(game);
    const last = asked(session);
    session.tap(last);
    outside.timer.pass(TRIP_TIMES.flight);
    outside.voice.take();
    // The last country has the time on the ground that every other had.
    outside.timer.pass(TRIP_TIMES.landed - 1);
    expect(session.view).toMatchObject({ stage: 'landed', traveler: { at: last } });
    expect([session.asked, outside.voice.take()]).toEqual([[{ kind: 'right', code: last }], []]);
    outside.timer.pass(1);
    expect(session.view).toMatchObject({ stage: 'over', firstTry: null });
    expect(outside.voice.take()).toEqual(['end', { kind: 'play-again' }]);
    session.repeat();
    expect(outside.voice.take()).toEqual(['end', { kind: 'play-again' }]);
    session.leave();
    expect(readProgress(outside.store)).toMatchObject({ rounds: 1, trips: 1, options: { travel: 4 } });
  });

  it('stays where it is at a wrong country: its sound, its name, and the right one where that is pointed out', () => {
    const game = play('easy');
    const { session, outside } = game;
    flyThere(game);
    const [code, pressed, { at }] = [asked(session), wrong(session), session.view.traveler];
    outside.voice.take();
    session.tap(pressed);
    expect(session.view).toMatchObject({ stage: 'asking', traveler: { at, flying: false }, question: { hint: true } });
    expect(outside.voice.take()).toEqual(['wrong', { kind: 'thats', code: pressed }, { kind: 'here', code }]);
    expect([session.asked, outside.timer.waiting]).toEqual([[{ kind: 'here', code }], 0]);
    session.tap(pressed);
    expect(outside.voice.take()).toEqual([]);
  });

  it('never says the name of a new country on medium before the landing, pointed out or not', () => {
    const { session, outside } = play('medium');
    const code = asked(session);
    expect(outside.voice.take()).toEqual([{ kind: 'fly-to-flag' }]);
    for (let tries = 0; tries < 2; tries++) {
      const pressed = wrong(session);
      session.tap(pressed);
      expect(outside.voice.take()).toEqual(['wrong', { kind: 'thats', code: pressed }]);
      expect(session.asked).toEqual([{ kind: 'fly-to-flag' }]);
    }
    expect(session.view.question!.hint).toBe(true);
    session.repeat();
    expect(outside.voice.take()).toEqual([{ kind: 'fly-to-flag' }]);
    session.tap(code);
    outside.timer.pass(TRIP_TIMES.flight);
    expect(outside.voice.take()).toEqual(['right', { kind: 'name', code }]);
    session.repeat();
    expect(outside.voice.take()).toEqual([{ kind: 'name', code }]);
  });

  it('tells from its start all that the bar may come to hold, and whether with a flag', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const game = play(level);
      const { session, outside } = game;
      const ahead = session.askedAhead.map((one) => JSON.stringify(one));
      const held = () => JSON.stringify({ lines: session.asked, hasFlag: session.view.question!.showsFlag });
      while (session.view.stage !== 'over') {
        expect(ahead).toContain(held());
        if (session.view.stage === 'ticket') {
          session.repeat();
          outside.timer.pass(DOUBLE_TAP_MS);
          expect(ahead).toContain(held());
        }
        session.tap(asked(session));
        outside.timer.pass(TRIP_TIMES.flight);
        expect(ahead).toContain(held());
        outside.timer.pass(TRIP_TIMES.landed);
      }
    }
  });

  it('asks back by name on medium', () => {
    const game = play('medium');
    for (let stops = 0; stops < 3; stops++) flyThere(game);
    expect(game.session.view.question).toMatchObject({ kind: 'back', showsFlag: false });
    expect(game.session.asked).toEqual([{ kind: 'fly-back', code: asked(game.session) }]);
  });

  it('turns the ticket over on hard at a press on the question, and up again, with a card’s sound, and names nothing', () => {
    const { session, outside } = play('hard');
    expect([outside.voice.take(), session.view.stage]).toEqual([[{ kind: 'ticket' }], 'ticket']);
    session.tap(asked(session));
    session.next();
    expect(session.view.stage).toBe('ticket');
    session.repeat();
    expect([outside.voice.take(), session.view.stage, session.asked]).toEqual([['turn', { kind: 'next-stop' }], 'asking', [{ kind: 'next-stop' }]]);
    session.repeat();
    expect([outside.voice.take(), session.view.ticket!.isUp]).toEqual([['turn', { kind: 'ticket' }], true]);
    session.repeat();
    outside.timer.pass(DOUBLE_TAP_MS);
    session.tap(asked(session));
    outside.timer.pass(TRIP_TIMES.flight);
    outside.voice.take();
    session.repeat();
    expect(outside.voice.take()).toEqual([{ kind: 'name', code: asked(session) }]);
  });

  it('says of a country with the same flag that it looks the same', () => {
    const twins = new MemoryCatalog({
      countries: COUNTRIES.map((country) => ({
        ...country,
        center: CENTERS[country.code]!,
        twin: country.code === 'NO' ? 'IS' : country.code === 'IS' ? 'NO' : null,
      })),
    });
    const game = play('hard', {}, ports(1, twins));
    const { session, outside } = game;
    while (asked(session) !== 'NO' && asked(session) !== 'IS') {
      if (session.view.stage === 'ticket') session.repeat();
      flyThere(game);
    }
    if (session.view.stage === 'ticket') session.repeat();
    outside.voice.take();
    const twin = asked(session) === 'NO' ? 'IS' : 'NO';
    session.tap(twin);
    expect([outside.voice.take(), session.view.stage]).toEqual([[{ kind: 'twin', code: twin }], 'asking']);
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
    outside.timer.pass(TRIP_TIMES.flight - 100);
    session.pause();
    outside.timer.pass(TRIP_TIMES.flight);
    expect(session.view.stage).toBe('flying');
    session.resume();
    outside.timer.pass(TRIP_TIMES.flight - 1);
    expect(session.view.stage).toBe('flying');
    outside.timer.pass(1);
    expect(session.view.stage).toBe('landed');
    session.leave();
    session.next();
    session.repeat();
    session.tap('NO');
    outside.timer.pass(TRIP_TIMES.landed);
    expect(session.view.stage).toBe('landed');
    expect(Object.keys(readProgress(outside.store).countries)).toEqual(session.view.stops);
  });

  it('counts what is right at the first try on medium, and keeps it', () => {
    const game = play('medium');
    const { session, outside } = game;
    session.tap(wrong(session));
    const first = asked(session);
    while (session.view.question !== null) flyThere(game);
    expect(session.view).toMatchObject({ stage: 'over', total: 10, firstTry: 9 });
    const { countries, trips } = readProgress(outside.store);
    expect([countries[first], trips]).toEqual([{ found: 1, missed: 1, met: 1, foundOnEasy: false }, 0]);
  });

  it('is over as it opens where there is nowhere to fly', () => {
    const { session, outside } = play('medium', { region: { ...REGION, countries: ['SE'] } });
    expect([session.view.stage, outside.voice.take()]).toEqual(['over', ['end']]);
  });

  it('takes the trips finished before into account', () => {
    const outside = ports(1, catalog);
    writeProgress(outside.store, { ...NO_PROGRESS, trips: 9, options: { travel: 4 } });
    expect(play('easy', {}, outside).session.view.total).toBe(8);
  });
});

import { describe, expect, it } from 'vitest';
import { definitionOf, LEVELS, MODES, type Level, type ModeId } from '@flags/domain';
import { DOUBLE_TAP_MS, GO_ON_GUARD_MS, PAUSE_MS, playRound, readProgress, type Line, type RoundSession, type Sound, type Timer } from '../src/index';
import { linesForOpening } from '../src/spoken';
import { COUNTRIES, EUROPE, HOME, MemoryCatalog, nameOf, ports, region, seeded } from './fixtures';

const play = (mode: ModeId, level: Level, where = EUROPE, outside = ports()) => ({
  outside,
  session: playRound({ mode, level, region: where, home: HOME, locale: 'en-US', firstRound: false }, outside),
});
const asked = (session: RoundSession) => session.view.question!;
const tapRight = (session: RoundSession) => session.tap(asked(session).code);
const tapWrong = (session: RoundSession) => {
  const { code, options } = asked(session);
  const tapped = options.find((option) => option.state === 'open' && option.code !== code)!.code;
  session.tap(tapped);
  return tapped;
};

describe('a round being played', () => {
  it('asks aloud, cheers a right answer with a sound, and goes on by itself after a pause', () => {
    const { session, outside } = play('find-flag', 'easy');
    const { code } = asked(session);
    expect(outside.voice.take()).toEqual([{ kind: 'find', code }]);
    tapRight(session);
    expect(session.view.answered).toEqual({ code, firstTry: true });
    // The question said the name: the sound is all that is heard, and the screen still says "Yes!" with it.
    expect(outside.voice.take()).toEqual(['right']);
    expect(session.said).toEqual([{ kind: 'right', code }]);
    outside.timer.pass(PAUSE_MS - 1);
    expect(asked(session).code).toBe(code);
    outside.timer.pass(1);
    expect(asked(session).code).not.toBe(code);
    expect(outside.voice.take()).toEqual([{ kind: 'find', code: asked(session).code }]);
  });

  it('names what was tapped, and points the right one out at the second', () => {
    const { session, outside } = play('map-find', 'medium');
    const { code } = asked(session);
    outside.voice.take();
    expect(outside.voice.take()).toEqual([]);
    const first = tapWrong(session);
    expect(outside.voice.take()).toEqual(['wrong', { kind: 'thats', code: first }]);
    const second = tapWrong(session);
    expect(outside.voice.take()).toEqual(['wrong', { kind: 'thats', code: second }, { kind: 'here', code }]);
    session.repeat();
    expect(outside.voice.take()).toEqual([{ kind: 'here', code }]);
    expect(outside.timer.waiting).toBe(0);
  });

  it('goes on at next, and the pause then moves nothing', () => {
    const { session, outside } = play('find-flag', 'medium');
    session.next();
    expect(session.view.done).toBe(0);
    tapRight(session);
    outside.timer.pass(GO_ON_GUARD_MS);
    session.next();
    const { code } = asked(session);
    outside.timer.pass(DOUBLE_TAP_MS);
    expect(outside.timer.waiting).toBe(0);
    outside.timer.pass(PAUSE_MS * 2);
    expect(asked(session).code).toBe(code);
  });

  it('takes a double tap once', () => {
    const { session, outside } = play('find-flag', 'medium');
    outside.voice.take();
    const { code } = asked(session);
    session.tap(code);
    session.tap(code);
    expect(outside.voice.take()).toHaveLength(1);
    expect(outside.timer.waiting).toBe(2);
    session.repeat();
    expect(outside.voice.take()).toEqual([{ kind: 'name', code }]);
  });

  it('doesn’t go on at a tap just after a right answer: a double tap is one answer', () => {
    const { session, outside } = play('find-flag', 'medium');
    const { code } = asked(session);
    tapRight(session);
    session.next();
    outside.timer.pass(GO_ON_GUARD_MS - 1);
    session.next();
    expect(session.view.answered?.code).toBe(code);
    outside.timer.pass(1);
    session.next();
    expect([session.view.answered, asked(session).code === code]).toEqual([null, false]);
  });

  it('takes the second tap of a double one that goes on for no answer, and a tap after that at once', () => {
    const { session, outside } = play('map-find', 'easy');
    tapRight(session);
    outside.timer.pass(GO_ON_GUARD_MS);
    session.next();
    outside.voice.take();
    outside.timer.pass(DOUBLE_TAP_MS - 1);
    tapWrong(session);
    expect([outside.voice.take(), asked(session).options.some(({ state }) => state === 'wrong')]).toEqual([[], false]);
    outside.timer.pass(1);
    tapWrong(session);
    expect(outside.voice.take()[0]).toBe('wrong');
    // The game going on by itself holds no tap: nobody tapped.
    tapRight(session);
    outside.timer.pass(PAUSE_MS);
    outside.voice.take();
    tapWrong(session);
    expect(outside.voice.take()[0]).toBe('wrong');
  });

  it('goes on at a tap after the guard, and at once after the app was away', () => {
    const { session, outside } = play('find-flag', 'medium');
    tapRight(session);
    outside.timer.pass(GO_ON_GUARD_MS);
    session.next();
    expect(session.view.answered).toBeNull();
    outside.timer.pass(DOUBLE_TAP_MS);
    const { code } = asked(session);
    tapRight(session);
    session.pause();
    session.resume();
    expect(outside.timer.waiting).toBe(1);
    session.next();
    expect([session.view.answered, asked(session).code === code]).toEqual([null, false]);
  });

  it('goes on by itself after the pause, guard or no guard: the guard holds back the player’s tap only', () => {
    // A clock that runs what the test says when it says: the pause ends while the guard still holds.
    const due = new Map<number, () => void>();
    const timer: Timer = {
      after: (ms, run) => {
        due.set(ms, run);
        return () => void due.delete(ms);
      },
    };
    const session = playRound({ mode: 'find-flag', level: 'medium', region: EUROPE, home: HOME, locale: 'en-US', firstRound: false }, { ...ports(), timer });
    const { code } = asked(session);
    tapRight(session);
    due.get(PAUSE_MS)!();
    expect([session.view.answered, asked(session).code === code, due.has(GO_ON_GUARD_MS)]).toEqual([null, false, true]);
  });

  it('says the end and keeps the progress, which the next round starts from', () => {
    const { session, outside } = play('find-flag', 'easy');
    for (let question = 0; question < 5; question++) {
      tapRight(session);
      outside.timer.pass(PAUSE_MS);
    }
    expect(session.view).toMatchObject({ over: true, done: 5, scored: false });
    expect(outside.voice.take().slice(-2)).toEqual(['end', { kind: 'play-again' }]);
    expect(session.said).toEqual([{ kind: 'round-over' }, { kind: 'play-again' }]);
    const progress = readProgress(outside.store);
    expect(Object.keys(progress.countries)).toHaveLength(5);
    expect(progress.options).toEqual({ 'find-flag': 3 });
    session.leave();
    expect(readProgress(outside.store)).toEqual(progress);
    expect(asked(play('find-flag', 'easy', EUROPE, outside).session).options).toHaveLength(3);
  });

  it('stops everything when left, and keeps what was found', () => {
    const { session, outside } = play('find-flag', 'easy');
    let changes = 0;
    session.subscribe(() => changes++);
    const { code } = asked(session);
    tapRight(session);
    outside.voice.take();
    session.leave();
    session.leave();
    expect(outside.voice.stops).toBe(1);
    expect(outside.timer.waiting).toBe(0);
    const view = session.view;
    outside.timer.pass(PAUSE_MS);
    session.tap(code);
    session.type('Sweden');
    session.repeat();
    session.next();
    expect([session.view, outside.voice.take(), changes]).toEqual([view, [], 1]);
    expect(readProgress(outside.store)).toMatchObject({ rounds: 1, countries: { [code]: { found: 1 } } });
  });

  it('rests while the app is out of sight: silent and still, with what was found kept once', () => {
    const { session, outside } = play('find-flag', 'easy');
    session.pause();
    session.resume();
    expect(outside.timer.waiting).toBe(0);
    const { code } = asked(session);
    tapRight(session);
    session.pause();
    expect([outside.timer.waiting, outside.voice.stops]).toEqual([0, 2]);
    expect(readProgress(outside.store)).toMatchObject({ rounds: 1, countries: { [code]: { found: 1 } } });
    session.resume();
    session.resume();
    outside.timer.pass(PAUSE_MS);
    expect(session.view.answered).toBeNull();
    const second = asked(session).code;
    tapRight(session);
    session.leave();
    session.pause();
    session.resume();
    expect(outside.voice.stops).toBe(3);
    expect(readProgress(outside.store)).toMatchObject({ rounds: 1, countries: { [code]: { found: 1 }, [second]: { found: 1 } } });
  });

  it('says the place that was picked in one breath with the first question, on easy in the first round', () => {
    const outside = ports();
    const choice = { mode: 'find-flag', level: 'easy', region: EUROPE, home: HOME, locale: 'en-US', firstRound: true } as const;
    const session = playRound(choice, outside);
    // No place was picked, and the game was named as it was.
    expect(outside.voice.heard).toEqual([[{ kind: 'find', code: asked(session).code }]]);
    const small = region('SE', 'NO');
    const near = playRound({ ...choice, mode: 'map-find', region: small }, outside);
    expect(outside.voice.heard.at(-1)).toEqual([
      { kind: 'place', region: small.id },
      { kind: 'find', code: asked(near).code },
    ]);
    const again = playRound({ ...choice, mode: 'map-find', region: small, firstRound: false }, outside);
    expect(outside.voice.heard.at(-1)).toEqual([{ kind: 'find', code: asked(again).code }]);
  });

  it('asks where a flag’s country is when the map is the answer, and which it is elsewhere', () => {
    expect(play('map-find', 'hard').session.said).toEqual([{ kind: 'where' }]);
    expect(play('name-flag', 'medium').session.said).toEqual([{ kind: 'which-country' }]);
    expect(play('name-country', 'hard').session.said).toEqual([{ kind: 'which-country' }]);
  });

  it('asks which flag a named country lit up on the map has, and says whose a wrong flag was', () => {
    const { session, outside } = play('which-flag', 'easy');
    const { code, clues, answer, options } = asked(session);
    expect({ clues, answer, options: options.length }).toEqual({ clues: ['name', 'place'], answer: 'flags', options: 2 });
    expect(outside.voice.take()).toEqual([{ kind: 'flag-of', code }]);
    const wrong = tapWrong(session);
    expect(outside.voice.take()).toEqual(['wrong', { kind: 'thats', code: wrong }]);
    session.repeat();
    expect(outside.voice.take()).toEqual([{ kind: 'flag-of', code }]);
    tapRight(session);
    // The question named the country: the sound says the rest.
    expect(outside.voice.take()).toEqual(['right']);
    expect(session.said).toEqual([{ kind: 'right', code }]);
  });

  it('says the end in two words where the buttons can be read, and again at a press', () => {
    const { session, outside } = play('find-flag', 'medium', region('SE'));
    tapRight(session);
    outside.timer.pass(GO_ON_GUARD_MS);
    session.next();
    expect(session.said).toEqual([{ kind: 'round-over' }]);
    outside.voice.take();
    session.repeat();
    expect([session.said, outside.voice.take()]).toEqual([[{ kind: 'round-over' }], ['end']]);
  });

  it('tells its listeners of each change, until they stop listening', () => {
    const { session, outside } = play('find-flag', 'medium');
    const seen: boolean[] = [];
    const stop = session.subscribe(() => seen.push(session.view.answered !== null));
    session.tap('??');
    tapWrong(session);
    tapRight(session);
    outside.timer.pass(GO_ON_GUARD_MS);
    session.next();
    expect(seen).toEqual([false, true, false]);
    stop();
    tapRight(session);
    expect(seen).toHaveLength(3);
  });

  it('asks only about the region, and knows every country’s name in a written answer', () => {
    const { session, outside } = play('name-flag', 'hard', region('NL'));
    expect(session.view).toMatchObject({ total: 1, region: 'some' });
    outside.voice.take();
    session.type('sweden');
    session.type('Atlantis');
    expect(outside.voice.take()).toEqual(['wrong', { kind: 'thats', code: 'SE' }, 'wrong', { kind: 'not-a-country' }]);
    expect(asked(session).options).toEqual([{ code: 'NL', state: 'open' }]);
    session.type('the netherlands');
    // The flag was asked about: the name follows the sound, which teaches it.
    expect(outside.voice.take()).toEqual(['right', { kind: 'name', code: 'NL' }]);
  });

  it('says that the flag looks the same for a flag’s twin, and leaves the question open', () => {
    const twins = COUNTRIES.slice(0, 2).map((country, index) => ({ ...country, twin: COUNTRIES[1 - index]!.code }));
    const outside = ports(1, new MemoryCatalog({ countries: twins }));
    const session = playRound({ mode: 'map-find', level: 'hard', region: region('SE', 'NO'), home: HOME, locale: 'en-US', firstRound: false }, outside);
    outside.voice.take();
    const other = asked(session).code === 'SE' ? 'NO' : 'SE';
    session.tap(other);
    expect(outside.voice.take()).toEqual([{ kind: 'twin', code: other }]);
    expect(asked(session).options.every((option) => option.state === 'open')).toBe(true);
    expect(outside.timer.waiting).toBe(0);
  });

  it('reads the names in the language played', () => {
    const options = { mode: 'name-flag', level: 'hard', region: region('AT'), home: HOME, firstRound: false } as const;
    const swedish = playRound({ ...options, locale: 'sv' }, ports());
    swedish.type('osterrike');
    expect(swedish.view.answered).toEqual({ code: 'AT', firstTry: true });
    const english = playRound({ ...options, locale: 'en-US' }, ports());
    english.type('osterrike');
    expect(english.view.answered).toBeNull();
  });

  it('doesn’t start in a language whose names aren’t here, in any mode', () => {
    const start = () => playRound({ mode: 'find-flag', level: 'easy', region: EUROPE, home: HOME, locale: 'de', firstRound: false }, ports());
    expect(start).toThrow('The names in de aren’t loaded');
  });
});

describe('the answer', () => {
  const QUESTION_MODES = LEVELS.flatMap((level) =>
    MODES.filter((mode) => definitionOf(mode, level))
      .filter((mode) => definitionOf(mode, level)!.play === 'questions')
      .map((mode) => ({ mode, level })),
  );

  it.each(QUESTION_MODES)('is never said before it is given, unless the name is the clue: $mode, $level', ({ mode, level }) => {
    for (let seed = 0; seed < 8; seed++) {
      const outside = ports(seed);
      const random = seeded(seed + 50);
      const { session } = play(mode, level, EUROPE, outside);
      const named = (heard: readonly (Line | Sound)[], code: string) => heard.some((line) => typeof line === 'object' && 'code' in line && line.code === code);
      let spoken = outside.voice.take();
      for (let steps = 0; !session.view.over; steps++) {
        expect(steps).toBeLessThan(2000);
        const { code, asksByName, options } = asked(session);
        if (!asksByName && !session.view.answered) {
          session.repeat();
          spoken = [...spoken, ...outside.voice.take()];
          expect(named([...spoken, ...session.said], code)).toBe(false);
          expect(session.said.length).toBeGreaterThan(0);
        }
        if (session.view.answered) outside.timer.pass(PAUSE_MS);
        else if (options.length === 0) session.type(random() < 0.7 ? `Atlantis ${steps}` : nameOf(code, 'en-US'));
        else session.tap(options[Math.floor(random() * options.length)]!.code);
        spoken = outside.voice.take();
      }
    }
  });
});

describe('the question bar', () => {
  const QUESTION_MODES = LEVELS.flatMap((level) =>
    MODES.filter((mode) => definitionOf(mode, level))
      .filter((mode) => definitionOf(mode, level)!.play === 'questions')
      .map((mode) => ({ mode, level })),
  );

  it.each(QUESTION_MODES)('holds the question a press says, without the opening, then what was said of the answer: $mode, $level', ({ mode, level }) => {
    const session = playRound({ mode, level, region: EUROPE, home: HOME, locale: 'en-US', firstRound: true }, ports());
    expect([...linesForOpening(level, mode, EUROPE), ...session.asked]).toEqual(session.said);
    const question = session.asked;
    const { code, answer } = asked(session);
    if (answer === 'typed') session.type('Atlantis');
    else tapWrong(session);
    expect(session.asked).toEqual(question);
    session.repeat();
    expect(session.said).toEqual(question);
    if (answer === 'typed') session.type(nameOf(code, 'en-US'));
    else tapRight(session);
    expect(session.view.answered).not.toBeNull();
    expect(session.asked).toEqual(session.said);
  });

  it('holds the end once the round is over', () => {
    const { session, outside } = play('find-flag', 'medium', region('SE'));
    tapRight(session);
    outside.timer.pass(PAUSE_MS);
    expect(session.asked).toEqual([{ kind: 'round-over' }]);
  });
});

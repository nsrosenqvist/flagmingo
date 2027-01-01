import { colorsOf, shapesOf, type Level } from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { DOUBLE_TAP_MS, PAUSE_MS, playPaint, readProgress, type PaintSession } from '../src/index';
import { linesForPaint } from '../src/spoken';
import { EUROPE, HOME, MemoryCatalog, ports, region } from './fixtures';

const play = (level: Level, where = EUROPE, outside = ports()) => ({
  outside,
  session: playPaint({ level, region: where, home: HOME, firstRound: false }, outside),
});

const designOf = (session: PaintSession) => new MemoryCatalog().paintable.find((flag) => flag.code === session.view.code)!;

/** Colors the flag being played right, by its parts. */
function paintRight(session: PaintSession): void {
  colorsOf(designOf(session)).forEach((color, index) => {
    session.tap({ kind: 'color', color });
    session.tap({ kind: 'part', index });
  });
}

/** A color the flag doesn't have, from those offered. */
const otherColor = (session: PaintSession) => session.view.palette.find((swatch) => !colorsOf(designOf(session)).includes(swatch.color))!.color;

describe('coloring in flags', () => {
  it('asks for a flag of the region, and says it again at a press', () => {
    const { session, outside } = play('easy');
    const { code } = session.view;
    expect(EUROPE.countries).toContain(code);
    expect(outside.voice.take()).toEqual([{ kind: 'paint', code }]);
    session.repeat();
    expect(outside.voice.take()).toEqual([{ kind: 'paint', code }]);
  });

  it('names the game on easy as it opens, in the first round only', () => {
    const again = ports();
    playPaint({ level: 'easy', region: EUROPE, home: HOME, firstRound: false }, again);
    expect(again.voice.take()).toEqual([{ kind: 'paint', code: expect.any(String) }]);
    const outside = ports();
    const session = playPaint({ level: 'easy', region: EUROPE, home: HOME, firstRound: true }, outside);
    expect(outside.voice.take()).toEqual([
      { kind: 'game', mode: 'paint' },
      { kind: 'paint', code: session.view.code },
    ]);
  });

  it('says "yes" in words with the sounds off, for the whole flag and not for a part, also at a press on the question', () => {
    const { session, outside } = play('easy');
    outside.voice.playsSounds = false;
    outside.voice.take();
    paintRight(session);
    const heard = outside.voice.take();
    expect(heard.at(-1)).toEqual({ kind: 'yes' });
    expect(heard.slice(0, -1).every((line) => typeof line === 'object' && line.kind === 'color')).toBe(true);
    session.repeat();
    expect(outside.voice.take()).toEqual([{ kind: 'yes' }]);
  });

  it.each(['easy', 'medium', 'hard'] as const)('names a color picked on %s, and plays the sound for a part colored right', (level) => {
    const { session, outside } = play(level);
    const own = level === 'hard' ? designOf(session).layout.kind : null;
    if (own) session.tap({ kind: 'layout', index: session.view.layouts.findIndex((layout) => layout.kind === own) });
    outside.timer.pass(PAUSE_MS);
    outside.voice.take();
    const [color] = colorsOf(designOf(session));
    session.tap({ kind: 'color', color: color! });
    expect(outside.voice.take()).toEqual([{ kind: 'color', color }]);
    expect(session.view.brush).toBe(color);
    session.tap({ kind: 'part', index: 0 });
    expect(outside.voice.take()).toEqual(['right']);
    expect(session.said).toEqual([]);
  });

  it('asks for a color first, and says which a part is where another was picked, for the pause', () => {
    const { session, outside } = play('medium');
    outside.voice.take();
    session.tap({ kind: 'part', index: 0 });
    expect(outside.voice.take()).toEqual([{ kind: 'pick-color' }]);
    const other = otherColor(session);
    session.tap({ kind: 'color', color: other });
    expect(outside.voice.take()).toEqual([{ kind: 'color', color: other }]);
    session.tap({ kind: 'part', index: 0 });
    const own = colorsOf(designOf(session))[0]!;
    expect(outside.voice.take()).toEqual(['wrong', { kind: 'part-is', color: own }]);
    expect(session.view.parts[0]!.state).toBe('slip');
    expect(session.said).toEqual([{ kind: 'part-is', color: own }]);
    outside.timer.pass(PAUSE_MS);
    expect(session.view.parts[0]!.state).toBe('blank');
    expect(session.said).toEqual([]);
    expect(outside.voice.take()).toEqual([]);
  });

  it('restarts the pause at a second slip, and lets a part colored meanwhile be', () => {
    const { session, outside } = play('medium');
    const colors = colorsOf(designOf(session));
    session.tap({ kind: 'color', color: otherColor(session) });
    session.tap({ kind: 'part', index: 0 });
    outside.timer.pass(PAUSE_MS - 1);
    session.tap({ kind: 'part', index: 1 });
    outside.timer.pass(PAUSE_MS - 1);
    expect(session.view.parts.map((part) => part.state).slice(0, 2)).toEqual(['blank', 'slip']);
    outside.timer.pass(1);
    expect(session.view.parts[1]!.state).toBe('blank');
    // A slip, then the right part colored before the pause ends: it stays colored, and the pause ends quietly.
    session.tap({ kind: 'part', index: 0 });
    session.tap({ kind: 'color', color: colors[0]! });
    session.tap({ kind: 'part', index: 0 });
    outside.voice.take();
    const view = session.view;
    outside.timer.pass(PAUSE_MS);
    expect(session.view).toBe(view);
    expect(session.view.parts[0]!.state).toBe('painted');
    expect(outside.voice.take()).toEqual([]);
  });

  it('takes a tap on the flag at a point, a part of the color picked within a finger’s reach of it', () => {
    const { session } = play('medium', region('NO'));
    expect(session.view.code).toBe('NO');
    session.tap({ kind: 'color', color: 'white' });
    // Norway's white is drawn from 300 to 350 across; drawn at 1100 units to 400 pixels, a finger reaches 77 units from it.
    session.tap({ kind: 'point', x: 240, y: 100, unitsPerPx: 1100 / 400 });
    expect(session.view.parts.map((part) => part.state)).toEqual(['blank', 'painted', 'blank']);
    session.tap({ kind: 'point', x: -500, y: 100, unitsPerPx: 1100 / 400 });
    session.tap({ kind: 'color', color: 'red' });
    session.tap({ kind: 'point', x: 290, y: 100, unitsPerPx: 1100 / 400 });
    expect(session.view.parts.map((part) => part.state)).toEqual(['painted', 'painted', 'blank']);
    expect(shapesOf(designOf(session))).toHaveLength(3);
  });

  it('cheers a finished flag, goes on to the next after the pause or at next, and ends', () => {
    const { session, outside } = play('easy');
    const first = session.view.code!;
    outside.voice.take();
    session.next();
    expect(session.view.code).toBe(first);
    paintRight(session);
    // The sound says the "yes", and the question said the flag's name: the screen shows both.
    expect(outside.voice.take().at(-1)).toBe('right');
    expect(session.said).toEqual([{ kind: 'painted', code: first }]);
    expect(session.view.stage).toBe('done');
    // A press on the question at a finished flag plays the sound again, and shows its name.
    session.repeat();
    expect(outside.voice.take()).toEqual(['right']);
    expect(session.said).toEqual([{ kind: 'painted', code: first }]);
    outside.timer.pass(PAUSE_MS);
    const second = session.view.code!;
    expect(second).not.toBe(first);
    expect(outside.voice.take()).toEqual([{ kind: 'paint', code: second }]);
    paintRight(session);
    session.next();
    // The pause is over; only a second tap's moment runs.
    outside.timer.pass(DOUBLE_TAP_MS);
    expect(outside.timer.waiting).toBe(0);
    for (let flag = 2; flag < 5; flag++) {
      paintRight(session);
      session.next();
      outside.timer.pass(DOUBLE_TAP_MS);
    }
    expect(session.view).toMatchObject({ over: true, finished: 5, flags: 5 });
    expect(session.said).toEqual([{ kind: 'round-over' }, { kind: 'play-again' }]);
    expect(outside.voice.take().slice(-2)).toEqual(['end', { kind: 'play-again' }]);
    session.repeat();
    expect(outside.voice.take()).toEqual(['end', { kind: 'play-again' }]);
    expect(Object.keys(readProgress(outside.store).countries).sort()).toEqual([...session.view.done].sort());
  });

  it('on hard has the layout chosen first, and says what a wrong one has', () => {
    const { session, outside } = play('hard');
    const { code } = session.view;
    expect(outside.voice.take()).toEqual([{ kind: 'which-layout', code }]);
    const own = designOf(session).layout.kind;
    const wrong = session.view.layouts.findIndex((layout) => layout.kind !== own);
    session.tap({ kind: 'layout', index: wrong });
    expect(outside.voice.take()).toEqual(['wrong', { kind: 'other-layout', layout: session.view.layouts[wrong]!.kind }]);
    session.tap({ kind: 'layout', index: wrong });
    expect(outside.voice.take()).toEqual([]);
    const right = session.view.layouts.findIndex((layout) => layout.kind === own);
    session.tap({ kind: 'layout', index: right });
    // Cheered by the sound for the pause, then the flag is asked for.
    expect(outside.voice.take()).toEqual(['right']);
    expect(session.view.layouts[right]!.state).toBe('right');
    session.tap({ kind: 'color', color: 'red' });
    expect(session.view.brush).toBeNull();
    outside.timer.pass(PAUSE_MS);
    expect(outside.voice.take()).toEqual([{ kind: 'paint', code }]);
    expect(session.view.stage).toBe('paint');
  });

  it('keeps what was finished when the player leaves, and does nothing after', () => {
    const { session, outside } = play('medium');
    const first = session.view.code!;
    paintRight(session);
    session.leave();
    expect(Object.keys(readProgress(outside.store).countries)).toEqual([first]);
    session.tap({ kind: 'color', color: 'red' });
    session.repeat();
    session.next();
    expect(session.view.stage).toBe('done');
  });

  it('is over at once where there is nothing to color', () => {
    const { session, outside } = play('easy', region('ES'));
    expect(session.view.over).toBe(true);
    expect(outside.voice.take()).toEqual(['end', { kind: 'play-again' }]);
    expect(session.said).toEqual([{ kind: 'round-over' }, { kind: 'play-again' }]);
    session.tap({ kind: 'point', x: 1, y: 1, unitsPerPx: 1 });
    expect(outside.voice.take()).toEqual([]);
  });

  it('holds in its bar the flag to color, also while what was said is a color, and a press on it says what it holds', () => {
    const { session, outside } = play('easy');
    const question = [{ kind: 'paint', code: session.view.code }];
    expect([session.asked, session.said]).toEqual([question, question]);
    session.tap({ kind: 'color', color: otherColor(session) });
    expect(session.said).not.toEqual(question);
    expect(session.asked).toEqual(question);
    outside.voice.take();
    session.repeat();
    expect([outside.voice.take(), session.said]).toEqual([session.asked, session.asked]);
  });

  it('asks to color the flag being played, and nothing once over', () => {
    const { session } = play('medium');
    const view = session.view;
    expect(linesForPaint(view)).toEqual([{ kind: 'paint', code: view.code }]);
    expect(linesForPaint({ ...view, over: true })).toEqual([]);
  });
});

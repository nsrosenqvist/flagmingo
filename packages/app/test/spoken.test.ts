import { describe, expect, it } from 'vitest';
import {
  answer,
  definitionOf,
  modesFor,
  next,
  PAINTS,
  startRound,
  viewOf,
  type Level,
  type ModeId,
  type PairsView,
  type Round,
  type RoundView,
} from '@flags/domain';
import {
  cueForAnswer,
  cueForCard,
  cueForEnd,
  cueForPaint,
  cueForPaintStep,
  cueForQuestion,
  cueForRight,
  cueOf,
  heardOf,
  linesForChoosing,
  linesForTile,
  linesForFlag,
  linesForOpening,
  linesForPaint,
  opened,
  replyChange,
  type Cue,
  type Line,
} from '../src/spoken';
import { COUNTRIES, seeded } from './fixtures';

/** A round as the domain starts it, of the fixtures' countries, or of those given. */
const start = (mode: ModeId, level: Level, codes?: readonly string[]): Round =>
  startRound({ mode, level, countries: COUNTRIES.filter(({ code }) => !codes || codes.includes(code)), region: 'some', random: seeded(1) });
const questionOf = (round: Round) => viewOf(round).question!;
/** An option that isn't the answer. */
const wrongOf = (round: Round) => questionOf(round).options.find(({ code, state }) => code !== questionOf(round).code && state === 'open')!.code;
/** The round with its question answered right, and what the answer came to. */
const answeredRight = (round: Round): { view: RoundView; outcome: ReturnType<typeof answer>['outcome'] } => {
  const after = answer(round, questionOf(round).code);
  return { view: viewOf(after.round), outcome: after.outcome };
};
const board = (...faces: ('flag' | 'name')[]): PairsView => ({
  level: 'hard',
  cards: faces.map((face) => ({ code: 'FI', face, state: 'down' })),
  matched: [],
  pairs: 1,
  turns: 0,
  over: false,
});

/** The wrong answer's sound, then every line shown. */
const buzzed = (lines: readonly Line[]): Cue => ({ shown: lines, sound: 'wrong', spoken: lines });

describe('what is shown and heard after something done right', () => {
  it('shows "yes" with the name, plays the sound for "yes", and says the name unless it was just heard', () => {
    const shown = [{ kind: 'right', code: 'FI' }];
    expect(cueForRight('FI', { nameSaid: false })).toEqual({ shown, sound: 'right', spoken: [{ kind: 'name', code: 'FI' }] });
    expect(cueForRight('FI', { nameSaid: true })).toEqual({ shown, sound: 'right', spoken: [] });
  });
});

describe('what is shown and heard after an answer', () => {
  it('plays a sound for a right answer, and says the name only where the question did not', () => {
    // Asked by name ("Can you find Finland?"): the sound says the rest.
    const byName = start('find-flag', 'easy');
    const code = questionOf(byName).code;
    const named = answeredRight(byName);
    expect(cueForAnswer(named.view, named.outcome)).toEqual({ shown: [{ kind: 'right', code }], sound: 'right', spoken: [] });
    // Asked by its flag: the name follows the sound, which teaches it.
    const byFlag = start('name-flag', 'medium');
    const flag = answeredRight(byFlag);
    expect(cueForAnswer(flag.view, flag.outcome)).toEqual({
      shown: [{ kind: 'right', code: questionOf(byFlag).code }],
      sound: 'right',
      spoken: [{ kind: 'name', code: questionOf(byFlag).code }],
    });
  });

  it('buzzes at a wrong answer, and says whose it was in full', () => {
    const round = start('find-flag', 'medium');
    const first = answer(round, wrongOf(round));
    expect(cueForAnswer(viewOf(first.round), first.outcome)).toEqual(buzzed([{ kind: 'thats', code: wrongOf(round) }]));
    // The second miss points the answer out, and where its name is no secret, names it.
    const tried = wrongOf(first.round);
    const second = answer(first.round, tried);
    expect(cueForAnswer(viewOf(second.round), second.outcome)).toEqual(
      buzzed([
        { kind: 'thats', code: tried },
        { kind: 'here', code: questionOf(round).code },
      ]),
    );
    const view = viewOf(round);
    expect(cueForAnswer(view, { kind: 'wrong', code: null })).toEqual(buzzed([{ kind: 'not-a-country' }]));
    expect(cueForAnswer(view, { kind: 'twin', code: 'SE' })).toEqual(cueOf([{ kind: 'twin', code: 'SE' }]));
    expect(cueForAnswer(view, { kind: 'ignored' })).toEqual(cueOf([]));
  });
});

describe('what is shown and heard as a card turns', () => {
  it('flips with a sound and names the card, but not a flag whose pair is its name', () => {
    expect(cueForCard(board('flag', 'flag'), { kind: 'turned', code: 'FI', face: 'flag' })).toEqual({
      shown: [{ kind: 'name', code: 'FI' }],
      sound: 'turn',
      spoken: [{ kind: 'name', code: 'FI' }],
    });
    expect(cueForCard(board('flag', 'name'), { kind: 'unlike', code: 'FI', face: 'flag' })).toEqual({ shown: [], sound: 'turn', spoken: [] });
    expect(cueForCard(board('flag', 'name'), { kind: 'ignored' })).toEqual(cueOf([]));
  });

  it('cheers a pair with the sound for a right answer, and names it', () => {
    expect(cueForCard(board('flag', 'name'), { kind: 'matched', code: 'FI', face: 'name' })).toEqual({
      shown: [{ kind: 'right', code: 'FI' }],
      sound: 'right',
      spoken: [{ kind: 'name', code: 'FI' }],
    });
  });
});

describe('what is shown and heard as a question opens and at the end', () => {
  it('says the question as it is shown, after the opening', () => {
    const round = start('find-flag', 'easy');
    expect(opened([{ kind: 'game', mode: 'find-flag' }], cueForQuestion(viewOf(round)))).toEqual(
      cueOf([
        { kind: 'game', mode: 'find-flag' },
        { kind: 'find', code: questionOf(round).code },
      ]),
    );
  });

  it('has nothing to ask once the round is over: the session says the end', () => {
    const round = start('map-find', 'easy', ['FI']);
    const over = viewOf(next(answer(round, questionOf(round).code).round));
    expect(over.over).toBe(true);
    expect(cueForQuestion(over)).toEqual(cueOf([]));
    const tapped = answer(next(answer(round, questionOf(round).code).round), 'FI');
    expect(cueForAnswer(viewOf(tapped.round), tapped.outcome)).toEqual(cueOf([]));
  });

  it('ends with a sound for "well done", and on easy asks aloud to play again', () => {
    expect(cueForEnd('easy')).toEqual({ shown: [{ kind: 'round-over' }, { kind: 'play-again' }], sound: 'end', spoken: [{ kind: 'play-again' }] });
    expect(cueForEnd('medium')).toEqual({ shown: [{ kind: 'round-over' }], sound: 'end', spoken: [] });
  });
});

describe('what is heard of a cue', () => {
  it('is as it was made with the sounds on, and words without a sound always', () => {
    const right = cueForRight('SE', { nameSaid: true });
    expect(heardOf(right, { playsSounds: true })).toMatchObject({ sound: 'right', spoken: [] });
    expect(heardOf(cueOf([{ kind: 'where' }]), { playsSounds: false })).toMatchObject({ sound: null, spoken: [{ kind: 'where' }] });
  });

  describe('with the sounds off', () => {
    const heard = (cue: Cue) => heardOf(cue, { playsSounds: false });

    it('has the "yes" in words: bare where the name was just heard, else after the name, which the next question must not cut off', () => {
      expect(heard(cueForRight('SE', { nameSaid: true }))).toEqual({ sound: null, spoken: [{ kind: 'yes' }] });
      expect(heard(cueForPaintStep({ kind: 'finished', code: 'EE' }))).toEqual({ sound: null, spoken: [{ kind: 'yes' }] });
      expect(heard(cueForRight('SE', { nameSaid: false }))).toEqual({ sound: null, spoken: [{ kind: 'name-yes', code: 'SE' }] });
    });

    it('has "well done" in words, before the question to play again', () => {
      expect(heard(cueForEnd('medium'))).toEqual({ sound: null, spoken: [{ kind: 'round-over' }] });
      expect(heard(cueForEnd('easy'))).toEqual({ sound: null, spoken: [{ kind: 'round-over' }, { kind: 'play-again' }] });
    });

    it('has the words after a wrong try or a card turned as they were', () => {
      expect(heard(cueForPaintStep({ kind: 'slip', color: 'red' }))).toEqual({ sound: null, spoken: [{ kind: 'part-is', color: 'red' }] });
    });

    it('is nothing for a part colored right or the right layout: they show no words', () => {
      expect(heard(cueForPaintStep({ kind: 'painted', color: 'red' }))).toEqual({ sound: null, spoken: [] });
    });
  });
});

describe('what is said as a game is picked and as it opens', () => {
  it('is on easy the game where it starts with no choice of place, or the place where one was chosen', () => {
    expect(linesForOpening('easy', 'pairs', { id: 'world' })).toEqual([{ kind: 'game', mode: 'pairs' }]);
    expect(linesForOpening('easy', 'map-find', { id: 'nordics' })).toEqual([{ kind: 'place', region: 'nordics' }]);
    expect(linesForOpening('medium', 'pairs', { id: 'world' })).toEqual([]);
  });

  it('names the game as it is picked on easy only where the places come first', () => {
    expect(linesForChoosing('easy', 'map-find')).toEqual([{ kind: 'game', mode: 'map-find' }]);
    expect(linesForChoosing('easy', 'find-flag')).toEqual([]);
    expect(linesForChoosing('medium', 'map-find')).toEqual([]);
  });

  it('is the game and how it is played on the level, on any level, where its tile is asked before it is picked', () => {
    const lines = [
      { kind: 'game', mode: 'pairs' },
      { kind: 'how-to-play', mode: 'pairs', level: 'hard' },
    ];
    expect(linesForTile('hard', 'pairs')).toEqual(lines);
  });

  // Every kind of place a game is played in: the rule reads the game, not the place, and this keeps it so.
  const EASY = modesFor('easy').flatMap((mode) => definitionOf(mode, 'easy')!.regions.map((kind) => ({ mode, kind })));

  it.each(EASY)('names the game once on easy, as it is picked or as it opens: $mode, in a place of kind $kind', ({ mode, kind }) => {
    const place = { id: `a ${kind}`, kind };
    const heard = [...linesForChoosing('easy', mode), ...linesForOpening('easy', mode, place)];
    expect(heard.filter((line) => line.kind === 'game')).toEqual([{ kind: 'game', mode }]);
  });
});

describe('what is shown and heard in coloring in', () => {
  it('plays the sound for "yes" for a part or shape done right, and shows the name of a finished flag', () => {
    expect(cueForPaintStep({ kind: 'painted', color: PAINTS[0] })).toEqual({ shown: [], sound: 'right', spoken: [] });
    expect(cueForPaintStep({ kind: 'layout-right', layout: 'cross' })).toEqual({ shown: [], sound: 'right', spoken: [] });
    expect(cueForPaintStep({ kind: 'finished', code: 'SE' })).toEqual({ shown: [{ kind: 'painted', code: 'SE' }], sound: 'right', spoken: [] });
    expect(cueForPaintStep({ kind: 'ignored' })).toEqual(cueOf([]));
  });

  it('buzzes at a part or shape that isn’t it, and says what it is; picking a color, or none yet, is no try', () => {
    expect(cueForPaintStep({ kind: 'slip', color: 'red' })).toEqual(buzzed([{ kind: 'part-is', color: 'red' }]));
    expect(cueForPaintStep({ kind: 'layout-wrong', layout: 'cross' })).toEqual(buzzed([{ kind: 'other-layout', layout: 'cross' }]));
    expect(cueForPaintStep({ kind: 'no-color' })).toEqual(cueOf([{ kind: 'pick-color' }]));
    expect(cueForPaintStep({ kind: 'picked', color: 'red' })).toEqual(cueOf([{ kind: 'color', color: 'red' }]));
  });

  it('asks what is left to do, and at a finished flag plays its sound again, as finishing it did', () => {
    expect(cueForPaint({ over: false, code: 'SE', stage: 'paint' })).toEqual(cueOf([{ kind: 'paint', code: 'SE' }]));
    expect(cueForPaint({ over: false, code: 'SE', stage: 'done' })).toEqual(cueForPaintStep({ kind: 'finished', code: 'SE' }));
    expect(linesForPaint({ over: false, code: 'SE', stage: 'done' })).toEqual([{ kind: 'painted', code: 'SE' }]);
    expect(cueForPaint({ over: true, code: null, stage: 'done' })).toEqual(cueOf([]));
  });
});

describe('a flag tapped where nothing is asked', () => {
  it('says its name', () => {
    expect(linesForFlag('SE')).toEqual([{ kind: 'name', code: 'SE' }]);
  });
});

describe('the reply written in the top bar', () => {
  it('is what a wrong answer came to, without the answer pointed out, which the question bar writes', () => {
    const round = start('find-flag', 'medium');
    const first = answer(round, wrongOf(round));
    const tried = wrongOf(first.round);
    const second = answer(first.round, tried);
    expect(replyChange(cueForAnswer(viewOf(second.round), second.outcome).shown)).toEqual({ kind: 'shown', lines: [{ kind: 'thats', code: tried }] });
    expect(replyChange(cueForAnswer(viewOf(round), { kind: 'wrong', code: null }).shown)).toEqual({ kind: 'shown', lines: [{ kind: 'not-a-country' }] });
  });

  it('is what a tap in coloring in came to: a part’s own color, a color to pick first, the color picked, the layout tapped', () => {
    expect(replyChange(cueForPaintStep({ kind: 'slip', color: 'red' }).shown)).toEqual({ kind: 'shown', lines: [{ kind: 'part-is', color: 'red' }] });
    expect(replyChange(cueForPaintStep({ kind: 'no-color' }).shown)).toEqual({ kind: 'shown', lines: [{ kind: 'pick-color' }] });
    expect(replyChange(cueForPaintStep({ kind: 'picked', color: 'red' }).shown)).toEqual({ kind: 'shown', lines: [{ kind: 'color', color: 'red' }] });
    expect(replyChange(cueForPaintStep({ kind: 'layout-wrong', layout: 'cross' }).shown)).toEqual({
      kind: 'shown',
      lines: [{ kind: 'other-layout', layout: 'cross' }],
    });
    expect(replyChange(cueForPaintStep({ kind: 'finished', code: 'SE' }).shown)).toEqual({ kind: 'cleared' });
  });

  it('goes with a question, a right answer or the end, and stays where nothing is said', () => {
    const round = start('which-flag', 'easy');
    expect(replyChange(cueForQuestion(viewOf(round)).shown)).toEqual({ kind: 'cleared' });
    const right = answeredRight(round);
    expect(replyChange(cueForAnswer(right.view, right.outcome).shown)).toEqual({ kind: 'cleared' });
    expect(replyChange(cueForEnd('medium').shown)).toEqual({ kind: 'cleared' });
    expect(replyChange(cueForPaint({ over: false, code: 'SE', stage: 'paint' }).shown)).toEqual({ kind: 'cleared' });
    // A part done right is a sound alone, and a part gone blank again says nothing.
    expect(replyChange(cueForPaintStep({ kind: 'painted', color: PAINTS[0] }).shown)).toEqual({ kind: 'kept' });
    expect(replyChange([])).toEqual({ kind: 'kept' });
  });
});

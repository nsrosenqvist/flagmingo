// @vitest-environment node
import { definitionOf, LEVELS, MODES, type AnswerKind, type QuestionsDefinition } from '@flags/domain';
import { expect, expectTypeOf, it } from 'vitest';
import { ANSWERS, boardOf, type AnswerSurface, type QuestionBoard } from '../../src/presentation/screens/play/questionBoard';

const questions: [string, QuestionsDefinition][] = MODES.flatMap((mode) =>
  LEVELS.flatMap((level) => {
    const definition = definitionOf(mode, level);
    return definition?.play === 'questions' ? [[`${mode} ${level}`, definition] as [string, QuestionsDefinition]] : [];
  }),
);
const boardFor = ({ clues, answer, map }: QuestionsDefinition) => boardOf({ code: 'FI', clues, answer, map });

it('draws every question of every mode from its clues and answer', () => {
  const boards = Object.fromEntries(questions.map(([name, definition]) => [name, boardFor(definition)]));
  const flags = { surface: 'flags', beside: null, picture: null, layout: 'options', waitsForMap: false, tapGoesOn: true };
  const flagPicture = { kind: 'flag' };
  expect(boards).toEqual({
    'find-flag easy': flags,
    'find-flag medium': flags,
    'find-flag hard': flags,
    'name-flag medium': { surface: 'names', beside: null, picture: flagPicture, layout: 'flag-over-words', waitsForMap: false, tapGoesOn: true },
    'name-flag hard': { surface: 'field', beside: null, picture: flagPicture, layout: 'flag-over-words', waitsForMap: false, tapGoesOn: false },
    'which-flag easy': {
      surface: 'flags',
      beside: null,
      picture: { kind: 'place', map: 'still' },
      layout: 'picture-over-flags',
      waitsForMap: true,
      tapGoesOn: true,
    },
    'map-find easy': { surface: 'map', beside: 'FI', map: 'returns', waitsForMap: false },
    'map-find medium': { surface: 'map', beside: 'FI', map: 'free', waitsForMap: false },
    'map-find hard': { surface: 'map', beside: 'FI', map: 'free', waitsForMap: false },
    'name-country medium': {
      surface: 'names',
      beside: null,
      picture: { kind: 'place', map: 'free' },
      layout: 'picture-beside-words',
      waitsForMap: true,
      tapGoesOn: true,
    },
    'name-country hard': {
      surface: 'field',
      beside: null,
      picture: { kind: 'place', map: 'free' },
      layout: 'picture-beside-words',
      waitsForMap: false,
      tapGoesOn: false,
    },
  });
});

it('draws a map exactly where the mode says how its map moves', () => {
  const drawsMap = (board: QuestionBoard) => board.surface === 'map' || board.picture?.kind === 'place';
  for (const [name, definition] of questions) expect([name, drawsMap(boardFor(definition))]).toEqual([name, definition.map !== null]);
  expect(() => boardOf({ code: 'FI', clues: ['place'], answer: 'names', map: null })).toThrow('draws a map, but its mode has none');
  expect(() => boardOf({ code: 'FI', clues: ['name'], answer: 'map', map: null })).toThrow('draws a map, but its mode has none');
});

it('puts a flag beside the words where it is one clue of more, and shows the place before it', () => {
  expect(boardOf({ code: 'FI', clues: ['name', 'flag'], answer: 'names', map: null })).toMatchObject({ beside: 'FI', picture: null });
  expect(boardOf({ code: 'FI', clues: ['flag', 'place'], answer: 'flags', map: 'still' })).toMatchObject({ beside: 'FI', picture: { kind: 'place' } });
});

it('gives every kind of answer each of its facts on the board: a new kind doesn’t typecheck until it has them', () => {
  expectTypeOf(ANSWERS).toExtend<Readonly<Record<AnswerKind, { readonly surface: AnswerSurface }>>>();
  // A field has the focus at once and goes on with its own button; options wait for their map, and a tap on the board goes on.
  const { typed, names, flags } = ANSWERS;
  expect([typed, names, flags].map((answer) => answer.surface !== 'map' && [answer.waitsForMap, answer.tapGoesOn])).toEqual([
    [false, false],
    [true, true],
    [true, true],
  ]);
  expect(ANSWERS.map.surface).toBe('map');
});

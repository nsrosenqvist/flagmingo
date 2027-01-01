import { expect, it } from 'vitest';
import { travelBoardOf } from '../../src/presentation/screens/play/travelBoard';

const question = { code: 'NO', kind: 'new', named: true, showsFlag: true, hint: false } as const;
const here = { at: 'SE', from: null, flying: false };
const places = [
  { code: 'NO', state: 'open' },
  { code: 'DK', state: 'open' },
  { code: 'FI', state: 'wrong' },
  { code: 'SE', state: 'found' },
] as const;

it('lights up the countries to press, and shows the flag of the wrong ones beside where the traveler stands', () => {
  expect(travelBoardOf({ places, question, traveler: here, lights: true }, 1000)).toEqual({
    states: { NO: 'open', DK: 'open', FI: 'wrong', SE: 'found' },
    lit: ['NO', 'DK'],
    flagged: ['FI'],
    traveler: { at: 'SE', from: null, flightMs: null },
  });
});

it('points the right one out, lights up none where every country can be pressed, and flies', () => {
  const board = travelBoardOf({ places, question: { ...question, hint: true }, traveler: { at: 'NO', from: 'SE', flying: true }, lights: false }, 1000);
  expect(board).toMatchObject({ states: { NO: 'hint', DK: 'open' }, lit: [], traveler: { at: 'NO', from: 'SE', flightMs: 1000 } });
});

it('shows only the dot where a trip starts: its country looks like those round it, lit up or not', () => {
  const start = [
    { code: 'NO', state: 'open' },
    { code: 'SE', state: 'start' },
  ] as const;
  const at = (lights: boolean) => travelBoardOf({ places: start, question, traveler: here, lights }, 1000);
  expect(at(true)).toMatchObject({ states: { NO: 'open' }, lit: ['NO'], flagged: [], traveler: { at: 'SE' } });
  expect(at(true).states).not.toHaveProperty('SE');
  expect(at(false)).toMatchObject({ states: { NO: 'open', SE: 'open' }, lit: [], flagged: [], traveler: { at: 'SE' } });
});

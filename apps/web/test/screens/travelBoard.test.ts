import { expect, it } from 'vitest';
import { travelBoardOf } from '../../src/presentation/screens/play/travelBoard';

const question = { code: 'NO', recall: false, named: true, hint: false };
const here = { at: 'SE', from: null, flying: false };

it('lights up the countries to press and shows where the trip has been', () => {
  const places = [
    { code: 'NO', isOpen: true, showsFlag: false },
    { code: 'SE', isOpen: false, showsFlag: true },
  ];
  expect(travelBoardOf({ places, question, traveler: here }, 1500)).toEqual({
    states: { NO: 'open', SE: 'found' },
    lit: ['NO'],
    flagged: [],
    traveler: { at: 'SE', from: null, flightMs: null },
  });
});

it('shows the flags of those to choose from when it asks back, and points one out', () => {
  const places = [
    { code: 'NO', isOpen: true, showsFlag: true },
    { code: 'DK', isOpen: true, showsFlag: true },
  ];
  expect(travelBoardOf({ places, question: { ...question, recall: true, hint: true }, traveler: { ...here, from: 'FI', flying: true } }, 1500)).toEqual({
    states: { NO: 'hint', DK: 'open' },
    lit: ['NO', 'DK'],
    flagged: ['NO', 'DK'],
    traveler: { at: 'SE', from: 'FI', flightMs: 1500 },
  });
});

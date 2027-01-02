import { expect, it } from 'vitest';
import { isPointedOut } from '../src/hint';

it('points the right one out after two wrong ones', () => {
  expect([0, 1, 2, 3].map((wrong) => isPointedOut(wrong))).toEqual([false, false, true, true]);
});

it('does so after one, where no more than two are left to press', () => {
  expect([4, 3, 2, 1].map((left) => isPointedOut(1, left))).toEqual([false, false, true, true]);
  expect(isPointedOut(0, 2)).toBe(false);
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserTimer } from '../../src/infrastructure/browserTimer';
import { createRandom } from '../../src/infrastructure/createRandom';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  delete window.flagsSeed;
});

it('the timer runs something once, later, unless it is cancelled', () => {
  vi.useFakeTimers();
  const [kept, cancelled] = [vi.fn(), vi.fn()];
  browserTimer.after(100, kept);
  browserTimer.after(100, cancelled)();
  expect(kept).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000);
  expect(kept).toHaveBeenCalledOnce();
  expect(cancelled).not.toHaveBeenCalled();
});

describe('chance', () => {
  const three = () => Array.from({ length: 3 }, createRandom());

  it('is the same for the same seed in the e2e build', () => {
    vi.stubEnv('VITE_TEST_HOOKS', 'true');
    window.flagsSeed = 7;
    const seven = three();
    expect(three()).toEqual(seven);
    expect(seven.every((number) => number >= 0 && number < 1)).toBe(true);
    window.flagsSeed = 8;
    expect(three()).not.toEqual(seven);
    delete window.flagsSeed;
    expect(createRandom()).toBe(Math.random);
  });

  it('takes no seed in any other', () => {
    vi.stubEnv('VITE_TEST_HOOKS', '');
    window.flagsSeed = 7;
    expect(createRandom()).toBe(Math.random);
  });
});

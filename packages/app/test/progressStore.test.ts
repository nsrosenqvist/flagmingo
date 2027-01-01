import { describe, expect, it } from 'vitest';
import { NO_PROGRESS, type Progress } from '@flags/domain';
import { readProgress, writeProgress } from '../src/index';
import { MemoryStore } from './fixtures';

const KEY = 'progress.v1';

describe('the progress kept', () => {
  it('comes back as it was', () => {
    const store = new MemoryStore();
    const progress: Progress = { rounds: 4, countries: { SE: { found: 3, missed: null }, NO: { found: 0, missed: 4 } }, options: { 'find-flag': 3 }, trips: 2 };
    writeProgress(store, progress);
    expect(readProgress(store)).toEqual(progress);
    expect([...store.values.keys()]).toEqual([KEY]);
  });

  it.each([null, '', '{"rounds":', 'null', '[1]', '"x"', '{"rounds":-1,"countries":7,"options":[]}'])('is none from %s', (kept) => {
    const store = new MemoryStore();
    if (kept !== null) store.write(KEY, kept);
    expect(readProgress(store)).toEqual(NO_PROGRESS);
  });

  it('keeps the good entries next to bad ones', () => {
    const store = new MemoryStore();
    const countries = { SE: { found: 2 }, NO: { found: 'two' }, DK: null, FI: { found: 1, missed: 1.5 }, __x: { found: 1 }, IS: { found: 1, missed: 2 } };
    // `map-pick` was a mode once: what it had come to goes.
    store.write(KEY, JSON.stringify({ rounds: 2, countries, options: { 'find-flag': 3, 'which-flag': 'four', 'map-pick': 3, chess: 2 } }));
    expect(readProgress(store)).toEqual({
      rounds: 2,
      countries: { SE: { found: 2, missed: null }, FI: { found: 1, missed: null }, IS: { found: 1, missed: 2 } },
      options: { 'find-flag': 3 },
      trips: 0,
    });
  });
});

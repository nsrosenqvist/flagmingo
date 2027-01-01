import { describe, expect, it } from 'vitest';
import { earlierGames, NO_PROGRESS, type Progress } from '@flags/domain';
import { readProgress, writeProgress } from '../src/index';
import { MemoryStore } from './fixtures';

const KEY = 'progress.v1';

describe('the progress kept', () => {
  it('comes back as it was', () => {
    const store = new MemoryStore();
    const progress: Progress = {
      rounds: 4,
      countries: { SE: { found: 3, missed: null, met: 2, foundOnEasy: true }, NO: { found: 0, missed: 4, met: null, foundOnEasy: false } },
      options: { 'find-flag': 3 },
      trips: 2,
    };
    writeProgress(store, progress);
    expect(readProgress(store)).toEqual(progress);
    expect([...store.values.keys()]).toEqual([KEY]);
  });

  it.each([null, '', '{"rounds":', 'null', '[1]', '"x"', '{"rounds":-1,"countries":7,"options":[]}'])('is none from %s', (kept) => {
    const store = new MemoryStore();
    if (kept !== null) store.write(KEY, kept);
    expect(readProgress(store)).toEqual(NO_PROGRESS);
  });

  it('from before it was kept when a country was met, loses nothing, and has those found go after the ones never met', () => {
    const store = new MemoryStore();
    store.write(KEY, '{"rounds":7,"countries":{"SE":{"found":3,"missed":null},"NO":{"found":1,"missed":5}},"options":{"find-flag":4}}');
    const progress = readProgress(store);
    expect(progress).toEqual({
      rounds: 7,
      countries: { SE: { found: 3, missed: null, met: 0, foundOnEasy: false }, NO: { found: 1, missed: 5, met: 5, foundOnEasy: false } },
      options: { 'find-flag': 4 },
      trips: 0,
    });
    expect(earlierGames(progress)).toEqual({ missed: ['NO'], met: { SE: 0, NO: 5 }, found: ['SE', 'NO'], foundOnEasy: [] });
  });

  it('keeps the good entries next to bad ones', () => {
    const store = new MemoryStore();
    const countries = { SE: { found: 2 }, NO: { found: 'two' }, DK: null, FI: { found: 1, missed: 1.5 }, __x: { found: 1 }, IS: { found: 1, missed: 2 } };
    // `map-pick` was a mode once: what it had come to goes.
    store.write(KEY, JSON.stringify({ rounds: 2, countries, options: { 'find-flag': 3, 'which-flag': 'four', 'map-pick': 3, chess: 2 } }));
    expect(readProgress(store)).toEqual({
      rounds: 2,
      countries: {
        SE: { found: 2, missed: null, met: 0, foundOnEasy: false },
        FI: { found: 1, missed: null, met: 0, foundOnEasy: false },
        IS: { found: 1, missed: 2, met: 2, foundOnEasy: false },
      },
      options: { 'find-flag': 3 },
      trips: 0,
    });
  });
});

import { MODES, type CountryProgress, type ModeId, type Progress } from '@flags/domain';
import { readJson, recordOf } from './json';
import type { KeyValueStore } from './ports';

const KEY = 'progress.v1';

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** What the player has found. What isn't understood is left out, and the rest kept: a child's flags are never lost to one bad entry. */
export function readProgress(store: KeyValueStore): Progress {
  const kept = recordOf(readJson(store, KEY));
  const countries: Record<string, CountryProgress> = {};
  for (const [code, value] of Object.entries(recordOf(kept.countries))) {
    const { found, missed, met, foundOnEasy } = recordOf(value);
    if (!/^[A-Z]{2}$/.test(code) || !isCount(found)) continue;
    const lastMissed = isCount(missed) ? missed : null;
    // From before `met` was kept, when it was met isn't known: no later than any that is, so it comes after the countries never met and before the rest.
    const lastMet = met === null || isCount(met) ? met : (lastMissed ?? 0);
    countries[code] = { found, missed: lastMissed, met: lastMet, foundOnEasy: foundOnEasy === true };
  }
  const options: Partial<Record<ModeId, number>> = {};
  const keptOptions = recordOf(kept.options);
  for (const mode of MODES) {
    const count = keptOptions[mode];
    if (isCount(count)) options[mode] = count;
  }
  return { rounds: isCount(kept.rounds) ? kept.rounds : 0, countries, options, trips: isCount(kept.trips) ? kept.trips : 0 };
}

export function writeProgress(store: KeyValueStore, progress: Progress): void {
  store.write(KEY, JSON.stringify(progress));
}

import { afterEach, expect, it } from 'vitest';
import { LocalStore } from '../../src/infrastructure/storage/LocalStore';

afterEach(() => window.localStorage.clear());

it('keeps values under the game’s own prefix', () => {
  const store = new LocalStore();
  expect(store.read('settings')).toBeNull();
  store.write('settings', 'kept');
  expect(store.read('settings')).toBe('kept');
  expect(window.localStorage.getItem('flags.settings')).toBe('kept');
});

it('keeps nothing, and breaks nothing, where storage is blocked', () => {
  const store = new LocalStore(() => {
    throw new Error('blocked');
  });
  expect(() => store.write('settings', 'x')).not.toThrow();
  expect(store.read('settings')).toBeNull();
});

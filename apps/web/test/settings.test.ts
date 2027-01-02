import { nextTick } from 'vue';
import { expect, it } from 'vitest';
import { useSettingsStore } from '../src/presentation/stores/settings';
import { device, mountInApp } from './support/app';
import './support/everyLanguage';

const storeOn = (on: ReturnType<typeof device>) => {
  let store!: ReturnType<typeof useSettingsStore>;
  mountInApp({ setup: () => ((store = useSettingsStore()), () => null) }, { on });
  return store;
};

it('has every game at its easiest until it is played, and doesn’t write that down as a choice', async () => {
  const on = device();
  const store = storeOn(on);
  expect([store.levelOf('pairs'), store.levelOf('name-flag'), store.language, store.voiceOn, store.soundsOn]).toEqual(['easy', 'medium', 'device', true, true]);
  store.voiceOn = false;
  await nextTick();
  expect(JSON.parse(on.kept.get('settings.v1')!)).toEqual({ levels: {}, language: 'device', voice: false, sounds: true, silenced: null, home: null });
});

it('keeps a choice for the next visit, and changes the language at once', async () => {
  const on = device();
  const store = storeOn(on);
  store.language = 'sv';
  store.startedAt('pairs', 'medium');
  expect([store.levelOf('pairs'), store.levelOf('paint')]).toEqual(['medium', 'easy']);
  expect(document.documentElement.lang).toBe('sv');
  await nextTick();
  expect(JSON.parse(on.kept.get('settings.v1')!)).toEqual({
    levels: { pairs: 'medium' },
    language: 'sv',
    voice: true,
    sounds: true,
    silenced: null,
    home: null,
  });
});

it('plays in the device’s first language the game is in, until the player chooses one', () => {
  expect(storeOn(device({ languages: ['nb-NO', 'de-AT', 'sv-SE'] })).locale).toBe('de');
  expect(document.documentElement.lang).toBe('de');
  expect(storeOn(device({ languages: ['nb-NO'] })).locale).toBe('en-US');
});

it('follows the device’s language from one start to the next until the player picks one, writing none down', async () => {
  const first = device({ languages: ['de-DE'] });
  const store = storeOn(first);
  store.voiceOn = false;
  await nextTick();
  const kept = JSON.parse(first.kept.get('settings.v1')!);
  expect(kept.language).toBe('device');
  expect(storeOn(device({ languages: ['fr-FR'], kept: { 'settings.v1': kept } })).locale).toBe('fr');
});

it('keeps a picked language when the device’s changes', async () => {
  const first = device({ languages: ['de-DE'] });
  storeOn(first).language = 'sv';
  await nextTick();
  const kept = JSON.parse(first.kept.get('settings.v1')!);
  expect(storeOn(device({ languages: ['fr-FR'], kept: { 'settings.v1': kept } })).locale).toBe('sv');
});

it('opens as the last visit left it', () => {
  const store = storeOn(device({ kept: { 'settings.v1': { levels: { pairs: 'hard' }, language: 'sv', voice: false } } }));
  // Kept before the sounds had a switch of their own: they were off with the voice.
  expect([store.levelOf('pairs'), store.locale, store.voiceOn, store.soundsOn]).toEqual(['hard', 'sv', false, false]);
  expect(document.documentElement.lang).toBe('sv');
});

it('is at home where the device is set to, until the player chooses, and doesn’t write that down as a choice', async () => {
  expect(storeOn(device()).home.id).toBe('nordics');
  expect(storeOn(device({ region: 'US' })).home.id).toBe('north-america-big');
  expect(storeOn(device({ region: null })).home.id).toBe('north-america-big');
  const on = device({ region: 'US' });
  const store = storeOn(on);
  store.homeId = 'europe';
  await nextTick();
  expect(on.kept.has('settings.v1')).toBe(false);
  expect(store.home.id).toBe('north-america-big');
  store.homeId = 'central-america';
  await nextTick();
  expect(JSON.parse(on.kept.get('settings.v1')!)).toMatchObject({ home: 'central-america' });
  expect(storeOn(device({ region: 'US', kept: { 'settings.v1': { home: 'central-america' } } })).home.id).toBe('central-america');
});

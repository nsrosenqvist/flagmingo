import type { Locale } from '@flags/countries';
import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import App from '../src/App.vue';
import type { CountryNames } from '../src/presentation/gameData';
import { currentLocale, type Switched } from '../src/presentation/i18n';
import { useSettingsStore } from '../src/presentation/stores/settings';
import { device, mountInApp } from './support/app';
import './support/everyLanguage';

/** Languages whose words are on their way, each fetch in turn until the test says whether it came. */
const coming = vi.hoisted(() => new Map<string, ((came: boolean) => void)[]>());
// Every language is fetched before the tests (`everyLanguage.ts`); this holds one back, as a slow or failed fetch would, and answers as
// `setLocale` does: the last ask has the say.
vi.mock('../src/presentation/i18n', async (actual) => {
  const real = await actual<typeof import('../src/presentation/i18n')>();
  let asks = 0;
  const setLocale = async (locale: Locale, names: CountryNames): Promise<Switched> => {
    const ask = ++asks;
    const fetches = coming.get(locale);
    if (fetches !== undefined) {
      const came = await new Promise<boolean>((resolve) => fetches.push(resolve));
      if (ask !== asks) return 'overtaken';
      if (!came) return 'failed';
    }
    return ask === asks ? real.setLocale(locale, names) : 'overtaken';
  };
  return { ...real, setLocale };
});
vi.mock('../src/presentation/map/maplibre/MapLibreBoard', async () => ({ MapLibreBoard: (await import('./support/fakeBoard')).FakeBoard }));

enableAutoUnmount(afterEach);
afterEach(() => coming.clear());

/** Holds `locale`'s words back: each `arrive` ends its oldest fetch, and the last one lets it come at once again. */
function holdBack(locale: Locale): (came: boolean, more?: 'more to come') => Promise<void> {
  coming.set(locale, []);
  return async (came, more) => {
    const fetches = coming.get(locale)!;
    if (more === undefined) coming.delete(locale);
    fetches.shift()!(came);
    await flushPromises();
  };
}

const storeOn = (on: ReturnType<typeof device>) => {
  let store!: ReturnType<typeof useSettingsStore>;
  mountInApp({ setup: () => ((store = useSettingsStore()), () => null) }, { on });
  return store;
};

it('shows a language on its way in the picker, and the one before it until it comes', async () => {
  const store = storeOn(device());
  const arrive = holdBack('de');
  store.picked = 'de';
  await nextTick();
  expect([store.picked, store.shown, store.failed]).toEqual(['de', 'en-US', null]);
  await arrive(true);
  expect([store.picked, store.shown, store.failed]).toEqual(['de', 'de', null]);
});

it('goes back to the language shown when one can’t be fetched, says so until another is asked, and asks again when it is picked again', async () => {
  const on = device();
  const store = storeOn(on);
  const fail = holdBack('de');
  store.picked = 'de';
  await fail(false);
  expect([store.picked, store.shown, store.failed, currentLocale()]).toEqual(['en-US', 'en-US', 'de', 'en-US']);
  // The choice is kept: the next start tries it again.
  expect(JSON.parse(on.kept.get('settings.v1')!)).toMatchObject({ language: 'de' });
  const arrive = holdBack('de');
  store.picked = 'de';
  await nextTick();
  expect([store.picked, store.failed]).toEqual(['de', null]);
  await arrive(true);
  expect([store.picked, store.shown, store.failed]).toEqual(['de', 'de', null]);
});

it('lets a language asked for meanwhile win over one still on its way, whether that one comes or not', async () => {
  const store = storeOn(device());
  const late = holdBack('de');
  store.picked = 'de';
  store.picked = 'sv';
  await late(false);
  expect([store.picked, store.shown, store.failed]).toEqual(['sv', 'sv', null]);
});

it('says nothing failed when a fetch fails after the same language was asked for again', async () => {
  const store = storeOn(device());
  const arrive = holdBack('de');
  store.picked = 'de';
  store.picked = 'sv';
  store.picked = 'de';
  await arrive(false, 'more to come');
  expect([store.picked, store.shown, store.failed]).toEqual(['de', 'sv', null]);
  await arrive(true);
  expect([store.picked, store.shown, store.failed]).toEqual(['de', 'de', null]);
});

it('says on the settings screen that a language couldn’t be fetched, and speaks of the voice of the one shown', async () => {
  const app = mountInApp(App, { on: device({ hash: '#/settings', kept: { 'settings.v1': { language: 'en-US' } } }) });
  app.device.speaker.voicesArrive({ 'en-US': true, de: false });
  await flushPromises();
  const select = app.get('select');
  // The live region is there before it has anything to say, so a screen reader hears what comes into it.
  const live = app.get('[aria-live="polite"]');
  expect(live.text()).toBe('');
  const fail = holdBack('de');
  await select.setValue('de');
  // German has no voice here, but the words are still English, which has one.
  expect(app.text()).not.toContain('no English voice');
  expect(app.text()).toContain('Try it');
  await fail(false);
  expect((select.element as HTMLSelectElement).value).toBe('en-US');
  expect(live.text()).toBe('Couldn’t switch the language. Check the internet and try again.');
  expect(app.get(`#${select.attributes('aria-describedby')}`).text()).toBe('Couldn’t switch the language. Check the internet and try again.');
  await select.setValue('sv');
  await flushPromises();
  expect(app.get('[aria-live="polite"]').text()).toBe('');
  expect(select.attributes('aria-describedby')).toBeUndefined();
});

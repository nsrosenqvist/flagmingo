import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.vue';
import { packagedCatalog as catalog } from '../src/infrastructure/countries/packagedCatalog';
import { chooseRadio, device, mountInApp } from './support/app';
import './support/everyLanguage';

vi.mock('../src/presentation/map/maplibre/MapLibreBoard', async () => ({ MapLibreBoard: (await import('./support/fakeBoard')).FakeBoard }));

// Each app leaves the page as it found it: its listeners on `document` go with it.
enableAutoUnmount(afterEach);

const open = (hash = '', settings: object = {}) => mountInApp(App, { on: device({ hash, kept: { 'settings.v1': { language: 'en-US', ...settings } } }) });
const press = async (app: ReturnType<typeof open>, name: string) => {
  const control = app.findAll('button, label').find((element) => element.text() === name || element.attributes('aria-label') === name);
  if (control === undefined) throw new Error(`No control “${name}” in: ${app.text()}`);
  await (control.element.tagName === 'LABEL' ? chooseRadio(control.get('input')) : control.trigger('click'));
  await flushPromises();
};
/** Chooses a language in the settings' picker, by its tag. */
const speak = async (app: ReturnType<typeof open>, locale: string) => {
  await app.get('select').setValue(locale);
  await flushPromises();
};

describe('home', () => {
  it('is named Flagmingo in every language, the mascot standing beside the name', async () => {
    const app = open();
    // Breakable between its two parts where the bar is cramped, and said whole.
    expect(app.get('h1').text()).toBe('Flag\u00ADmingo');
    expect(app.get('h1').attributes('aria-label')).toBe('Flagmingo');
    expect(app.get('header [data-mascot]').attributes('data-mascot')).toBe('standing');
    await press(app, 'Settings');
    await speak(app, 'sv');
    await press(app, 'Tillbaka');
    expect(app.get('h1').attributes('aria-label')).toBe('Flagmingo');
  });

  it('offers the level’s games, and says the level’s name at a press', async () => {
    const app = open();
    expect(app.text()).toContain('Find the flag');
    expect(app.text()).not.toContain('Whose flag?');
    await press(app, 'Hard');
    expect(app.text()).toContain('Whose flag?');
    expect(app.device.speaker.said).toEqual(['Hard']);
  });

  it('says a game’s name on easy where it opens the choice of where, and the place with the first question', async () => {
    const app = open();
    await press(app, 'Find on the map');
    await press(app, 'The Nordics');
    expect(app.device.speaker.said).toEqual(['Find the country on the map.', expect.stringMatching(/^The Nordics\. Can you find .+\?$/)]);
    expect(app.device.navigation.route.value).toEqual({ name: 'play', mode: 'map-find', region: 'nordics' });
  });

  it('asks a child on easy for no place where the whole world will do', async () => {
    const app = open();
    await press(app, 'Find the flag');
    expect(app.device.navigation.route.value).toEqual({ name: 'play', mode: 'find-flag', region: 'world' });
    expect(app.device.speaker.said).toEqual([expect.stringMatching(/^Find the flag\. Can you find .+\?$/)]);
  });

  it('lets the older ones choose where, the suggested first, in silence', async () => {
    const app = open('', { level: 'medium' });
    await press(app, 'Find the flag');
    const places = app.findAll('main button').map((button) => button.text());
    expect([places[0], places.at(-1)]).toEqual(['Europe', 'The whole world']);
    expect(places).not.toContain('The Nordics');
    expect(app.device.speaker.said).toEqual([]);
  });
});

describe('settings', () => {
  it('switch the language at once', async () => {
    const app = open('#/settings');
    await speak(app, 'sv');
    expect(app.get('h1').text()).toBe('Inställningar');
    expect(document.documentElement.lang).toBe('sv');
    expect(JSON.parse(app.device.kept.get('settings.v1')!)).toMatchObject({ language: 'sv' });
  });

  it('offer the 24 languages in a picker, each by its own name, the one in use chosen', async () => {
    const app = open('#/settings', { language: 'el' });
    const select = app.get('select');
    expect(app.get(`label[for="${select.attributes('id')}"]`).text()).toBe('Γλώσσα');
    const options = select.findAll('option');
    expect(options).toHaveLength(24);
    expect(options.slice(0, 7).map((option) => option.text())).toEqual(['Български', 'Español', 'Čeština', 'Dansk', 'Deutsch', 'Eesti', 'Ελληνικά']);
    expect(options[6]!.attributes('lang')).toBe('el');
    expect((select.element as HTMLSelectElement).value).toBe('el');
  });

  it('show the device’s language chosen in the picker until the player picks one', async () => {
    const app = mountInApp(App, { on: device({ hash: '#/settings', languages: ['pt-BR'] }) });
    await flushPromises();
    expect((app.get('select').element as HTMLSelectElement).value).toBe('pt-PT');
    expect(app.device.kept.get('settings.v1')).toBeUndefined();
  });

  it('try the voice, and cut it when it is turned off', async () => {
    const app = open('#/settings');
    await press(app, 'Try it');
    expect(app.device.speaker.said).toEqual(['Can you find Sweden?']);
    await press(app, 'Off');
    expect(app.device.speaker.stops).toBeGreaterThan(0);
    await press(app, 'Try it');
    expect(app.device.speaker.said).toHaveLength(1);
    await press(app, 'On');
    await press(app, 'Try it');
    expect(app.device.speaker.said).toHaveLength(2);
  });

  it('turn the voice and the sound effects on and off, each by itself', async () => {
    const app = open('#/settings');
    const choice = (title: string) => app.findAll('fieldset').find((fieldset) => fieldset.find('legend').text() === title)!;
    const picked = (title: string) => choice(title).get('label:has(:checked)').text();
    const kept = () => JSON.parse(app.device.kept.get('settings.v1')!);
    expect([picked('Voice'), picked('Sound effects')]).toEqual(['On', 'On']);
    await choice('Sound effects').findAll('input')[1]!.setValue();
    expect([picked('Voice'), picked('Sound effects')]).toEqual(['On', 'Off']);
    expect(kept()).toMatchObject({ voice: true, sounds: false });
    await press(app, 'Try it');
    expect(app.device.speaker.said).toHaveLength(1);
    expect(app.device.sounds.played).toEqual([]);
    // Turned on, they are heard at once.
    await choice('Sound effects').findAll('input')[0]!.setValue();
    expect(app.device.sounds.played).toEqual(['right']);
    await choice('Voice').findAll('input')[1]!.setValue();
    expect(kept()).toMatchObject({ voice: false, sounds: true });
  });

  it('say so when the device has no voice for the language, also when it lists them late', async () => {
    const app = open('#/settings');
    expect(app.text()).not.toContain('no English voice');
    app.device.speaker.voicesArrive({ 'en-US': false });
    await flushPromises();
    expect(app.text()).toContain('no English voice');
    expect(app.text()).not.toContain('Try it');
    // A screen reader hears it as it appears, and with the picker when it comes back to it.
    const note = app.get(`#${app.get('select').attributes('aria-describedby')}`);
    expect(note.text()).toContain('no English voice');
    expect(note.element.parentElement!.getAttribute('aria-live')).toBe('polite');
  });

  it('choose the player’s part of the world behind a press, the device’s until then, and list it first', async () => {
    const app = open('#/settings');
    expect(app.find('dialog').exists()).toBe(false);
    await press(app, 'The Nordics');
    const choices = app.findAll('dialog label');
    expect(choices).toHaveLength(23);
    expect(choices[0]!.find('input').element.checked).toBe(true);
    // Named by what it does, not again by the sheet's title.
    const about = app.get(`dialog #${app.get('dialog fieldset').attributes('aria-labelledby')}`);
    expect(about.text()).toBe('Countries from here are among the easy ones, and come first in lists.');
    // The arrow keys move along the list, and the sheet stays open until a press or Enter picks.
    await chooseRadio(choices[1]!.get('input'), 0);
    await flushPromises();
    expect(app.find('dialog').exists()).toBe(true);
    expect(choices[1]!.get('input').element.checked).toBe(true);
    await choices[1]!.get('input').trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(app.find('dialog').exists()).toBe(false);
    expect(JSON.parse(app.device.kept.get('settings.v1')!)).toMatchObject({ home: 'baltic-sea' });
    await press(app, 'Around the Baltic Sea');
    await press(app, 'Big countries of North America');
    expect(app.find('dialog').exists()).toBe(false);
    expect(app.get('h1').text()).toBe('Settings');
    expect(JSON.parse(app.device.kept.get('settings.v1')!)).toMatchObject({ home: 'north-america-big' });
    await press(app, 'Back');
    await press(app, 'Find on the map');
    const places = app.findAll('main button').map((button) => button.text());
    expect(places.slice(0, 2)).toEqual(['Big countries of North America', 'The Nordics']);
  });

  it('lead to the sources, and Back returns', async () => {
    const app = open('#/settings');
    await press(app, 'Show sources');
    expect(app.text()).toContain('Natural Earth');
    expect(app.text()).toContain('TeX hyph-utf8, hyphen · MIT, BSD 3-Clause, MPL 1.1, LGPL 2.1, ISC, and their authors’ own terms');
    expect(app.find('a').exists()).toBe(false);
    await press(app, 'Back');
    expect(app.get('h1').text()).toBe('Settings');
  });
});

describe('a game', () => {
  it('names the country only where its name is the question', () => {
    expect(open('#/play/find-flag/world').text()).toMatch(/Can you find .+\?/);
    const whose = open('#/play/name-flag/europe', { level: 'hard' });
    expect(whose.text()).toContain('Which country is this?');
    for (const code of catalog.regionOf('europe').countries) expect(whose.html()).not.toContain(catalog.nameOf(code, 'en-US').label);
  });

  it('asks at once, again at a press, and stops when it is left', async () => {
    const app = open('#/play/find-flag/world');
    const question = app.findAll('button').find((button) => button.attributes('aria-label')?.endsWith('Say it again'))!;
    await question.trigger('click');
    // What is shown may break a long name at a soft hyphen; what is said is the name whole.
    const shown = question.text().replaceAll('\u00AD', '');
    expect(app.device.speaker.said).toEqual([`Find the flag. ${shown}`, shown]);
    const { stops } = app.device.speaker;
    await press(app, 'Back');
    expect(app.device.speaker.stops).toBe(stops + 1);
  });

  it('has a sound button, which silences all', async () => {
    const app = open('#/play/explore/nordics');
    await press(app, 'Sound');
    expect(app.get('button[aria-label="Sound"]').attributes('aria-pressed')).toBe('false');
    await press(app, 'Norway');
    expect(app.device.speaker.said).toEqual(['Learn the flags.']);
  });

  it.each([
    ['#/play/which-flag/nordics', 'easy', '[data-state]', 2],
    ['#/play/map-find/europe', 'hard', '[data-state]', 0],
    ['#/play/name-country/europe', 'medium', '[data-state]', 4],
    ['#/play/name-flag/europe', 'medium', '[data-state]', 4],
    ['#/play/name-country/europe', 'hard', 'input', 1],
    ['#/play/pairs/world', 'easy', '[data-state="down"]', 6],
  ])('%s on %s has its board', async (hash, level, selector, count) => {
    const app = open(hash, { level });
    await flushPromises();
    expect(app.findAll(selector)).toHaveLength(count);
  });

  it('that the level doesn’t have, or whose place there isn’t, opens home', () => {
    expect(open('#/play/name-flag/europe').get('h1').attributes('aria-label')).toBe('Flagmingo');
    expect(open('#/play/find-flag/atlantis').get('h1').attributes('aria-label')).toBe('Flagmingo');
  });

  it('that asks nothing says a flag’s name at a press', async () => {
    const app = open('#/play/explore/nordics');
    await press(app, 'Norway');
    expect(app.device.speaker.said).toEqual(['Learn the flags.', 'Norway']);
  });
});

describe('a newer version of the app', () => {
  it('takes over as the app starts out of a game', () => {
    const app = open();
    app.device.updates.arrives(true);
    expect(app.device.updates.apply).toHaveBeenCalledOnce();
  });

  it('waits while a game is shown, also at an address of the places that starts one', () => {
    const app = open('#/regions/find-flag');
    expect(app.device.navigation.route.value.name).toBe('regions');
    app.device.updates.arrives(true);
    expect(app.device.updates.apply).not.toHaveBeenCalled();
  });

  it('is asked for as the app comes back in sight, until the app is gone', () => {
    const app = open();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(app.device.updates.check).toHaveBeenCalledOnce();
    app.unmount();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(app.device.updates.check).toHaveBeenCalledOnce();
  });
});

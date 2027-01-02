import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.vue';
import { packagedCatalog as catalog } from '../src/infrastructure/countries/packagedCatalog';
import { chooseRadio, device, everyGameAt, mountInApp } from './support/app';
import './support/everyLanguage';

vi.mock('../src/presentation/map/maplibre/MapLibreBoard', async () => ({ MapLibreBoard: (await import('./support/fakeBoard')).FakeBoard }));

// Each app leaves the page as it found it: its listeners on `document` go with it.
enableAutoUnmount(afterEach);

const open = (hash = '', settings: object = {}) => mountInApp(App, { on: device({ hash, kept: { 'settings.v1': { language: 'en-US', ...settings } } }) });
/** The words on a control, without a question mark drawn in its picture. */
const wordsOn = (control: { text(): string }) => control.text().replace(/^\?/, '');
const press = async (app: ReturnType<typeof open>, name: string) => {
  const control = app.findAll('button, label').find((element) => wordsOn(element) === name || element.attributes('aria-label') === name);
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

  const cards = (app: ReturnType<typeof open>) => app.findAll('main button').map(wordsOn);
  const marked = (app: ReturnType<typeof open>) => app.get('main label:has(:checked)').text();

  it('offers every game, those that need reading last, and no level', () => {
    const app = open();
    expect(cards(app)).toEqual([
      'Find the flag',
      'Which flag?',
      'Find on the map',
      'Find pairs',
      'Color the flag',
      'Around the world',
      'Learn the flags',
      'Whose flag?',
      'Which country?',
    ]);
    expect(app.findAll('fieldset')).toHaveLength(0);
  });

  it('opens a game’s page and says its name, a level says its name at every press, and nothing starts before a card is pressed', async () => {
    const app = open();
    await press(app, 'Find pairs');
    expect([app.get('h1').text(), marked(app), cards(app)]).toEqual(['Find pairs', 'Easy', ['Play']]);
    await press(app, 'Medium');
    await press(app, 'Medium');
    expect([marked(app), cards(app)[0], cards(app).length]).toEqual(['Medium', 'The whole world', 7]);
    await press(app, 'Easy');
    expect(cards(app)).toEqual(['Play']);
    expect(app.device.speaker.said).toEqual(['Find the pairs.', 'Medium', 'Medium', 'Easy']);
    expect(app.device.navigation.route.value).toEqual({ name: 'regions', mode: 'pairs' });
  });

  it('says the game’s name once: on easy the first question follows, after the place where one was chosen', async () => {
    const app = open();
    await press(app, 'Find the flag');
    await press(app, 'Play');
    expect(app.device.navigation.route.value).toEqual({ name: 'play', mode: 'find-flag', region: 'world' });
    expect(app.device.speaker.said).toEqual(['Find the flag.', expect.stringMatching(/^Can you find .+\?$/)]);

    const map = open();
    await press(map, 'Find on the map');
    await press(map, 'The Nordics');
    expect(map.device.speaker.said).toEqual(['Find the country on the map.', expect.stringMatching(/^The Nordics\. Can you find .+\?$/)]);
  });

  it('opens a game that is the same on every level at once, its name said and not cut, and Back is home', async () => {
    const app = open();
    await press(app, 'Learn the flags');
    expect(app.device.navigation.route.value).toEqual({ name: 'play', mode: 'explore', region: 'world' });
    expect([app.device.speaker.said, app.device.speaker.stops]).toEqual([['Learn the flags.'], 1]);
    await press(app, 'Back');
    expect(app.device.navigation.route.value).toEqual({ name: 'home' });
  });

  it('has no level to choose where the game has one alone, and those it has elsewhere', async () => {
    const app = open();
    await press(app, 'Which flag?');
    expect([app.find('fieldset').exists(), cards(app)[0]]).toEqual([false, 'The Nordics']);
    await press(app, 'Back');
    await press(app, 'Whose flag?');
    expect([app.findAll('main label').map((level) => level.text()), marked(app)]).toEqual([['Medium', 'Hard'], 'Medium']);
  });

  it('marks the level each game was last played at, once it has started, and Back from a game is its page', async () => {
    const app = open();
    await press(app, 'Find pairs');
    await press(app, 'Hard');
    // Only looked at.
    await press(app, 'Back');
    await press(app, 'Find pairs');
    expect(marked(app)).toBe('Easy');
    await press(app, 'Medium');
    await press(app, 'Europe');
    expect(app.findAll('[data-state="down"]')).toHaveLength(12);
    await press(app, 'Back');
    expect([app.device.navigation.route.value, marked(app)]).toEqual([{ name: 'regions', mode: 'pairs' }, 'Medium']);
    await press(app, 'Back');
    await press(app, 'Find the flag');
    expect(marked(app)).toBe('Easy');
    expect(JSON.parse(app.device.kept.get('settings.v1')!)).toMatchObject({ levels: { pairs: 'medium' } });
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
    const whose = open('#/play/name-flag/europe', everyGameAt('hard'));
    expect(whose.text()).toContain('Which country is this?');
    for (const code of catalog.regionOf('europe').countries) expect(whose.html()).not.toContain(catalog.nameOf(code, 'en-US').label);
  });

  it('asks at once, again at a press, and stops when it is left', async () => {
    const app = open('#/play/find-flag/world');
    const question = app.findAll('button').find((button) => button.attributes('aria-label')?.endsWith('Say it again'))!;
    await question.trigger('click');
    // What is shown may break a long name at a soft hyphen; what is said is the name whole.
    const shown = question.text().replaceAll('\u00AD', '');
    expect(app.device.speaker.said).toEqual([shown, shown]);
    const { stops } = app.device.speaker;
    await press(app, 'Back');
    expect(app.device.speaker.stops).toBe(stops + 1);
  });

  it('has a sound button, which silences all', async () => {
    const app = open('#/play/explore/nordics');
    await press(app, 'Sound');
    expect(app.get('button[aria-label="Sound"]').attributes('aria-pressed')).toBe('false');
    await press(app, 'Norway');
    expect(app.device.speaker.said).toEqual([]);
  });

  it.each([
    ['#/play/which-flag/nordics', 'easy', '[data-state]', 2],
    ['#/play/map-find/europe', 'hard', '[data-state]', 0],
    ['#/play/name-country/europe', 'medium', '[data-state]', 4],
    ['#/play/name-flag/europe', 'medium', '[data-state]', 4],
    ['#/play/name-country/europe', 'hard', 'input', 1],
    ['#/play/pairs/world', 'easy', '[data-state="down"]', 6],
  ] as const)('%s on %s has its board', async (hash, level, selector, count) => {
    const app = open(hash, everyGameAt(level));
    await flushPromises();
    expect(app.findAll(selector)).toHaveLength(count);
  });

  it('whose place its level doesn’t have, or there isn’t, opens its page, which the address then has', async () => {
    for (const [hash, settings] of [
      ['#/play/map-find/nordics', everyGameAt('medium')],
      ['#/play/map-find/atlantis', {}],
    ] as const) {
      const app = open(hash, settings);
      await flushPromises();
      expect([app.get('h1').text(), app.device.window.location.hash]).toEqual(['Find on the map', '#/regions/map-find']);
      await press(app, 'Back');
      expect(app.get('h1').attributes('aria-label')).toBe('Flagmingo');
    }
  });

  it('opened by its address is at the level it was last played at, and Back is its page', async () => {
    const app = open('#/play/pairs/europe', everyGameAt('hard'));
    await flushPromises();
    expect(app.findAll('[data-state="down"]')).toHaveLength(18);
    await press(app, 'Back');
    expect([app.get('h1').text(), app.get('main label:has(:checked)').text()]).toEqual(['Find pairs', 'Hard']);
  });

  it('that asks nothing says a flag’s name at a press', async () => {
    const app = open('#/play/explore/nordics');
    await press(app, 'Norway');
    expect(app.device.speaker.said).toEqual(['Norway']);
  });
});

describe('a newer version of the app', () => {
  it('takes over as the app starts out of a game', () => {
    const app = open();
    app.device.updates.arrives(true);
    expect(app.device.updates.apply).toHaveBeenCalledOnce();
  });

  it('waits while a game is shown, also at an address of a page that starts one', () => {
    const app = open('#/regions/explore');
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

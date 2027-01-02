import { TRIP_TIMES } from '@flags/app';
import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App.vue';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { CLICK_MS } from '../../src/presentation/readAloud/useReadAloud';
import { HOLD_MS } from '../../src/presentation/readAloud/Holds';
import { device, everyGameAt, mountInApp } from '../support/app';
import '../support/everyLanguage';
import { FakeBoard } from '../support/fakeBoard';

vi.mock('../../src/presentation/map/maplibre/MapLibreBoard', async () => ({ MapLibreBoard: (await import('../support/fakeBoard')).FakeBoard }));
enableAutoUnmount(afterEach);

/** The app on a page of its own, as listeners on `document` hear it. */
const open = (hash = '', settings: object = {}) =>
  mountInApp(App, { on: device({ hash, kept: { 'settings.v1': { language: 'en-US', ...settings } } }), attach: true });
type Opened = ReturnType<typeof open>;

const control = (app: Opened, name: string): HTMLElement => {
  const found = [...document.querySelectorAll<HTMLElement>('button, label')].find((element) => element.textContent.trim() === name);
  if (found === undefined) throw new Error(`No control “${name}” in: ${app.text()}`);
  return found;
};
/** Tells the control of an event, and answers whether its own behavior (a menu, a click's) is left to it. */
const tell = (on: Element, type: string, init: PointerEventInit = {}): boolean =>
  on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'touch', ...init }));

async function hold(app: Opened, on: Element, milliseconds = HOLD_MS): Promise<void> {
  tell(on, 'pointerdown');
  await app.device.timer.pass(milliseconds);
}
/** The finger comes up, and the browser makes a click of it. */
async function lift(on: Element): Promise<void> {
  tell(on, 'pointerup');
  (on as HTMLElement).click();
  await flushPromises();
}
const reading = (): string[] => [...document.querySelectorAll('[data-reading]')].map((element) => element.textContent.trim());

describe('a finger held on a game', () => {
  it('reads its name and how it is played, and opens nothing as it comes up', async () => {
    const app = open();
    const tile = control(app, 'Find the flag');
    await hold(app, tile);
    expect(app.device.speaker.said).toEqual(['Find the flag. Listen for the country, and tap its flag.']);
    expect(reading()).toEqual(['Find the flag']);
    await lift(tile);
    expect(app.device.navigation.route.value).toEqual({ name: 'home' });
    expect(reading()).toEqual(['Find the flag']);
    app.device.speaker.ends();
    expect(reading()).toEqual([]);
  });

  it('tells on its page how it is played on the level marked, after the word on the card that starts it', async () => {
    const app = open('#/regions/paint');
    await hold(app, control(app, 'Play'));
    await lift(control(app, 'Play'));
    control(app, 'Hard').click();
    await flushPromises();
    await hold(app, control(app, 'Play'));
    expect(app.device.speaker.said).toEqual([
      'Play. Pick a color, and make the flag look just like the other one.',
      'Hard',
      'Play. First pick what the flag looks like, and then color it.',
    ]);
  });

  it('tells how it is played on the level it was last played at', async () => {
    const app = open('', everyGameAt('hard'));
    await hold(app, control(app, 'Find the flag'));
    expect(app.device.speaker.said).toEqual(['Find the flag. Listen for the country, and find its flag. Some look alike!']);
  });

  it('opens it at a tap, as ever, and at the next tap after a hold', async () => {
    const app = open();
    const tile = control(app, 'Find the flag');
    await hold(app, tile);
    await lift(tile);
    await hold(app, tile, HOLD_MS - 1);
    await lift(tile);
    expect(app.device.navigation.route.value).toEqual({ name: 'regions', mode: 'find-flag' });
  });

  it('takes only the hold’s own click: one that comes later, as from a screen reader, or after a key, is a press', async () => {
    const app = open();
    await hold(app, control(app, 'Find on the map'));
    tell(control(app, 'Find on the map'), 'pointerup');
    await app.device.timer.pass(CLICK_MS);
    control(app, 'Find on the map').click();
    await flushPromises();
    expect(app.device.navigation.route.value).toEqual({ name: 'regions', mode: 'map-find' });

    await hold(app, control(app, 'The Nordics'));
    tell(control(app, 'The Nordics'), 'pointerup');
    control(app, 'The Nordics').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    control(app, 'The Nordics').click();
    expect(app.device.navigation.route.value).toMatchObject({ name: 'play' });
  });

  it('reads nothing when it scrolls, slides away, or a second finger comes', async () => {
    const app = open();
    const tile = control(app, 'Find the flag');
    tell(tile, 'pointerdown');
    tell(tile, 'pointercancel');
    await app.device.timer.pass(HOLD_MS);
    tell(tile, 'pointerdown');
    tell(tile, 'pointermove', { clientY: 40 });
    await app.device.timer.pass(HOLD_MS);
    tell(tile, 'pointerdown');
    tell(tile, 'pointerdown', { pointerId: 2, isPrimary: false });
    await app.device.timer.pass(HOLD_MS);
    expect(app.device.speaker.said).toEqual([]);
  });

  it('is read at the phone’s own long press, whose menu doesn’t come', async () => {
    const app = open();
    const tile = control(app, 'Find the flag');
    await hold(app, tile, 400);
    expect(tell(tile, 'contextmenu')).toBe(false);
    expect(app.device.speaker.said).toHaveLength(1);
    await app.device.timer.pass(HOLD_MS);
    expect(app.device.speaker.said).toHaveLength(1);
  });
});

describe('a mouse', () => {
  it('reads a control at a right click, in place of the browser’s menu, which comes everywhere else', () => {
    const app = open();
    const mouse = { pointerType: 'mouse', button: 2 };
    const tile = control(app, 'Find the flag');
    tell(tile, 'pointerdown', mouse);
    expect(tell(tile, 'contextmenu', mouse)).toBe(false);
    expect(app.device.speaker.said).toHaveLength(1);
    expect(app.device.speaker.letSpeak).toHaveBeenCalled();
    const heading = app.get('h1').element;
    tell(heading, 'pointerdown', mouse);
    expect(tell(heading, 'contextmenu', mouse)).toBe(true);
  });

  it('presses as ever, however long it is held', async () => {
    const app = open();
    const tile = control(app, 'Find the flag');
    tell(tile, 'pointerdown', { pointerType: 'mouse' });
    await app.device.timer.pass(HOLD_MS * 2);
    await lift(tile);
    expect(app.device.navigation.route.value).toMatchObject({ name: 'regions' });
  });

  it('leaves the browser a menu asked for by a key', () => {
    const app = open();
    const tile = control(app, 'Find the flag');
    tell(tile, 'pointerdown', { pointerType: 'mouse' });
    tile.dispatchEvent(new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true }));
    expect(tell(tile, 'contextmenu', { pointerType: '' })).toBe(true);
    expect(app.device.speaker.said).toEqual([]);
  });
});

describe('what is being read', () => {
  it('is cut by a new hold and by any press, and one at a time shows it', async () => {
    const app = open('#/regions/pairs');
    await hold(app, control(app, 'Play'));
    await lift(control(app, 'Play'));
    await hold(app, control(app, 'Medium'));
    expect([app.device.speaker.said.at(-1), reading()]).toEqual(['Medium', ['Medium']]);
    await lift(control(app, 'Medium'));
    // Held, the level isn't chosen.
    expect(app.text()).not.toContain('Europe');
    const { stops } = app.device.speaker;
    app.get('h1').element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect([app.device.speaker.stops, reading()]).toEqual([stops + 1, []]);
    // A press with nothing being read cuts nothing: a game's question goes on.
    app.get('h1').element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(app.device.speaker.stops).toBe(stops + 1);
  });

  it('stops with its screen, and as the app goes out of sight', async () => {
    const app = open();
    await hold(app, control(app, 'Find the flag'));
    const { stops } = app.device.speaker;
    app.device.navigation.go({ name: 'settings' });
    await flushPromises();
    expect(app.device.speaker.stops).toBe(stops + 1);

    await hold(app, control(app, 'Show sources'));
    expect(app.device.speaker.said.at(-1)).toBe('Show sources');
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    hidden.mockRestore();
    expect(reading()).toEqual([]);
  });

  it('is not held for a control that left the page under the finger', async () => {
    const app = open();
    tell(control(app, 'Find the flag'), 'pointerdown');
    app.device.navigation.go({ name: 'settings' });
    await flushPromises();
    await app.device.timer.pass(HOLD_MS);
    expect(app.device.speaker.said).toEqual([]);
  });
});

describe('with nothing to hear', () => {
  it.each([
    ['the voice off', { voice: false }, {}],
    ['a voice that needs the network alone', {}, { online: true }],
    ['no voice for the language', {}, { voices: { 'en-US': false } }],
  ])('a hold stays silent with %s, and is still no press', async (_what, settings, speaker) => {
    const app = open('', settings);
    Object.assign(app.device.speaker, speaker);
    const tile = control(app, 'Find the flag');
    await hold(app, tile);
    expect([app.device.speaker.said, reading()]).toEqual([[], []]);
    expect(tell(tile, 'contextmenu')).toBe(false);
    await lift(tile);
    expect(app.device.navigation.route.value).toEqual({ name: 'home' });
  });

  it('lets a browser that waits for the first tap speak as the finger comes up', async () => {
    const app = open();
    await hold(app, control(app, 'Find the flag'));
    expect(app.device.speaker.letSpeak).not.toHaveBeenCalled();
    await lift(control(app, 'Find the flag'));
    expect(app.device.speaker.letSpeak).toHaveBeenCalledOnce();
  });
});

describe('in a game', () => {
  it('reads a name offered as an answer in place of the question, and doesn’t answer with it', async () => {
    const app = open('#/play/name-flag/europe', everyGameAt('medium'));
    await flushPromises();
    expect(app.device.speaker.said).toEqual(['Which country is this?']);
    const name = app.get('button[data-state="open"]').element as HTMLElement;
    await hold(app, name);
    await lift(name);
    expect(app.device.speaker.said).toEqual(['Which country is this?', name.textContent.trim()]);
    expect(app.findAll('button[data-state="open"]')).toHaveLength(4);
    expect(name.dataset.reading).toBe('');
    // The question again takes its turn.
    await app.get('button[aria-label$="Say it again"]').trigger('click');
    expect([app.device.speaker.said.at(-1), name.dataset.reading]).toEqual(['Which country is this?', undefined]);
  });

  it('reads the question when it is held', async () => {
    const app = open('#/play/name-flag/europe', everyGameAt('medium'));
    await flushPromises();
    await hold(app, app.get('button[aria-label$="Say it again"]').element);
    expect(app.device.speaker.said).toEqual(['Which country is this?', 'Which country is this?']);
  });

  it.each([
    ['easy', 'world', 0, 'Till ', 'Flyg till '],
    ['easy', 'world', 2, 'Tillbaka till ', 'Flyg tillbaka till '],
    ['medium', 'europe', 3, 'Tillbaka till ', 'Flyg tillbaka till '],
  ] as const)('says a trip’s question in full on %s in %s after %i stops, where the bar shows “%s…”', async (level, region, stops, shown, heard) => {
    const app = open(`#/play/travel/${region}`, { language: 'sv', ...everyGameAt(level), home: 'nordics' });
    await flushPromises();
    for (let stop = 0; stop < stops; stop++) {
      const code = catalog.countries.find((country) => app.get('[data-flag]').html().includes(catalog.flagUrl(country.code)))!.code;
      FakeBoard.last.options.onTap(code);
      await app.device.timer.pass(TRIP_TIMES.flight);
      await app.device.timer.pass(TRIP_TIMES.landed);
    }
    const bar = app.get('button:has([data-question])');
    const name = app.get('[data-question]').text().replaceAll('\u00AD', '').slice(shown.length, -1);
    expect(app.get('[data-question]').text().replaceAll('\u00AD', '')).toBe(`${shown}${name}!`);
    const line = `${heard}${name}!`;
    const { said } = app.device.speaker;
    // As it opens, to a screen reader, as it is pressed, and as it is held.
    expect(said.at(-1)!.endsWith(line)).toBe(true);
    expect(bar.attributes('aria-label')!.startsWith(`${line} `)).toBe(true);
    await bar.trigger('click');
    expect(said.at(-1)).toBe(line);
    const before = said.length;
    await hold(app, bar.element);
    expect(said.slice(before)).toEqual([line]);
  });

  it('says nothing of a flag to choose, whose name is the answer', async () => {
    const app = open('#/play/find-flag/world');
    await flushPromises();
    const said = [...app.device.speaker.said];
    const flag = app.get('button[aria-label="Flag 1"]').element;
    await hold(app, flag);
    expect(tell(flag, 'contextmenu')).toBe(true);
    expect([app.device.speaker.said, reading()]).toEqual([said, []]);
  });

  it('reads a trip’s ticket, doesn’t turn it, and tells of no flag on it, hidden or not', async () => {
    const app = open('#/play/travel/europe', { ...everyGameAt('hard'), home: 'nordics' });
    await flushPromises();
    const ticket = app.get('[data-ticket]').element;
    const flags = () => app.findAll('[data-place] img').map((flag) => flag.attributes('src'));
    /** Holds the ticket, and answers what it then says: it has shown the same flags all along. */
    const held = async (): Promise<string[]> => {
      const [before, shown] = [app.device.speaker.said.length, flags()];
      await hold(app, ticket);
      await lift(ticket);
      expect(flags()).toEqual(shown);
      return app.device.speaker.said.slice(before);
    };
    const codes = catalog.regionOf('europe').countries;
    const first = codes.find((code) => catalog.flagUrl(code) === flags()[0])!;
    expect(await held()).toEqual(['Remember the order!']);
    expect(flags()).toHaveLength(3);

    await hold(app, control(app, 'Fly!'));
    await lift(control(app, 'Fly!'));
    expect([app.device.speaker.said.at(-1), flags().length]).toEqual(['Fly!', 3]);
    control(app, 'Fly!').click();
    await flushPromises();
    expect(flags()).toEqual([]);
    expect(await held()).toEqual(['Where do we fly now?']);
    // Pointed out after two wrong, and its flag on the ticket: still none is named.
    const { at: start } = FakeBoard.last.setTraveler.mock.lastCall![0];
    const wrong = codes.filter((code) => code !== first && code !== start).slice(0, 2);
    for (const code of wrong) {
      FakeBoard.last.options.onTap(code);
      await flushPromises();
      expect(await held()).toEqual(['Where do we fly now?']);
    }
    expect(flags()).toEqual([catalog.flagUrl(first)]);
    // A tap turns it, as ever.
    await app.device.timer.pass(CLICK_MS);
    await app.get('[data-ticket]').trigger('click');
    expect(flags()).toHaveLength(3);
  });
});

it('covers every button with words on it, on every screen', async () => {
  const unread = () =>
    [...document.querySelectorAll<HTMLElement>('button, label:has(input[type="radio"])')]
      .filter((element) => element.textContent.trim() !== '' && element.dataset.readable === undefined)
      .map((element) => element.textContent.trim());
  const pages = [
    '',
    '#/regions/map-find',
    '#/regions/paint',
    '#/settings',
    '#/play/name-flag/europe',
    '#/play/name-country/europe',
    '#/play/explore/nordics',
    '#/play/pairs/world',
    '#/play/travel/europe',
  ];
  for (const hash of pages) {
    // A trip has buttons of its own on hard alone: its ticket, and the one that turns it.
    const app = open(hash, everyGameAt(hash.includes('travel') ? 'hard' : 'medium'));
    await flushPromises();
    expect(document.querySelectorAll('[data-readable]').length, hash).toBeGreaterThan(hash === '#/play/pairs/world' ? 0 : 1);
    expect(unread(), hash).toEqual([]);
    app.unmount();
  }
});

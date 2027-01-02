import { DOUBLE_TAP_MS, TRIP_TIMES } from '@flags/app';
import type { ShapeCollection } from '@flags/countries';
import { fitOn, nearestTwo, toPlane } from '@flags/domain';
import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import App from '../../src/App.vue';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { FADE_MS, REPLY_MS } from '../../src/presentation/reply';
import { device, everyGameAt, mountInApp } from '../support/app';
import { FakeBoard } from '../support/fakeBoard';

/** The shapes the next map gets: at once, unless a test holds them back. */
const shapes: { next: Promise<ShapeCollection> | null } = { next: null };
const NO_SHAPES: ShapeCollection = { type: 'FeatureCollection', features: [] };
const loadShapes = () => shapes.next ?? Promise.resolve(NO_SHAPES);
vi.mock('../../src/presentation/map/maplibre/MapLibreBoard', async () => ({ MapLibreBoard: (await import('../support/fakeBoard')).FakeBoard }));

const labelOf = (code: string) => catalog.nameOf(code, 'en-US').label;
const codeNamed = (label: string) => catalog.countries.find(({ code }) => labelOf(code) === label)!.code;

async function play(hash: string, settings: object = {}) {
  const app = mountInApp(App, { on: device({ hash: `#/play/${hash}`, kept: { 'settings.v1': { language: 'en-US', ...settings } }, catalog: { loadShapes } }) });
  await flushPromises();
  const { speaker, sounds, timer, kept } = app.device;
  return {
    app,
    speaker,
    sounds,
    timer,
    /** The question as it can be read: a soft hyphen shows only where a line breaks. */
    question: () => app.get('[data-question]').text().replaceAll('\u00AD', ''),
    announced: () => app.get('[aria-live]').text(),
    /** What a tap came to, written in the top bar for a moment. */
    reply: () => (app.find('[data-reply]').exists() ? app.get('[data-reply]').text().replaceAll('\u00AD', '') : null),
    button: (label: string) => app.findAll('button').find((button) => [button.text(), button.attributes('aria-label')].includes(label)),
    choices: (state: string) => app.findAll<HTMLButtonElement>(`button[data-state="${state}"]`),
    /** A flag's country, as its picture tells. */
    countryIn: (button: { html(): string }) => catalog.countries.find(({ code }) => button.html().includes(`/${code.toLowerCase()}.svg`))!.code,
    found: () => Object.keys((JSON.parse(kept.get('progress.v1') ?? '{"countries":{}}') as { countries: object }).countries),
  };
}
type Game = Awaited<ReturnType<typeof play>>;

/** Finds the flag asked for, as a player does: by its name. */
const asked = (game: Game) => codeNamed(/find (?:the )?(.+)\?/.exec(game.question())![1]!);

afterEach(() => {
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  shapes.next = null;
  FakeBoard.reset();
  vi.restoreAllMocks();
});
async function goAway(isAway: boolean): Promise<void> {
  Object.defineProperty(document, 'hidden', { value: isAway, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  await flushPromises();
}

describe('a question with flags', () => {
  it('teaches whose flag was pressed, and puts it out of play', async () => {
    const game = await play('find-flag/europe', everyGameAt('medium'));
    const right = asked(game);
    const wrong = game.choices('open').find((button) => game.countryIn(button) !== right)!;
    const name = labelOf(game.countryIn(wrong));
    const question = game.question();
    await wrong.trigger('click');
    expect(game.speaker.said.at(-1)).toBe(`That’s ${name}.`);
    // Said, and written in a place of its own in the top bar: the question bar holds the question alone.
    expect(game.reply()).toBe(`That’s ${name}.`);
    expect(game.question()).toBe(question);
    expect(wrong.element.disabled).toBe(true);
    expect(wrong.attributes('aria-label')).toBe(`${name}, not this one`);
  });

  it('is celebrated, then followed by the next: by itself, or at a tap that isn’t a double one', async () => {
    const game = await play('find-flag/europe', everyGameAt('medium'));
    const answer = async () => {
      const right = asked(game);
      const said = game.speaker.said.length;
      await game
        .choices('open')
        .find((button) => game.countryIn(button) === right)!
        .trigger('click');
      expect(game.question()).toMatch(/^Yes! /);
      // The sound says yes; the name was in the question.
      expect(game.sounds.played.at(-1)).toBe('right');
      expect(game.speaker.said).toHaveLength(said);
    };
    await answer();
    await game.button('Next')!.trigger('click');
    expect(game.question()).toMatch(/^Yes! /);
    await game.timer.pass(700);
    await game.button('Next')!.trigger('click');
    expect(game.question()).toMatch(/^Can you find/);
    expect(game.button('Next')).toBeUndefined();
    await game.timer.pass(DOUBLE_TAP_MS);
    await answer();
    await game.timer.pass(1500);
    expect(game.question()).toMatch(/^Can you find/);
  });

  it('is played to the end and again, its flags kept', async () => {
    const game = await play('find-flag/world');
    expect(game.app.find('[data-mascot]').exists()).toBe(false);
    for (let n = 0; n < 5; n++) {
      const right = asked(game);
      await game
        .choices('open')
        .find((button) => game.countryIn(button) === right)!
        .trigger('click');
      await game.timer.pass(1500);
    }
    expect(game.app.text()).toContain('Well done!');
    // The mascot comes out at the end alone.
    expect(game.app.findAll('[data-mascot]').map((mascot) => mascot.attributes('data-mascot'))).toEqual(['happy']);
    expect(game.app.text()).not.toContain('first try');
    // The sound says well done.
    expect([game.sounds.played.at(-1), game.speaker.said.at(-1)]).toEqual(['end', 'Play again?']);
    expect(game.app.findAll('li')).toHaveLength(5);
    expect(game.found()).toHaveLength(5);
    await game.button('Play again')!.trigger('click');
    expect(game.question()).toMatch(/^Can you find/);
    // The game was named when it was opened.
    expect(game.speaker.said.at(-1)).toBe(game.question());
  });
});

describe('the progress', () => {
  it('fills a segment at every answer, missed first or not, the last before the end', async () => {
    const game = await play('find-flag/europe', everyGameAt('medium'));
    const progress = () => game.app.get('[role="img"][aria-label$=" done"]').attributes('aria-label');
    const press = async (is: (code: string) => boolean) =>
      game
        .choices('open')
        .find((button) => is(game.countryIn(button)))!
        .trigger('click');
    for (let n = 1; n <= 10; n++) {
      const right = asked(game);
      if (n % 2 === 0) await press((code) => code !== right);
      expect(progress()).toBe(`${n - 1} of 10 done`);
      await press((code) => code === right);
      expect(progress()).toBe(`${n} of 10 done`);
      await game.timer.pass(1500);
    }
    expect(game.app.text()).toContain('Well done!');
  });
});

describe('the end of a game', () => {
  const ended = async (settings: object = {}) => {
    const game = await play('find-flag/europe', { ...everyGameAt('medium'), ...settings });
    for (let n = 1; n <= 10; n++) {
      const right = asked(game);
      const wrong = game.choices('open').find((button) => game.countryIn(button) !== right)!;
      await wrong.trigger('click');
      await game
        .choices('open')
        .find((button) => game.countryIn(button) === right)!
        .trigger('click');
      await game.timer.pass(1500);
    }
    return game;
  };

  it.each([
    ['Home', {}],
    ['Play again', {}],
    ['Home', { voice: false, sounds: true }],
    ['Play again', { voice: false, sounds: true }],
  ])('has its sound with nothing right at the first try too, which %s cuts: %j', async (button, settings) => {
    const game = await ended(settings);
    expect(game.sounds.played.slice(-3)).toEqual(['wrong', 'right', 'end']);
    expect(game.sounds.playing).toBe('end');
    await game.button(button)!.trigger('click');
    await flushPromises();
    expect(game.sounds.playing).toBeNull();
  });
});

describe('a flag and the names to choose from', () => {
  it('hang from the board’s top where they stand side by side, so the room under the question is the same over both', async () => {
    const game = await play('name-flag/europe', everyGameAt('medium'));
    const flag = game.app.get('[data-raised]').element.parentElement!;
    // The flag's box is the picture's whole cell, with no padding of its own; beside the names, the flag hangs from its top.
    expect(flag.parentElement!.className).not.toMatch(/\bp-/);
    expect(flag.classList).toContain('items-center');
    expect([...flag.classList]).toEqual(expect.arrayContaining(['short:items-start', 'lg:items-start']));
    // The names start at the top of their cell, on a desk too, rather than in its middle.
    expect(game.app.get('fieldset').element.parentElement!.className).not.toMatch(/items-center/);
  });
});

describe('a question on the map', () => {
  it('says what was tapped, points the answer out after two misses, and keeps the map', async () => {
    const game = await play('map-find/europe', everyGameAt('medium'));
    const maps = FakeBoard.count;
    const right = asked(game);
    const [first, second] = catalog.regionOf('europe').countries.filter((code) => code !== right);
    const tap = async (code: string | null) => {
      FakeBoard.last.options.onTap(code);
      await flushPromises();
    };
    const said = game.speaker.said.length;
    await tap(null);
    expect(game.speaker.said).toHaveLength(said);
    await tap(first!);
    expect(FakeBoard.last.looks.get(first!)).toBe('wrong');
    expect(FakeBoard.last.looks.get(right)).toBe('open');
    await tap(second!);
    expect(FakeBoard.last.looks.get(right)).toBe('hint');
    expect(game.question()).toContain('Here is ');
    await tap(right);
    expect(FakeBoard.last.looks.get(right)).toBe('found');
    await game.timer.pass(700);
    await tap(null);
    expect(asked(game)).not.toBe(right);
    expect(FakeBoard.count).toBe(maps);
  });

  it('asks where the flag’s country is, without naming it, when the flag is all there is', async () => {
    const game = await play('map-find/south-america', everyGameAt('hard'));
    expect(game.question()).toBe('Where is this country?');
    expect(game.app.get('button img').attributes('alt')).toBe('A flag');
    expect(FakeBoard.last.options.motion).toBe('free');
  });

  it('takes an easy map back to the whole region at each new question', async () => {
    const game = await play('map-find/nordics');
    expect(FakeBoard.last.options.motion).toBe('returns');
    const right = asked(game);
    FakeBoard.last.options.onTap(right);
    await flushPromises();
    expect(FakeBoard.last.ask).not.toHaveBeenCalled();
    await game.timer.pass(700);
    FakeBoard.last.options.onTap(null);
    await flushPromises();
    expect(asked(game)).not.toBe(right);
    expect(FakeBoard.last.ask).toHaveBeenCalledOnce();
  });

  it('names a country and lights it up, whose flag is picked among others, and shows where a wrong one is', async () => {
    const game = await play('which-flag/nordics');
    const code = codeNamed(/^Which flag does (?:the )?(.+) have\?$/.exec(game.question())![1]!);
    expect(game.speaker.said.at(-1)).toBe(`The Nordics. ${game.question()}`);
    expect([...FakeBoard.last.looks]).toEqual([[code, 'lit']]);
    expect(FakeBoard.last.title).toBe(`A map that shows where ${catalog.nameOf(code, 'en-US').sentence} is`);
    const wrong = game.choices('open').find((button) => game.countryIn(button) !== code)!;
    const other = game.countryIn(wrong);
    await wrong.trigger('click');
    expect(game.speaker.said.at(-1)).toBe(`That’s ${labelOf(other)}.`);
    expect(game.reply()).toBe(`That’s ${labelOf(other)}.`);
    expect(FakeBoard.last.looks.get(other)).toBe('wrong');
    expect(FakeBoard.last.looks.get(code)).toBe('lit');
    await game
      .choices('open')
      .find((button) => game.countryIn(button) === code)!
      .trigger('click');
    expect(game.question()).toBe(`Yes! ${labelOf(code)}.`);
    // A right answer takes the reply away.
    expect(game.reply()).toBeNull();
    expect(FakeBoard.last.looks.get(code)).toBe('found');
  });

  it('keeps the options beside a map off until it is drawn, and while it can’t be, and fades them as it waits', async () => {
    let download = (): void => undefined;
    shapes.next = new Promise((resolve) => (download = () => resolve(NO_SHAPES)));
    FakeBoard.waits = true;
    const game = await play('which-flag/nordics');
    const fieldset = () => game.app.get('fieldset');
    expect(fieldset().attributes()).toHaveProperty('disabled');
    // Faded after half a second: a map that comes quickly doesn't flicker them.
    expect(fieldset().classes()).toEqual(expect.arrayContaining(['opacity-40', 'animate-dim']));
    download();
    await flushPromises();
    // Built, and not on the screen yet.
    expect(fieldset().attributes()).toHaveProperty('disabled');
    FakeBoard.last.draw();
    await flushPromises();
    expect(fieldset().attributes()).not.toHaveProperty('disabled');
    expect(fieldset().classes()).not.toContain('opacity-40');
    game.app.unmount();

    const broken = await play('which-flag/nordics');
    const options = () => broken.app.get('fieldset');
    FakeBoard.last.fail();
    await flushPromises();
    expect(broken.app.get('[role="alert"]').text()).toContain('Couldn’t show the map');
    expect(options().attributes()).toHaveProperty('disabled');
    expect(options().classes()).toContain('opacity-40');
    expect(options().classes()).not.toContain('animate-dim');
    // Another try keeps them faded, rather than brighten them for half a second.
    await broken.app.get('[role="alert"] + button').trigger('click');
    expect(broken.app.find('[role="status"]').exists()).toBe(true);
    expect(options().classes()).toContain('opacity-40');
    expect(options().classes()).not.toContain('animate-dim');
    await flushPromises();
    FakeBoard.last.draw();
    await flushPromises();
    expect(options().attributes()).not.toHaveProperty('disabled');
    broken.app.unmount();

    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    shapes.next = Promise.reject(new Error('offline'));
    const offline = await play('name-country/europe', everyGameAt('medium'));
    expect(offline.app.get('[role="alert"]').text()).toContain('Couldn’t show the map');
    expect(offline.app.get('fieldset').attributes()).toHaveProperty('disabled');
    expect(offline.app.get('fieldset').classes()).toContain('opacity-40');
  });

  it('shows the country to name, and names the map once it is named', async () => {
    const game = await play('name-country/europe', everyGameAt('medium'));
    const [[code, look]] = [...FakeBoard.last.looks] as [[string, string]];
    expect(look).toBe('lit');
    expect(FakeBoard.last.title).toBe('A map with one country lit up');
    expect(game.app.get('fieldset').attributes()).not.toHaveProperty('disabled');
    await game.button(labelOf(code))!.trigger('click');
    expect(FakeBoard.last.title).toBe(`A map that shows where ${catalog.nameOf(code, 'en-US').sentence} is`);
    await game.timer.pass(700);
    FakeBoard.last.options.onTap(null);
    await flushPromises();
    expect(game.question()).toBe('Which country is this?');
  });
});

describe('a written answer', () => {
  it('is told from a slip of the pen, taught, and pointed out', async () => {
    const game = await play('name-country/europe', everyGameAt('hard'));
    const [code] = [...FakeBoard.last.looks.keys()] as [string];
    const other = catalog.regionOf('europe').countries.find((one) => one !== code && labelOf(one) !== labelOf(code))!;
    const write = async (text: string) => {
      await game.app.get('input').setValue(text);
      await game.app.get('form').trigger('submit');
    };
    await write('Xyzzy');
    expect(game.speaker.said.at(-1)).toBe('There’s no country with that name.');
    expect(game.reply()).toBe('There’s no country with that name.');
    // In the top bar, in the progress's place, which stays over the keyboard, where a written answer is given, though the progress hides.
    const shown = game.app.get('[data-reply]').element;
    expect(shown.closest('header')).not.toBeNull();
    expect(shown.closest('[class*="typing:hidden"]')).toBeNull();
    expect(shown.parentElement!.parentElement!.querySelector('[role="img"][aria-label$="done"]')?.closest('[class*="typing:hidden"]')).not.toBeNull();
    expect(game.app.get('form').text()).toContain('Not “Xyzzy”');
    // Nothing the round can judge, and the question said again, keep the slip shown.
    await write('?!');
    expect(game.app.get('form').text()).toContain('Not “Xyzzy”');
    await game.app.get('button[aria-label$="Say it again"]').trigger('click');
    expect(game.question()).toBe('Which country is this?');
    expect(game.app.get('form').text()).toContain('Not “Xyzzy”');
    await write(labelOf(other));
    expect(game.speaker.said.at(-1)).toContain('That’s ');
    expect(game.reply()).toBe(`That’s ${labelOf(other)}.`);
    expect(game.app.get('form').text()).not.toContain('Not “');
    await game.button(`It’s ${labelOf(code)}`)!.trigger('click');
    expect(game.question()).toMatch(/^Yes! /);
    await game.timer.pass(700);
    await game.app.get('form').trigger('submit');
    expect(game.question()).toBe('Which country is this?');
  });

  it('gets the width of the board’s column and no more, so its button stays on a narrow phone', async () => {
    const game = await play('name-country/europe', everyGameAt('hard'));
    // An implicit column is sized by its content: the field's own width and the button's would overflow 360 px.
    expect(game.app.get('fieldset').classes()).toEqual(expect.arrayContaining(['min-w-0', 'grid-cols-[minmax(0,1fr)]']));
  });
});

describe('pairs', () => {
  const faces = (game: Game) => game.app.findAll<HTMLButtonElement>('main button');

  it('tells nothing of a card once it lies face down again', async () => {
    const game = await play('pairs/world', everyGameAt('medium'));
    expect(game.question()).toBe('Find the pairs.');
    await game.app.get('button[aria-label$="Say it again"]').trigger('click');
    expect(game.speaker.said.at(-1)).toBe('Find the pairs.');
    const cards = faces(game);
    await cards[0]!.trigger('click');
    const first = game.countryIn(cards[0]!);
    expect(game.sounds.played).toEqual(['turn']);
    expect(game.question()).toContain(game.speaker.said.at(-1));
    await game.app.get('button[aria-label$="Say it again"]').trigger('click');
    expect(game.sounds.played).toEqual(['turn', 'turn']);
    let other = 1;
    for (; other < cards.length; other++) {
      await cards[other]!.trigger('click');
      if (game.countryIn(cards[other]!) !== first) break;
      await game.timer.pass(1500);
    }
    await game.timer.pass(1500);
    expect(game.app.html()).not.toContain(catalog.nameOf(first, 'en-US').label);
    expect(game.app.html()).not.toContain(`/${first.toLowerCase()}.svg`);
    expect(game.question()).toBe('Find the pairs.');
  });

  it('end with the flags, and the turns it took on the levels that count', async () => {
    const game = await play('pairs/world', everyGameAt('medium'));
    const seen = new Map<string, number[]>();
    const turn = async (index: number) => {
      await faces(game)[index]!.trigger('click');
      return game.countryIn(faces(game)[index]!);
    };
    for (let index = 0; index < 12; index += 2) {
      for (const at of [index, index + 1]) {
        const code = await turn(at);
        seen.set(code, [...(seen.get(code) ?? []), at]);
      }
      await game.timer.pass(1500);
    }
    for (const [one, two] of seen.values()) {
      if (faces(game)[one!]?.element.disabled !== false) continue;
      await turn(one!);
      await turn(two!);
      await game.timer.pass(1500);
    }
    expect(game.app.text()).toMatch(/Well done!\s*Done in \d+ turns/);
    expect(game.app.findAll('li')).toHaveLength(6);
    expect(game.found()).toHaveLength(6);
  });
});

describe('the voice', () => {
  it('is replaced by a screen reader’s where it isn’t heard, and only there, and the sounds play on without it', async () => {
    const silent = await play('find-flag/europe', { ...everyGameAt('medium'), voice: false, sounds: true });
    expect(silent.announced()).toBe(silent.question());
    await silent
      .choices('open')
      .find((button) => silent.countryIn(button) === asked(silent))!
      .trigger('click');
    expect(silent.announced()).toMatch(/^Yes! /);
    expect([silent.speaker.said, silent.sounds.played]).toEqual([[], ['right']]);
    const heard = await play('find-flag/europe', everyGameAt('medium'));
    expect(heard.announced()).toBe('');
    heard.speaker.voicesArrive({ 'en-US': false });
    await flushPromises();
    expect(heard.announced()).toBe(heard.question());
  });

  it('goes silent with the sounds at a press on the button in a game, which brings back what was on', async () => {
    const game = await play('find-flag/europe', { ...everyGameAt('medium'), voice: false, sounds: true });
    const button = () => game.button('Sound')!;
    const kept = () => JSON.parse(game.app.device.kept.get('settings.v1')!);
    expect(button().attributes('aria-pressed')).toBe('true');
    await button().trigger('click');
    expect([button().attributes('aria-pressed'), kept().voice, kept().sounds]).toEqual(['false', false, false]);
    const wrong = game.choices('open').find((choice) => game.countryIn(choice) !== asked(game))!;
    await wrong.trigger('click');
    expect([game.speaker.said, game.sounds.played]).toEqual([[], []]);
    // A screen reader is told, and a press on the question says nothing aloud.
    expect(game.announced()).toBe(`That’s ${labelOf(game.countryIn(wrong))}.`);
    await game.app.get('[data-say]').trigger('click');
    expect(game.speaker.said).toEqual([]);
    await button().trigger('click');
    expect([button().attributes('aria-pressed'), kept().voice, kept().sounds]).toEqual(['true', false, true]);
  });

  it('is cut by the button with the sound playing, and says the question again once it is back', async () => {
    const game = await play('find-flag/europe', everyGameAt('medium'));
    await game
      .choices('open')
      .find((choice) => game.countryIn(choice) !== asked(game))!
      .trigger('click');
    const { stops } = game.speaker;
    await game.button('Sound')!.trigger('click');
    expect([game.sounds.playing, game.speaker.stops]).toEqual([null, stops + 1]);
    await game.button('Sound')!.trigger('click');
    await game.app.get('[data-say]').trigger('click');
    expect(game.speaker.said.at(-1)).toBe(game.question());
    expect(game.announced()).toBe('');
  });

  it('says "yes" itself, at once, with the sounds off', async () => {
    const game = await play('find-flag/europe', { ...everyGameAt('medium'), sounds: false });
    await game
      .choices('open')
      .find((choice) => game.countryIn(choice) === asked(game))!
      .trigger('click');
    expect([game.sounds.played, game.speaker.said.at(-1)]).toEqual([[], 'Yes!']);
    expect(game.announced()).toBe('');
  });

  it('nudges the speaker while the question waits for the first tap to be said, where it is heard', async () => {
    const game = await play('find-flag/europe', everyGameAt('medium'));
    const speaker = () => game.app.get('[data-say]').classes();
    expect(speaker()).not.toContain('animate-nudge');
    game.speaker.waitForTap(true);
    await flushPromises();
    expect(speaker()).toContain('animate-nudge');
    game.speaker.waitForTap(false);
    await flushPromises();
    expect(speaker()).not.toContain('animate-nudge');

    const silent = await play('find-flag/europe', { ...everyGameAt('medium'), voice: false });
    silent.speaker.waitForTap(true);
    await flushPromises();
    expect(silent.app.get('[data-say]').classes()).not.toContain('animate-nudge');
  });

  it('puts no ring on a trip’s ticket meanwhile, whose press would turn the flags away, and speaks at “Fly!”', async () => {
    const game = await play('travel/europe', { ...everyGameAt('hard'), home: 'nordics' });
    game.speaker.waitForTap(true);
    await flushPromises();
    expect(game.app.html()).not.toContain('animate-nudge');
    await game.button('Fly!')!.trigger('click');
    expect(game.speaker.said.at(-1)).toBe('Where do we fly now?');
  });

  it('where it isn’t heard, writes what a tap came to in the top bar for a moment, over the progress, and tells a screen reader once', async () => {
    const silent = await play('find-flag/europe', { ...everyGameAt('medium'), voice: false });
    const question = silent.question();
    const wrong = silent.choices('open').find((button) => silent.countryIn(button) !== asked(silent))!;
    await wrong.trigger('click');
    const reply = `That’s ${labelOf(silent.countryIn(wrong))}.`;
    expect(silent.announced()).toBe(reply);
    expect(silent.reply()).toBe(reply);
    expect(silent.app.get('[data-reply]').element.closest('[aria-hidden="true"]')).not.toBeNull();
    // In the top bar, in the progress's own place, between the back button and the voice's: over no button, the question or the board.
    const place = silent.app.get('[data-reply]').element.parentElement!.parentElement!;
    expect(place.parentElement?.tagName).toBe('HEADER');
    expect(place.querySelector('[role="img"][aria-label$="done"]')).not.toBeNull();
    expect(place.querySelector('button')).toBeNull();
    expect(silent.question()).toBe(question);
    await silent.timer.pass(REPLY_MS);
    await silent.timer.pass(FADE_MS);
    expect(silent.reply()).toBeNull();
  });
});

describe('a long name', () => {
  it('is written breakable at its syllables, and said and read out whole', async () => {
    const silent = await play('map-find/central-africa', { language: 'sv', ...everyGameAt('easy'), voice: false });
    const bar = silent.app.get('[data-question]');
    expect(bar.text()).toBe('Kan du hitta Central\u00ADafri\u00ADkanska repu\u00ADbliken?');
    expect(bar.element.closest('button')!.getAttribute('aria-label')).toBe('Kan du hitta Centralafrikanska republiken? Säg det igen');
    expect(silent.announced()).toBe('Centralafrika. Kan du hitta Centralafrikanska republiken?');
    FakeBoard.last.options.onTap('CG');
    await flushPromises();
    expect(silent.app.get('[data-reply]').text()).toBe('Det där är Kongo-Brazza\u00ADville.');
    expect(silent.announced()).toBe('Det där är Kongo-Brazzaville.');
    const heard = await play('map-find/central-africa', { language: 'sv', ...everyGameAt('easy') });
    FakeBoard.last.options.onTap('CG');
    await flushPromises();
    expect(heard.speaker.said).toEqual(['Centralafrika. Kan du hitta Centralafrikanska republiken?', 'Det där är Kongo-Brazzaville.']);
  });
});

describe('a game left', () => {
  it('rests while the app is out of sight, and goes on when it is back', async () => {
    const game = await play('map-find/nordics');
    FakeBoard.last.options.onTap(asked(game));
    const { stops } = game.speaker;
    await goAway(true);
    expect(game.speaker.stops).toBe(stops + 1);
    await game.timer.pass(5000);
    expect(game.question()).toMatch(/^Yes! /);
    await goAway(false);
    await game.timer.pass(1500);
    expect(game.question()).toMatch(/^Can you find/);
  });

  it('says and does nothing more, and keeps what was found', async () => {
    const game = await play('map-find/nordics');
    const right = asked(game);
    FakeBoard.last.options.onTap(right);
    await flushPromises();
    const said = game.speaker.said.length;
    await game.button('Back')!.trigger('click');
    expect(game.timer.isIdle).toBe(true);
    expect(game.speaker.said).toHaveLength(said);
    expect(game.found()).toEqual([right]);
  });
});

describe('learn the flags', () => {
  it('keeps the flags found in the games behind a press', async () => {
    const game = await play('explore/nordics');
    await game.button('Flags you found')!.trigger('click');
    expect(game.app.get('dialog').text()).toContain('end up here');
    expect(game.speaker.said.at(-1)).toContain('end up here');
    await game.button('Close')!.trigger('click');
    expect(game.app.find('dialog').exists()).toBe(false);
    game.app.device.kept.set(
      'progress.v1',
      JSON.stringify({ rounds: 1, countries: { JP: { found: 1, missed: null }, SE: { found: 0, missed: 1 } }, options: {} }),
    );
    await game.button('Flags you found')!.trigger('click');
    expect(game.app.findAll('dialog li').map((item) => item.text())).toEqual(['Japan']);
    await game.app.get('dialog li button').trigger('click');
    expect(game.speaker.said.at(-1)).toBe('Japan');
  });

  it('falls silent when the app goes out of sight', async () => {
    const game = await play('explore/nordics');
    const { stops } = game.speaker;
    await goAway(true);
    expect(game.speaker.stops).toBe(stops + 1);
  });
});

describe('a trip', () => {
  const SETTINGS = { home: 'nordics' };
  const { flight, landed } = TRIP_TIMES;
  const board = () => FakeBoard.last;
  const looks = (look: string) => [...board().looks].filter(([, its]) => its === look).map(([code]) => code);
  /** The country asked for: its flag is in the bar. */
  const goal = (game: Game) => game.countryIn(game.app.get('[data-flag]'));
  const press = async (code: string | null) => {
    board().options.onTap(code);
    await flushPromises();
  };
  /** How many places of the progress row are filled, as in every game. */
  const filled = (game: Game) => game.app.findAll('header [role=img] .bg-select').length;
  const arrive = async (game: Game, code: string) => {
    await press(code);
    await game.timer.pass(flight);
    await game.timer.pass(landed);
  };

  it('flies from the player’s own country to the one lit up, fills the progress row, and ends at the last with them all', async () => {
    const game = await play('travel/world', SETTINGS);
    expect(board().options.frame!.toSorted()).toEqual(['SE', goal(game)].toSorted());
    // The start is in the middle of the world.
    const [west, , east] = board().options.bounds;
    expect((west + east) / 2).toBeCloseTo(catalog.countryOf('SE').center[0]);
    expect(game.speaker.said).toEqual([game.question()]);
    expect(looks('lit')).toEqual([goal(game)]);
    // Where it starts is land with the dot on it: no find, and no flag.
    expect([looks('found'), board().looks.has('SE'), board().setTraveler.mock.lastCall]).toEqual([[], false, [{ at: 'SE', from: null, flightMs: null }]]);
    for (let stop = 0; stop < 8; stop++) {
      const code = goal(game);
      if (stop === 2) expect(game.question()).toMatch(/^Fly back to /);
      if (stop > 0) expect(looks('lit').length).toBeGreaterThanOrEqual(2);
      // No flag tells of the countries to press.
      expect(board().setFlagged.mock.lastCall?.[0] ?? []).toEqual([]);
      await press(code);
      expect(board().setTraveler.mock.lastCall).toEqual([{ at: code, from: expect.any(String), flightMs: flight }]);
      await game.timer.pass(flight);
      expect(game.question()).toMatch(/^Yes! /);
      expect(filled(game)).toBe(stop + 1);
      expect(looks('found')).toEqual([code]);
      await game.timer.pass(landed);
    }
    expect(game.app.text()).toContain('Well done!');
    expect(game.app.findAll('li')).toHaveLength(5);
  });

  it('gives neither name nor flag of the lit countries away on medium, and stays where it is at a wrong one', async () => {
    const game = await play('travel/europe', { ...SETTINGS, ...everyGameAt('medium') });
    const code = goal(game);
    expect([game.question(), board().options.frame, board().setFlagged.mock.calls]).toEqual(['Fly to this country!', null, []]);
    expect(looks('lit').length).toBeGreaterThanOrEqual(4);
    for (const name of looks('lit').map(labelOf)) expect(game.app.html()).not.toContain(name);
    for (const other of looks('lit')) if (other !== code) expect(game.app.html()).not.toContain(catalog.flagUrl(other));
    const wrong = looks('lit').find((other) => other !== code)!;
    await press(wrong);
    expect(game.reply()).toBe(`That’s ${labelOf(wrong)}.`);
    expect(game.sounds.played).toEqual(['wrong']);
    expect([looks('wrong'), board().setFlagged.mock.lastCall, looks('found')]).toEqual([[wrong], [[wrong]], []]);
    expect(board().setTraveler.mock.lastCall).toEqual([{ at: 'SE', from: null, flightMs: null }]);
    expect([game.question(), goal(game), filled(game)]).toEqual(['Fly to this country!', code, 0]);
  });

  it('lights up fewer countries on a low map, as on a phone held sideways, where more would be too near each other', async () => {
    await play('travel/europe', { ...SETTINGS, ...everyGameAt('medium') });
    expect(looks('lit')).toHaveLength(6);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 700, 198));
    await play('travel/europe', { ...SETTINGS, ...everyGameAt('medium') });
    expect(looks('lit').length).toBeLessThan(6);
    // Any country of the region may be pointed out: there is room for the ring round each.
    expect(board().options.ringed).toEqual(catalog.regionOf('europe').countries);
  });

  it('has the first countries on medium a finger apart on the map under the bar as it is, not under an empty one', async () => {
    const [empty, low] = [700 + 8, 190 + 8];
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const isLaidOut = this.closest('.screen')?.querySelector<HTMLElement>('[data-question]')?.textContent !== '';
      return new DOMRect(0, 0, empty, isLaidOut ? low : 900);
    });
    for (let trip = 0; trip < 10; trip++) {
      const game = await play('travel/europe', { ...SETTINGS, ...everyGameAt('medium') });
      const { countries, bounds } = catalog.regionOf('europe');
      const points = (codes: readonly string[]) => codes.map((code) => toPlane(...catalog.countryOf(code).center));
      const [from, to] = [toPlane(bounds[0], bounds[3]), toPlane(bounds[2], bounds[1])];
      const { world } = fitOn({ width: 700, height: 190 }, { minX: from.x, minY: from.y, maxX: to.x, maxY: to.y }, points(countries));
      if (looks('lit').length > 4) expect(nearestTwo(points(looks('lit'))) * world).toBeGreaterThanOrEqual(56);
      else expect(looks('lit')).toHaveLength(4);
      game.app.unmount();
    }
  });

  it('asks back on medium by the name alone', async () => {
    const game = await play('travel/europe', { ...SETTINGS, ...everyGameAt('medium') });
    for (let stop = 0; stop < 3; stop++) await arrive(game, goal(game));
    expect(game.question()).toMatch(/^Fly back to /);
    expect(game.app.find('[data-flag]').exists()).toBe(false);
  });

  it('shows a ticket on hard, turns it over to fly, and tells nothing of what it hides', async () => {
    const game = await play('travel/europe', { ...SETTINGS, ...everyGameAt('hard') });
    const shown = () => game.app.findAll('[data-place] img').map((flag) => flag.attributes('src'));
    const codes = game.app.findAll('[data-place]').map((place) => game.countryIn(place));
    expect([game.question(), codes.length, looks('lit')]).toEqual(['Remember the order!', 3, []]);
    await game.button('Fly!')!.trigger('click');
    expect([game.question(), shown(), game.sounds.played]).toEqual(['Where do we fly now?', [], ['turn']]);
    for (const code of codes) expect(game.app.html()).not.toContain(catalog.flagUrl(code));
    // All alike, where it starts too: only the dot tells of it.
    expect([looks('open').length, looks('found')]).toEqual([catalog.regionOf('europe').countries.length, []]);
    await game.timer.pass(DOUBLE_TAP_MS);
    await arrive(game, codes[0]!);
    expect(shown()).toEqual([catalog.flagUrl(codes[0]!)]);
    expect(filled(game)).toBe(1);
    await game.app.get('[data-ticket]').trigger('click');
    expect(shown()).toHaveLength(3);
  });

  it('has every flag it will show in the bar loaded before it does, and out of the page', async () => {
    const loaded: HTMLImageElement[] = [];
    const Picture = window.Image;
    const counted = class extends Picture {
      public constructor() {
        super();
        loaded.push(this);
      }
    };
    vi.stubGlobal('Image', counted);
    onTestFinished(() => void vi.unstubAllGlobals());
    const sources = () => loaded.map((image) => image.getAttribute('src'));
    const hard = await play('travel/europe', { ...SETTINGS, ...everyGameAt('hard') });
    const ticket = hard.app.findAll('[data-place] img').map((flag) => flag.attributes('src')!);
    await hard.button('Fly!')!.trigger('click');
    // Once each, and still held when the ticket has been turned.
    expect(sources().toSorted()).toEqual(ticket.toSorted());
    expect(loaded.every((image) => !image.isConnected)).toBe(true);

    loaded.length = 0;
    const medium = await play('travel/europe', { ...SETTINGS, ...everyGameAt('medium') });
    for (let stop = 0; stop < 3; stop++) await arrive(medium, goal(medium));
    // Asked back by the name alone: its flag comes as it lands.
    expect(medium.app.find('[data-flag]').exists()).toBe(false);
    const name = medium.question().replace(/^Fly back to (.*)!$/, '$1');
    const back = catalog.regionOf('europe').countries.find((code) => catalog.nameOf(code, 'en-US').sentence === name)!;
    expect(sources()).toContain(catalog.flagUrl(back));
  });

  it('moves the dot at once where the device asks for less motion', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) => ({ matches: query.includes('reduced-motion'), addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList,
    );
    const game = await play('travel/world', SETTINGS);
    const code = goal(game);
    await press(code);
    expect(game.question()).toMatch(/^Yes! /);
    expect(board().setTraveler.mock.lastCall).toEqual([{ at: code, from: 'SE', flightMs: null }]);
  });
});

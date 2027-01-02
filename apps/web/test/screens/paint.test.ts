import { colorsOf, leastHeightOf, LEVELS, PAINT_SHADES, PAINTS, type Paint } from '@flags/domain';
import { flushPromises } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import App from '../../src/App.vue';
import PaintBoard from '../../src/presentation/components/game/PaintBoard.vue';
import PaintPalette from '../../src/presentation/components/game/PaintPalette.vue';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { device, everyGameAt, mountInApp } from '../support/app';

const paintableOf = (code: string) => catalog.paintable.find((flag) => flag.code === code);

async function play(level: 'easy' | 'medium' | 'hard') {
  const app = mountInApp(App, { on: device({ hash: '#/play/paint/world', kept: { 'settings.v1': { language: 'en-US', ...everyGameAt(level) } } }) });
  await flushPromises();
  const { speaker, sounds, timer, kept } = app.device;
  const game = {
    app,
    speaker,
    sounds,
    timer,
    question: () => app.get('[data-question]').text().replaceAll('\u00AD', ''),
    /** What a tap came to, written in the top bar for a moment. */
    reply: () => (app.find('[data-reply]').exists() ? app.get('[data-reply]').text().replaceAll('\u00AD', '') : null),
    parts: () => app.findAll('[data-part]'),
    swatches: () => app.findAll<HTMLButtonElement>('button[data-color]'),
    layouts: () => app.findAll<HTMLButtonElement>('button[data-layout]'),
    /** The flag asked for, as a player reads it: by its name. */
    asked: () => {
      const whose = /(?:color|does) (.+) flag/.exec(game.question())![1];
      return catalog.countries.find(({ code }) => catalog.nameOf(code, 'en-US').possessive === whose)!.code;
    },
    pick: (color: Paint) => app.get(`button[data-color="${color}"]`).trigger('click'),
    /** Colors each blank part in its own color. */
    paintAll: async () => {
      const colors = colorsOf(paintableOf(game.asked())!);
      for (const [index, color] of colors.entries()) {
        await game.pick(color);
        await game.parts()[index]!.trigger('click');
      }
    },
    found: () => Object.keys((JSON.parse(kept.get('progress.v1') ?? '{"countries":{}}') as { countries: object }).countries),
  };
  return game;
}

describe('coloring in a flag', () => {
  it('on easy shows the flag to copy, and names a color as it is picked', async () => {
    const game = await play('easy');
    expect(game.question()).toMatch(/^Can you color .+ flag\?$/);
    expect(game.speaker.said[0]).toBe(game.question());
    const code = game.asked();
    const own = colorsOf(paintableOf(code)!);
    expect(own.length).toBeLessThanOrEqual(3);
    expect(game.app.get('[data-model] img').attributes('alt')).toBe('The flag to copy');
    await game.pick(own[0]!);
    const label = `${own[0]!.charAt(0).toUpperCase()}${own[0]!.slice(1)}`;
    expect(game.speaker.said.at(-1)).toBe(label);
    expect(game.app.get(`button[data-color="${own[0]}"]`).attributes('aria-pressed')).toBe('true');
  });

  it('points to the colors at a part tapped before one, and marks a part’s own color for a moment where another is put on it', async () => {
    const game = await play('medium');
    expect(game.app.find('[data-model]').exists()).toBe(false);
    const own = colorsOf(paintableOf(game.asked())!);
    await game.parts()[0]!.trigger('click');
    expect(game.speaker.said.at(-1)).toBe('Pick a color first.');
    expect(game.question()).not.toContain('Pick a color first.');
    expect(game.reply()).toBe('Pick a color first.');
    expect(game.app.find('[data-pointed]').exists()).toBe(true);
    const other = PAINTS.find((color) => color !== own[0])!;
    await game.pick(other);
    expect(game.app.find('[data-pointed]').exists()).toBe(false);
    expect(game.speaker.said.at(-1)).toBe(`${other.charAt(0).toUpperCase()}${other.slice(1)}`);
    await game.parts()[0]!.trigger('click');
    expect(game.speaker.said.at(-1)).toBe(`This part is ${own[0]}.`);
    expect(game.reply()).toBe(`This part is ${own[0]}.`);
    expect(game.parts()[0]!.attributes('data-state')).toBe('slip');
    expect(game.app.findAll('[data-slip-badge]')).toHaveLength(1);
    expect(game.parts()[0]!.attributes('aria-label')).toMatch(/^Part 1, /);
    await game.timer.pass(1500);
    expect(game.parts()[0]!.attributes('data-state')).toBe('blank');
    expect(game.app.find('[data-slip-badge]').exists()).toBe(false);
    expect(game.parts()[0]!.attributes('aria-label')).toBe('Part 1');
  });

  it('never tells a blank part’s color', async () => {
    const game = await play('medium');
    const { shades } = paintableOf(game.asked())!;
    const html = game.app.get('[data-paint-board]').html();
    for (const shade of Object.values(shades)) expect(html).not.toContain(shade);
  });

  it('fills a part with the flag’s own shade as it is shown or colored, from its swatch’s, and keeps the swatches', async () => {
    const game = await play('medium');
    const { shades } = paintableOf(game.asked())!;
    const own = colorsOf(paintableOf(game.asked())!);
    const swatches = () => game.swatches().map((swatch) => swatch.element.style.backgroundColor);
    const before = swatches();
    const look = () => {
      const part = game.parts()[0]!;
      return [part.attributes('data-state'), part.attributes('fill'), part.element.getAttribute('style'), part.classes('animate-blend')];
    };
    const shown = [shades[own[0]!], `--swatch: ${PAINT_SHADES[own[0]!]};`, true];
    const blank = look();
    expect(blank).toEqual(['blank', expect.stringMatching(/^url\(#/), null, false]);
    await game.pick(PAINTS.find((color) => color !== own[0])!);
    await game.parts()[0]!.trigger('click');
    expect(look()).toEqual(['slip', ...shown]);
    await game.timer.pass(1500);
    expect(look().filter(Boolean)).toEqual(blank.filter(Boolean));
    await game.pick(own[0]!);
    await game.parts()[0]!.trigger('click');
    expect(look()).toEqual(['painted', ...shown]);
    expect(swatches()).toEqual(before);
  });

  it('keeps the flag as large as a finger needs to color it', async () => {
    const game = await play('medium');
    const least = leastHeightOf(paintableOf(game.asked())!)!;
    expect(least).toBeGreaterThan(0);
    expect(game.app.get('.paint').element.getAttribute('style')).toContain(`--least-height: ${least}px`);
  });

  it('takes a part by its key', async () => {
    const game = await play('medium');
    const own = colorsOf(paintableOf(game.asked())!);
    await game.pick(own[1]!);
    await game.parts()[1]!.trigger('keydown', { key: 'Enter' });
    expect(game.parts()[1]!.attributes('data-state')).toBe('painted');
    expect(game.sounds.played).toEqual(['right']);
  });

  it('celebrates a finished flag, goes on to the next, and ends with the flags and how many were right at once', async () => {
    const game = await play('medium');
    const first = game.asked();
    const said = game.speaker.said.length;
    await game.paintAll();
    expect(game.question()).toMatch(/^Yes! That’s .+ flag\.$/);
    // The sound says the "yes", and the question said the name: the voice only names the colors as they are picked.
    expect(game.sounds.played.at(-1)).toBe('right');
    expect(game.speaker.said.slice(said).every((line) => !line.includes('flag'))).toBe(true);
    expect(game.swatches().every((swatch) => swatch.element.disabled)).toBe(true);
    await game.timer.pass(1500);
    expect(game.asked()).not.toBe(first);
    for (let flag = 1; flag < 10; flag++) {
      await game.paintAll();
      await game.timer.pass(1500);
    }
    expect(game.app.text()).toMatch(/Well done!\s*10 of 10 right at the first try/);
    expect(game.sounds.played.at(-1)).toBe('end');
    expect(game.found()).toHaveLength(10);
  });

  it('on hard asks first what the flag looks like, and tells what a wrong one has', async () => {
    const game = await play('hard');
    expect(game.question()).toMatch(/^What does .+ flag look like\?$/);
    expect(game.parts()).toHaveLength(0);
    expect(game.swatches()).toHaveLength(0);
    const own = paintableOf(game.asked())!.layout.kind;
    const wrong = game.layouts().find((button) => button.attributes('data-layout') !== own)!;
    await wrong.trigger('click');
    expect(game.speaker.said.at(-1)).toMatch(/^That one has /);
    expect(game.reply()).toBe(game.speaker.said.at(-1));
    expect(wrong.element.disabled).toBe(true);
    expect(wrong.attributes('aria-label')).toMatch(/, not this one$/);
    const right = game.layouts().find((button) => button.attributes('data-layout') === own)!;
    await right.trigger('click');
    expect(right.attributes('data-state')).toBe('right');
    expect(game.sounds.played).toEqual(['wrong', 'right']);
    expect(game.layouts().every((button) => button.element.disabled)).toBe(true);
    await game.timer.pass(1500);
    expect(game.question()).toMatch(/^Can you color .+ flag\?$/);
    expect(game.parts().length).toBeGreaterThan(1);
    expect(game.swatches().length).toBeGreaterThan(0);
  });
});

it('calls a very dark blue dark blue on its swatch and on its part, as it is said', () => {
  const darkBlue = { color: 'blue', shade: '#2d2a4a', name: 'dark-blue' } as const;
  const palette = [darkBlue, { color: 'red', shade: '#a51931', name: 'red' }] as const;
  const swatches = mountInApp(PaintPalette, { props: { palette, brush: null } }).findAll('button');
  expect(swatches.map((swatch) => swatch.attributes('aria-label'))).toEqual(['Dark blue', 'Red']);
  const shape = { kind: 'rect', x: 0, y: 0, width: 3, height: 2 } as const;
  const parts = [{ shape, anchor: { x: 1.5, y: 1 }, state: 'painted', ...darkBlue }] as const;
  const board = mountInApp(PaintBoard, { props: { size: [3, 2], parts, palette } });
  expect(board.get('[data-part]').attributes('aria-label')).toBe('Part 1, Dark blue');
});

it('starts from its page at a press on the one card there, on every level', async () => {
  for (const level of LEVELS) {
    const app = mountInApp(App, { on: device({ kept: { 'settings.v1': { language: 'en-US', ...everyGameAt(level) } } }) });
    await flushPromises();
    const press = async (name: string) => {
      await app
        .findAll('main button')
        .find((button) => button.text() === name)!
        .trigger('click');
      await flushPromises();
    };
    await press('Color the flag');
    expect(app.device.window.location.hash).toBe('#/regions/paint');
    expect(app.findAll('main button').map((button) => button.text())).toEqual(['Play']);
    await press('Play');
    expect(app.device.window.location.hash).toBe('#/play/paint/world');
    app.unmount();
  }
});

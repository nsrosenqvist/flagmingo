import { regionsFor } from '@flags/app';
import { LEVELS, MODES, modesFor } from '@flags/domain';
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, type CSSProperties } from 'vue';
import { packagedCatalog } from '../../src/infrastructure/countries/packagedCatalog';
import { gridFor, type Size } from '../../src/presentation/components/game/boardGrid';
import { CHOICE_CARD } from '../../src/presentation/components/ui/choiceCard';
import { ROOMY } from '../../src/presentation/desk';
import CardScreen from '../../src/presentation/screens/CardScreen.vue';
import { cardsOf, LEAST_CARD } from '../../src/presentation/screens/cardScreen';

const REM = 16;
const GAP = 12;
/** Screens where there is room (`ROOMY`): tablets upright and sideways, and desks. A phone's cards stand two or three to a row. */
const ROOMY_SCREENS: readonly Size[] = [
  { width: 603, height: 1072 },
  { width: 810, height: 1440 },
  { width: 820, height: 1180 },
  { width: 1180, height: 820 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];
/**
 * About what a screen of cards leaves them, for counts that hold whatever the exact bar: the bar and the body's padding (some 7 rem
 * high, 3 wide), and home's level choice over them with its gap (some 7 rem). The screen measures the real room; these are near it.
 */
const roomOf = ({ width, height }: Size, above: boolean): Size => ({ width: width - 3 * REM, height: height - 7 * REM - (above ? 7 * REM : 0) });

const homeCounts = [...new Set(LEVELS.map((level) => modesFor(level).length))];
const placeCounts = [
  ...new Set(MODES.flatMap((mode) => LEVELS.map((level) => regionsFor(mode, level, packagedCatalog.regions[0]!, packagedCatalog).length))),
].filter((n) => n > 0);

describe('a screen of big cards', () => {
  it('knows the place counts it lays out, the largest among them', () => {
    expect(Math.max(...placeCounts)).toBeGreaterThanOrEqual(23);
  });

  describe.each(ROOMY_SCREENS)('at $width×$height', (screen) => {
    it.each([...homeCounts.map((count) => ['home', count, true] as const), ...placeCounts.map((count) => ['places', count, false] as const)])(
      'draws %s with %i cards no narrower than the least, all on the screen or in rows that scroll',
      (_screen, count, above) => {
        const room = roomOf(screen, above);
        const cards = cardsOf(count, REM, GAP);
        const grid = gridFor(room, cards);
        const card = grid.card!;
        expect(card.width).toBeGreaterThanOrEqual(LEAST_CARD * REM);
        // Picture at its shape over its caption, inside the border.
        const inset = 2 * CHOICE_CARD.border;
        expect((card.width - inset) / (card.height - inset - CHOICE_CARD.caption * REM)).toBeCloseTo(CHOICE_CARD.picture, 5);
        expect(grid.columns * card.width + (grid.columns - 1) * GAP).toBeLessThanOrEqual(room.width + 0.001);
        expect(grid.columns * (grid.rows - 1) + grid.last).toBe(count);
        const height = grid.rows * card.height + (grid.rows - 1) * GAP;
        // A screen that doesn't scroll draws them as large as it can; one that does, as many to a row as fit at the least width.
        if (height > room.height + 0.001) expect(grid.columns).toBe(Math.min(count, Math.floor((room.width + GAP) / (LEAST_CARD * REM + GAP))));
      },
    );

    it.each(homeCounts)('shows home’s %i games all at once', (count) => {
      const room = roomOf(screen, true);
      const grid = gridFor(room, cardsOf(count, REM, GAP));
      expect(grid.rows * grid.card!.height + (grid.rows - 1) * GAP).toBeLessThanOrEqual(room.height + 0.001);
    });
  });

  it('scrolls thirty places on a tablet held sideways, rather than draw them too small to read', () => {
    const room = roomOf({ width: 1180, height: 820 }, false);
    const grid = gridFor(room, cardsOf(30, REM, GAP));
    expect(grid.card!.width).toBeGreaterThanOrEqual(LEAST_CARD * REM);
    expect(grid.rows * grid.card!.height).toBeGreaterThan(room.height);
  });
});

describe('a screen of big cards drawn', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Mounts `count` cards under a bar and a level's choice, on a screen that is `roomy` or not, a phone's `wide` or not, and the sizes its observers report. */
  function screenOf(roomy: boolean, { wide = true, count = 6 } = {}) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === ROOMY ? roomy : wide,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));
    const observed: { element: Element; report: ResizeObserverCallback }[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      vi.fn(function (report: ResizeObserverCallback) {
        return { observe: (element: Element) => observed.push({ element, report }), disconnect() {} };
      }),
    );
    const screen = mount(CardScreen, {
      props: { count, label: 'Games' },
      slots: {
        bar: () => h('header', { 'data-bar': '' }),
        above: () => h('p', 'Level'),
        default: ({ place }: { place: (index: number) => CSSProperties }) =>
          Array.from({ length: count }, (_, index) => h('button', { style: place(index) }, `Game ${index}`)),
      },
      attachTo: document.body,
    });
    const report = async (element: Element, width: number, height: number) => {
      const entry = { contentRect: { width, height }, borderBoxSize: [{ inlineSize: width, blockSize: height }] };
      for (const o of observed.filter((o) => o.element === element)) o.report([entry as unknown as ResizeObserverEntry], {} as ResizeObserver);
      await screen.vm.$nextTick();
    };
    return { screen, report };
  }

  it('lays its cards out in the room it measures, under what stands over them, its bar and their rows one width', async () => {
    const { screen, report } = screenOf(true);
    const section = screen.get('section');
    const phone = section.attributes('data-columns');
    await report(screen.get('main').element, 1000, 900);
    // Not yet: what stands over the cards isn't measured.
    expect(section.attributes('data-columns')).toBe(phone);
    await report(screen.get('main > div').element, 1000, 100);
    const grid = gridFor({ width: 1000, height: 800 }, cardsOf(6, 16, 0));
    expect(section.attributes('data-columns')).toBe(String(grid.columns));
    const width = `${grid.columns * Math.floor(grid.card!.width)}px`;
    expect(section.element.style.width).toBe(width);
    // What stands over them is in line with them, in a box of the body's width: the one measured, whose width the cards don't change.
    expect((screen.get('main > div > div').element as HTMLElement).style.maxWidth).toBe(width);
    expect((screen.get('main > div').element as HTMLElement).style.maxWidth).toBe('');
    expect((screen.get('[data-bar]').element.parentElement as HTMLElement).style.getPropertyValue('--screen-width')).toBe(width);
    expect((screen.findAll('button')[0]!.element as HTMLElement).style.gridColumn).not.toBe('');
    screen.unmount();
  });

  it.each([
    ['two to a row on a phone', false, 2, 7],
    ['three on a wide one', true, 3, 7],
    ['with the last row full', false, 2, 6],
  ])('stands a phone’s cards %s, a short last row centered as where there is room', async (_what, wide, columns, count) => {
    const { screen, report } = screenOf(false, { wide, count });
    await report(screen.get('main').element, 380, 700);
    const section = screen.get('section');
    expect(section.attributes('data-columns')).toBe(String(columns));
    expect(section.element.style.gridTemplateColumns).toBe(`repeat(${2 * columns}, minmax(0, 1fr))`);
    const last = (screen.findAll('button').at(-1)!.element as HTMLElement).style.gridColumn;
    // Seven leaves one over: half a card in for each that its row lacks.
    expect(last).toBe(count === 7 ? `${columns} / span 2` : 'span 2');
    screen.unmount();
  });
});

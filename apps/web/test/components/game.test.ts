import type { CardView, OptionView } from '@flags/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import FlagChoices from '../../src/presentation/components/game/FlagChoices.vue';
import FlagImage from '../../src/presentation/components/game/FlagImage.vue';
import FoundFlags from '../../src/presentation/components/game/FoundFlags.vue';
import NameChoices from '../../src/presentation/components/game/NameChoices.vue';
import PaintLayouts from '../../src/presentation/components/game/PaintLayouts.vue';
import PairsBoard from '../../src/presentation/components/game/PairsBoard.vue';
import { PAIRS } from '../../src/presentation/components/game/pairsBoard';
import { FLAG_CHOICES } from '../../src/presentation/components/game/flagChoices';
import QuestionBar from '../../src/presentation/components/game/QuestionBar.vue';
import ReplyToast from '../../src/presentation/components/game/ReplyToast.vue';
import { FADE_MS } from '../../src/presentation/reply';
import { SOFT_HYPHEN, type Words } from '../../src/presentation/wording';
import TicketBar from '../../src/presentation/components/game/TicketBar.vue';
import RoundProgress from '../../src/presentation/components/game/RoundProgress.vue';
import TypedAnswer from '../../src/presentation/components/game/TypedAnswer.vue';
import { device, mountInApp } from '../support/app';

/** Words with no country's name in them: the same to the eye and the ear. */
const sameWords = (text: string): Words => ({ shown: text, heard: text });

const option = (code: string, state: OptionView['state'] = 'open'): OptionView => ({ code, state });

describe('a flag', () => {
  it('keeps its proportions and has no name unless given one', () => {
    const image = mountInApp(FlagImage, { props: { code: 'SE' } }).get('img');
    expect(image.attributes('alt')).toBe('');
    expect(image.attributes('style')).toContain('aspect-ratio: 1.6');
    expect(image.classes()).toContain('outline-flag-line');
  });

  it('has no line round it where it isn’t a rectangle', () => {
    expect(
      mountInApp(FlagImage, { props: { code: 'NP' } })
        .get('img')
        .classes(),
    ).not.toContain('outline-flag-line');
  });

  it('is a piece itself where it is raised, and lies as it is otherwise', () => {
    const raised = mountInApp(FlagImage, { props: { code: 'AR', raised: true } }).get('[data-raised]');
    expect(raised.classes()).toContain('flag-piece');
    expect(raised.find('img').classes()).not.toContain('outline-flag-line');
    expect(
      mountInApp(FlagImage, { props: { code: 'AR' } })
        .find('[data-raised]')
        .exists(),
    ).toBe(false);
  });

  // Only a flag that isn't a rectangle draws its edge from its outline (styles.css, `.flag-piece`).
  it('draws its edge from its outline only where it is not a rectangle', () => {
    const shapedOf = (code: string) =>
      mountInApp(FlagImage, { props: { code, raised: true } })
        .get('[data-raised]')
        .attributes('data-shaped');
    expect(shapedOf('NP')).toBeDefined();
    expect(shapedOf('AR')).toBeUndefined();
  });
});

describe.each([
  ['flags', FlagChoices],
  ['names', NameChoices],
] as const)('%s to choose from', (_what, Choices) => {
  it('answers with the one pressed, and not with one that is spent', async () => {
    const choices = mountInApp(Choices, { props: { options: [option('SE'), option('NO', 'wrong'), option('FI', 'found')] } });
    for (const button of choices.findAll('button')) await button.trigger('click');
    expect(choices.emitted('choose')).toEqual([['SE']]);
    expect(choices.findAll('button').map((button) => (button.element as HTMLButtonElement).disabled)).toEqual([false, true, true]);
  });

  it('answers with the one pointed out too, and marks it', async () => {
    const choices = mountInApp(Choices, { props: { options: [option('SE'), option('NO', 'wrong'), option('DK')], hinted: 'DK' } });
    expect(choices.findAll('button').map((button) => button.find('svg').exists())).toEqual([false, true, true]);
    await choices.findAll('button')[2]!.trigger('click');
    expect(choices.emitted('choose')).toEqual([['DK']]);
  });

  it('marks the right one, and does nothing more once it is answered', async () => {
    const choices = mountInApp(Choices, { props: { options: [option('SE', 'right'), option('NO', 'wrong'), option('DK')], hinted: 'SE' } });
    expect(choices.findAll('button').map((button) => button.attributes('data-state'))).toEqual(['right', 'wrong', 'open']);
    for (const button of choices.findAll('button')) await button.trigger('click');
    expect(choices.emitted('choose')).toBeUndefined();
  });
});

it('a flag to choose is a number to a screen reader until it is answered', () => {
  const spent = [option('NO', 'wrong'), option('FI', 'found')];
  const labels = (options: readonly OptionView[], hinted?: string) =>
    mountInApp(FlagChoices, { props: { options, hinted } })
      .findAll('button')
      .map((button) => button.attributes('aria-label'));
  expect(labels([option('SE'), ...spent, option('DK')], 'DK')).toEqual(['Flag 1', 'Norway, not this one', 'Finland, found', 'Flag 4, this one']);
  expect(labels([option('SE'), ...spent, option('DK', 'right')], 'DK').at(-1)).toBe('Denmark, right');
});

it('a wrong flag sinks and shows whose it was, the others no name', () => {
  const board = mountInApp(FlagChoices, { props: { options: [option('SE'), option('NO', 'wrong'), option('FI', 'found')] } });
  expect(board.findAll('[data-name]').map((name) => name.text())).toEqual(['Norway']);
  expect(board.findAll('button').map((button) => button.classes().includes('done'))).toEqual([false, true, true]);
});

describe('names to choose from on a board', () => {
  afterEach(() => vi.unstubAllGlobals());

  // A small tablet's board has room for two columns of most names, but not of the longest (Bulgarian's "Централноафриканска
  // република"): the names stand two by two only where a sample of two columns, each as wide as the widest name and its badge, fits.
  it('stand two by two only where every name fits on its line in a column', async () => {
    const observed: { element: Element; report: ResizeObserverCallback }[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      vi.fn(function (report: ResizeObserverCallback) {
        return { observe: (element: Element) => observed.push({ element, report }), disconnect() {} };
      }),
    );
    const names = mountInApp(NameChoices, { props: { options: [option('SE'), option('NO', 'wrong'), option('CF'), option('DK')] } });
    const grid = names.get('button').element.parentElement!;
    const two = names.get('[data-two-columns]');
    // The sample has every name and a badge beside each, and is out of sight, of the reader's and of a tap's way.
    expect(two.findAll('span > span:first-child').map((name) => name.text().replaceAll(SOFT_HYPHEN, ''))).toEqual([
      'Sweden',
      'Norway',
      'Central African Republic',
      'Denmark',
    ]);
    expect(two.findAll('svg')).toHaveLength(4);
    expect(two.element.parentElement!.className).toContain('invisible');
    expect(two.element.closest('[aria-hidden="true"]')).not.toBeNull();
    const report = async (element: Element, width: number) => {
      const entry = { contentRect: { width, height: 300 }, borderBoxSize: [{ inlineSize: width, blockSize: 300 }] };
      for (const o of observed.filter((o) => o.element === element)) o.report([entry as unknown as ResizeObserverEntry], {} as ResizeObserver);
      await names.vm.$nextTick();
    };
    // Two columns where the board is wide (its own container query), until measured.
    expect(grid.classList).toContain('@xl:grid-cols-2');
    await report(names.element, 680);
    await report(two.element, 640);
    expect(grid.classList).toContain('@xl:grid-cols-2');
    await report(two.element, 681);
    expect(grid.classList).not.toContain('@xl:grid-cols-2');
    await report(names.element, 900);
    expect(grid.classList).toContain('@xl:grid-cols-2');
  });

  // The names as their styles alone draw them, out of sight, say how high the list wants to be; the one that is seen is fitted to its room.
  it('stand lower where they are taller than their room, and scroll in a box of their own where they still are', async () => {
    const observed: { element: Element; report: ResizeObserverCallback }[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      vi.fn(function (report: ResizeObserverCallback) {
        return { observe: (element: Element) => observed.push({ element, report }), disconnect: vi.fn() };
      }),
    );
    const names = mountInApp(NameChoices, { attach: true, props: { options: [option('SE'), option('NO', 'wrong'), option('CF'), option('DK')] } });
    const sample = names.get('[data-sample]').element;
    const list = names.get('button').element.parentElement!;
    [...sample.children].forEach((name, index) => {
      Object.defineProperty(name, 'offsetTop', { value: index * 68 });
      name.firstElementChild!.getBoundingClientRect = () => ({ height: 22.5 }) as DOMRect;
    });
    const report = async (element: Element, height: number) => {
      const entry = { contentRect: { width: 260, height }, borderBoxSize: [{ inlineSize: 260, blockSize: height }] };
      for (const o of observed.filter((o) => o.element === element)) o.report([entry as unknown as ResizeObserverEntry], {} as ResizeObserver);
      await names.vm.$nextTick();
    };
    names.get('[data-margin]').element.getBoundingClientRect = () => ({ height: 16 }) as DOMRect;
    const button = () => names.get('button').element as HTMLButtonElement;
    const scrolls = () => names.find('[data-scrolls]').exists();
    await report(sample, 260);
    await report(names.element, 260);
    expect([list.getAttribute('style') ?? '', button().getAttribute('style') ?? '', scrolls()]).toEqual(['', '', false]);
    await report(names.element, 221);
    expect([list.style.gap, button().style.minHeight, scrolls()]).toEqual(['12px', '48px', false]);
    // A phone that is turned: the name with the focus is brought into the list's sight, and the one pointed out before it.
    const shown: (string | null)[] = [];
    names.findAll('button').forEach(({ element }) => (element.scrollIntoView = () => void shown.push(element.getAttribute('aria-label'))));
    names.findAll('button')[2]!.element.focus();
    await report(names.element, 150);
    expect(scrolls()).toBe(true);
    expect(shown).toEqual(['Central African Republic']);
    await names.setProps({ hinted: 'DK' });
    await report(names.element, 140);
    expect(shown.slice(1).every((name) => name === 'Denmark')).toBe(true);
    expect(shown.length).toBeGreaterThan(2);
    await report(names.element, 400);
    expect([list.style.gap, button().style.minHeight, scrolls()]).toEqual(['', '', false]);
  });

  // A badge that came would take a name to another line, or its row higher, and move the names under it from under the finger.
  it('keep a badge’s place beside each, so nothing moves when one is marked', async () => {
    const names = mountInApp(NameChoices, { props: { options: [option('SE'), option('NO'), option('DK')] } });
    const places = () => names.findAll('button').map((button) => [...button.element.lastElementChild!.classList].filter((name) => !/^(bg|text)-/.test(name)));
    const sample = names.get('[data-sample]');
    const before = { places: places(), sample: sample.html() };
    expect(before.places[0]).toEqual(expect.arrayContaining(['size-8', 'shrink-0']));
    expect(sample.findAll('svg')).toHaveLength(3);
    await names.setProps({ options: [option('SE', 'right'), option('NO', 'wrong'), option('DK')], hinted: 'DK' });
    expect(names.findAll('button').map((button) => button.attributes('data-state'))).toEqual(['right', 'wrong', 'open']);
    expect({ places: places(), sample: sample.html() }).toEqual(before);
  });

  it('say their country whole, where a narrow column breaks it at a syllable', () => {
    const button = mountInApp(NameChoices, { props: { options: [option('CF')] } }).get('button');
    expect(button.attributes('aria-label')).toBe('Central African Republic');
    expect(button.get('span').classes()).toEqual(expect.arrayContaining(['hyphens-none', '@max-[15rem]:hyphens-manual']));
  });
});

describe('flags to choose from on a board', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stand in the rows the board’s rule gives, three two over one with the third in the middle', async () => {
    let resized: ResizeObserverCallback = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      vi.fn(function (callback: ResizeObserverCallback) {
        resized = callback;
        return { observe: vi.fn(), disconnect: vi.fn() };
      }),
    );
    const board = mountInApp(FlagChoices, { props: { options: [option('SE'), option('NO'), option('DK')] } });
    const grid = board.get('[data-columns]');
    resized([{ contentRect: { width: 600, height: 400 } } as ResizeObserverEntry], {} as ResizeObserver);
    await board.vm.$nextTick();
    expect(grid.attributes('data-columns')).toBe('2');
    const { gap, padding, border } = FLAG_CHOICES;
    expect(grid.attributes('style')).toContain(`gap: ${gap}px; --card-padding: ${padding}px; --card-border: ${border}px; grid-template-columns: repeat(4,`);
    expect(board.findAll('button').map((button) => button.attributes('style'))).toEqual([
      'grid-column: span 2;',
      'grid-column: span 2;',
      'grid-column: 2 / span 2;',
    ]);
    resized([{ contentRect: { width: 900, height: 250 } } as ResizeObserverEntry], {} as ResizeObserver);
    await board.vm.$nextTick();
    expect(grid.attributes('data-columns')).toBe('3');
    expect(board.findAll('button').at(-1)!.attributes('style')).toContain('grid-column: span 2;');
  });
});

describe('blank flags to choose a shape from', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stand as flags to choose from do, each card in the flag’s proportions', async () => {
    let resized: ResizeObserverCallback = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      vi.fn(function (callback: ResizeObserverCallback) {
        resized = callback;
        return { observe: vi.fn(), disconnect: vi.fn() };
      }),
    );
    const layouts = (['horizontal', 'vertical', 'cross'] as const).map((kind) => ({ kind, shapes: [], state: 'open' as const, active: true }));
    const board = mountInApp(PaintLayouts, { props: { layouts, size: [20, 10] as const } });
    resized([{ contentRect: { width: 600, height: 400 } } as ResizeObserverEntry], {} as ResizeObserver);
    await board.vm.$nextTick();
    const style = board.get('[data-columns]').attributes('style') ?? '';
    expect(board.get('[data-columns]').attributes('data-columns')).toBe('2');
    const [, half, row] = /repeat\(4, ([\d.]+)px\); grid-auto-rows: (\d+)px/.exec(style)!;
    expect((2 * Number(half) + FLAG_CHOICES.gap) / Number(row)).toBeCloseTo(2, 1);
    expect(board.findAll('button').map((button) => button.attributes('style'))).toEqual([
      'grid-column: span 2;',
      'grid-column: span 2;',
      'grid-column: 2 / span 2;',
    ]);
  });
});

describe('a written answer', () => {
  it('is sent trimmed, and the field is ready for another', async () => {
    const typed = mountInApp(TypedAnswer);
    const input = typed.get('input');
    await input.setValue('  Norway ');
    await typed.get('form').trigger('submit');
    await typed.get('form').trigger('submit');
    expect(typed.emitted('answer')).toEqual([['Norway']]);
    expect((input.element as HTMLInputElement).value).toBe('');
  });

  it('gets no help from the browser', () => {
    expect(mountInApp(TypedAnswer).get('input').attributes()).toMatchObject({ autocomplete: 'off', autocorrect: 'off', spellcheck: 'false' });
  });

  it('is shown back when it wasn’t right, and the name can be pressed once it is pointed out', async () => {
    const typed = mountInApp(TypedAnswer, { props: { missed: 'Norwya' } });
    expect(typed.get('p').text()).toBe('Not “Norwya”. Try again.');
    expect(typed.text()).not.toContain('Norway');
    await typed.setProps({ hinted: 'NO' });
    await typed.get('button[type="button"]').trigger('click');
    expect(typed.emitted('answer')).toEqual([['Norway']]);
  });

  it('goes on from a right one, in the same field', async () => {
    const typed = mountInApp(TypedAnswer);
    const { element } = typed.get('input');
    await typed.setProps({ right: 'NO' });
    expect(typed.get('p').text()).toBe('Norway');
    expect(typed.get('button').text()).toBe('Next');
    await typed.get('form').trigger('submit');
    expect(typed.emitted()).toMatchObject({ next: [[]] });
    expect(typed.emitted('answer')).toBeUndefined();
    expect(typed.get('input').element).toBe(element);
  });

  it.each([
    ['a real keyboard', true],
    ['a touch screen', false],
  ])('has the focus at once with %s: %s', (_device, hasKeyboard) => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: hasKeyboard } as MediaQueryList);
    const typed = mountInApp(TypedAnswer, { attach: true });
    expect(document.activeElement === typed.get('input').element).toBe(hasKeyboard);
    typed.unmount();
    vi.restoreAllMocks();
  });

  it('shares its row with the button, which keeps its word and goes under the field where they can’t fit side by side', () => {
    const typed = mountInApp(TypedAnswer);
    const row = typed.get('input').element.parentElement!;
    expect(row.classList).toContain('flex-wrap');
    // The field takes the room left; it never holds the button off the screen.
    expect(typed.get('input').classes()).toEqual(expect.arrayContaining(['min-w-0', 'grow-999', 'basis-44']));
    const button = typed.get('button[type="submit"]');
    expect(button.classes()).toEqual(expect.arrayContaining(['min-h-target', 'grow']));
    expect(button.classes().some((name) => name.startsWith('shrink') || name === 'min-w-0' || name.startsWith('truncate'))).toBe(false);
    expect(button.text()).toBe('Answer');
  });

  it('ends a placeholder or a name too long for the field in “…”, never in a letter cut in half', () => {
    // A large system font on a narrow phone: “Write the name” is wider than the field.
    expect(mountInApp(TypedAnswer).get('input').classes()).toContain('text-ellipsis');
  });

  it('keeps the focus in the field when a button is pressed', () => {
    const press = new MouseEvent('mousedown', { cancelable: true, bubbles: true });
    mountInApp(TypedAnswer).get('button').element.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
  });
});

it('the question is said again at a press, its flag named by nothing', async () => {
  const bar = mountInApp(QuestionBar, { props: { words: sameWords('Which country is this?'), flag: 'SE' } });
  await bar.trigger('click');
  expect(bar.emitted('say')).toHaveLength(1);
  expect(bar.html()).not.toContain('Sweden');
  expect(bar.get('img').attributes('alt')).toBe('A flag');
});

it('writes a long name breakable at its syllables, and gives it whole to a screen reader', () => {
  const words = { shown: 'Kan du hitta Central\u00ADafri\u00ADkanska repu\u00ADbliken?', heard: 'Kan du hitta Centralafrikanska republiken?' };
  const bar = mountInApp(QuestionBar, { props: { words, flag: null } });
  expect(bar.get('[data-question]').text()).toBe(words.shown);
  expect(bar.attributes('aria-label')).toBe('Kan du hitta Centralafrikanska republiken? Say it again');
});

it('holds the question alone, in the room of two lines, so the board under it stands still', () => {
  const bar = mountInApp(QuestionBar, { props: { words: sameWords('Vilken flagga har Finland?'), flag: 'FI' } });
  // At the normal font: the classes with no variant.
  const placeOf = (selector: string) =>
    bar
      .get(selector)
      .classes()
      .filter((name) => /^(row|col)-(start|span)-/.test(name));
  // The question holds two of its own lines, one line or two; the icon and the flag stand beside it, all on one row, centered in it.
  expect(bar.get('[data-question]').classes()).toEqual(expect.arrayContaining(['text-question', 'min-h-[2lh]', 'text-balance']));
  expect(placeOf('[data-say]')).toEqual(['col-start-1', 'row-start-1']);
  expect(placeOf('[data-question]')).toEqual(['col-start-2', 'row-start-1']);
  expect(placeOf('[data-flag]')).toEqual(['col-start-3', 'row-start-1']);
  expect(bar.classes()).toContain('items-center');
  expect(bar.findAll('[class*=" row-start-2"], [class^="row-start-2"]')).toHaveLength(0);
  // The bar itself has no height of its own: its lines and padding make it, and nothing else may set one.
  expect(bar.classes().filter((name) => name.startsWith('min-h') || name.startsWith('h-'))).toEqual([]);
  expect(bar.attributes('aria-label')).toBe('Vilken flagga har Finland? Say it again');
});

describe('a question at a large system font', () => {
  const NARROW = '@max-cramped-question:';
  const bar = (flag: string | null) => mountInApp(QuestionBar, { props: { words: sameWords('Kan du hitta Centralafrikanska republiken?'), flag } });
  const narrowOf = (wrapper: ReturnType<typeof bar>, selector: string) =>
    wrapper
      .get(selector)
      .classes()
      .filter((name) => name.startsWith(NARROW))
      .map((name) => name.slice(NARROW.length));

  it('is shown whole: its long words break, and nothing cuts it short', () => {
    const question = bar('CF').get('[data-question]');
    // Every letter inside the bar: a word wider than the bar breaks, at a hyphen where the language has one (the page's lang).
    expect(question.classes()).toContain('wrap-anywhere');
    expect(question.classes()).toContain(`${NARROW}hyphens-auto`);
    // It is the question: an ellipsis or a clamp would hide the country asked for.
    expect(question.classes().filter((name) => /truncate|ellipsis|line-clamp|overflow-hidden|whitespace-nowrap|text-nowrap/.test(name))).toEqual([]);
  });

  it('measures the bar by its own font, so the normal font on the narrowest phone keeps the row as it is', () => {
    const wrapper = bar('CF');
    expect(wrapper.classes()).toContain('@container');
    // The bar measured in rem (`--container-cramped-question`, test/styles.test.ts): its own font's size, not the screen's.
    const variants = wrapper.findAll('*').flatMap((element) => element.classes().filter((name) => name.startsWith('@max-')));
    expect(new Set(variants.map((name) => name.slice(0, name.indexOf(':') + 1)))).toEqual(new Set([NARROW]));
  });

  it.each([
    ['with a flag', 'CF'],
    ['without one', null],
  ])('puts the speaker, and the flag, on the top row and the question under them across the bar, %s', (_case, flag) => {
    const wrapper = bar(flag);
    expect(narrowOf(wrapper, '[data-question]')).toEqual(expect.arrayContaining(['col-span-full', 'col-start-1', 'row-start-2']));
    // The speaker is a finger's size there, and no smaller than on the question's row: a larger font never draws it smaller.
    expect(narrowOf(wrapper, '[data-say]')).toEqual(['min-h-target', 'min-w-target']);
    expect(wrapper.get('[data-say]').classes()).toContain('size-12');
    if (flag !== null) expect(narrowOf(wrapper, '[data-flag]')).toEqual(['col-start-2', 'justify-self-end']);
    // The rows have a gap between them.
    expect(wrapper.classes()).toContain('gap-3');
  });
});

describe('a reply to a tap', () => {
  const reply = (text: string, { id = 1, isFading = false } = {}) => ({ id, text, isFading });

  it('is written in the place it is given, without taking a tap or being read twice, and holds no time of its own', async () => {
    const toast = mountInApp(ReplyToast, { props: { reply: null } });
    expect(toast.find('[data-reply]').exists()).toBe(false);
    await toast.setProps({ reply: reply('That’s Norway.') });
    expect(toast.get('[data-reply]').text()).toBe('That’s Norway.');
    expect(toast.classes()).toEqual(expect.arrayContaining(['pointer-events-none', 'absolute']));
    expect(toast.attributes('aria-hidden')).toBe('true');
    expect(toast.device.timer.isIdle).toBe(true);
  });

  it('fades as long as the reply takes to fade, and a new one stands at once in its own element', async () => {
    const toast = mountInApp(ReplyToast, { props: { reply: reply('That’s Norway.') } });
    const first = toast.get('[data-reply]');
    expect(first.classes()).not.toContain('opacity-0');
    await toast.setProps({ reply: reply('That’s Norway.', { isFading: true }) });
    expect(toast.get('[data-reply]').classes()).toContain('opacity-0');
    expect((toast.get('[data-reply]').element as HTMLElement).style.transitionDuration).toBe(`${FADE_MS}ms`);
    await toast.setProps({ reply: reply('That’s Norway.', { id: 2 }) });
    expect(toast.get('[data-reply]').classes()).not.toContain('opacity-0');
    expect(toast.get('[data-reply]').element).not.toBe(first.element);
  });

  it('wraps a long name within the room it is given, and lets taps through', () => {
    const toast = mountInApp(ReplyToast, { props: { reply: reply('That’s Saint Vincent and the Grenadines.') } });
    expect(toast.classes()).toEqual(expect.arrayContaining(['pointer-events-none', 'absolute']));
    expect(toast.get('[data-reply]').classes()).toEqual(expect.arrayContaining(['max-w-full', 'text-bar', 'text-balance']));
  });
});

it('progress fills a segment for each question answered', () => {
  const progress = mountInApp(RoundProgress, { props: { done: 2, total: 5 } });
  expect(progress.attributes('aria-label')).toBe('2 of 5 done');
  expect(progress.findAll('span').map((segment) => segment.classes().includes('bg-select'))).toEqual([true, true, false, false, false]);
});

describe('a trip’s ticket', () => {
  const words = sameWords('Where do we fly now?');
  const places = (flags: readonly (string | null)[]) =>
    flags.map((flag, index) => ({ flag, state: index === 0 ? ('reached' as const) : index === 1 ? ('next' as const) : ('ahead' as const) }));

  it('hides the flags it is turned over, by their numbers, and marks the next place', () => {
    const bar = mountInApp(TicketBar, { props: { words, ticket: { isUp: false, places: places(['SE', null, null]) } } });
    expect(bar.findAllComponents(FlagImage).map((flag) => flag.props('code'))).toEqual(['SE']);
    expect(bar.findAll('[data-place]').map((place) => place.text())).toEqual(['', '2', '3']);
    expect(bar.findAll('[data-place]:has(.ring-select-ledge)').map((place) => place.attributes('data-place'))).toEqual(['next']);
    expect(bar.html()).not.toContain('NO');
    expect(bar.attributes('aria-label')).toBe('Where do we fly now? Turn the ticket over');
  });

  it('shows them in order while it is up, names none, and is turned at a press', async () => {
    const bar = mountInApp(TicketBar, { props: { words, ticket: { isUp: true, places: places(['SE', 'NO', 'DK']) } } });
    expect(bar.findAll('img').map((image) => image.attributes('alt'))).toEqual(['A flag', 'A flag', 'A flag']);
    expect(bar.find('.ring-select-ledge').exists()).toBe(false);
    await bar.trigger('click');
    expect(bar.emitted('say')).toHaveLength(1);
  });
});

it('progress is one bar when there are too many questions to tell segments apart', () => {
  const progress = mountInApp(RoundProgress, { props: { done: 49, total: 196 } });
  expect(progress.findAll('span')).toHaveLength(1);
  expect(progress.get('span').attributes('style')).toContain('width: 25%');
  expect(progress.get('span').classes()).toContain('border-select-ledge');
  expect(
    mountInApp(RoundProgress, { props: { done: 0, total: 196 } })
      .get('span')
      .classes(),
  ).toContain('hidden');
});

describe('pairs', () => {
  const cards: readonly CardView[] = [
    { code: 'SE', face: 'flag', state: 'down' },
    { code: 'NO', face: 'flag', state: 'up' },
    { code: 'FI', face: 'name', state: 'up' },
    { code: 'DK', face: 'flag', state: 'matched' },
  ];
  const dealt = ['SE', 'NO', 'FI', 'DK'];

  it('turn a card that is down, and no other', async () => {
    const board = mountInApp(PairsBoard, { props: { cards, dealt } });
    for (const button of board.findAll('button')) await button.trigger('click');
    expect(board.emitted('turn')).toEqual([[0]]);
  });

  it('name a card once it is up', () => {
    const buttons = mountInApp(PairsBoard, { props: { cards, dealt } }).findAll('button');
    expect(buttons.map((button) => button.attributes('aria-label'))).toEqual(['Card 1', 'Norway', 'Finland', 'Denmark, found']);
    expect(buttons[2]!.text()).toBe('Finland');
  });

  describe('on a board that is measured', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('make room for the names the level can deal, and no other', async () => {
      let resized: ResizeObserverCallback = () => {};
      vi.stubGlobal(
        'ResizeObserver',
        vi.fn(function (callback: ResizeObserverCallback) {
          resized = callback;
          return { observe: vi.fn(), disconnect: vi.fn() };
        }),
      );
      const measured: string[] = [];
      const context = { font: '', measureText: (text: string) => (measured.push(text), { width: text.length * 10 }) };
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
      const board = mountInApp(PairsBoard, { props: { cards, dealt: ['FI', 'CF'] } });
      resized([{ contentRect: { width: 400, height: 300 } } as ResizeObserverEntry], {} as ResizeObserver);
      await board.vm.$nextTick();
      vi.restoreAllMocks();
      expect(measured.join(' ')).toContain('Central');
      for (const other of ['Sweden', 'Norway', 'Denmark']) expect(measured.join(' ')).not.toContain(other);
    });

    it('deal cards of one size in whole pixels, in the rows and columns that make them largest', async () => {
      let resized: ResizeObserverCallback = () => {};
      vi.stubGlobal(
        'ResizeObserver',
        vi.fn(function (callback: ResizeObserverCallback) {
          resized = callback;
          return { observe: vi.fn(), disconnect: vi.fn() };
        }),
      );
      const board = mountInApp(PairsBoard, { props: { cards, dealt } });
      const grid = board.get('[data-columns]');
      expect(grid.attributes('style')).toContain('minmax(0, 1fr)');
      resized([{ contentRect: { width: 400, height: 300 } } as ResizeObserverEntry], {} as ResizeObserver);
      await board.vm.$nextTick();
      expect(grid.attributes('data-columns')).toBe('2');
      expect(grid.attributes('style')).toMatch(/grid-template-columns: repeat\(4, [\d.]+px\); grid-auto-rows: \d+px/);
      expect(grid.attributes('style')).toContain(`gap: ${PAIRS.gap}px; --card-padding: ${PAIRS.padding}px; --card-border: ${PAIRS.border}px`);
      expect(board.findAll('button').every((card) => card.classes('playing-card'))).toBe(true);
    });
  });

  it('put nothing in the page that tells what a card that is down shows', () => {
    const page = mountInApp(PairsBoard, { props: { cards: [cards[0]!], dealt } });
    expect(page.find('img').exists()).toBe(false);
    for (const secret of ['Sweden', '"SE"', catalog.flagUrl('SE')]) expect(page.html()).not.toContain(secret);
  });
});

describe('a round’s end', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the flags found, each saying its name', async () => {
    const end = mountInApp(FoundFlags, { props: { codes: ['SE', 'NO'], score: null } });
    expect(end.text()).toContain('Well done!');
    expect(end.findAll('li').map((item) => item.text())).toEqual(['Sweden', 'Norway']);
    expect(end.get('[data-confetti]').attributes('aria-hidden')).toBe('true');
    // Not in a phone held sideways, where the mascot stands alone in a narrow column and the confetti would hide it.
    expect(end.get('[data-confetti]').element.parentElement!.classList).toContain('short:hidden');
    await end.findAll('li button')[1]!.trigger('click');
    expect(end.device.speaker.said).toEqual(['Norway']);
  });

  it('bursts its confetti once as it opens, the same whatever the score, and never over what is pressed', () => {
    const confetti = (score: string | null) => mountInApp(FoundFlags, { props: { codes: ['SE'], score } }).get('[data-confetti]');
    const bits = confetti(null).findAll('[data-origin] > span');
    expect(bits.length).toBeGreaterThanOrEqual(36);
    // Every bit is thrown and falls: none comes to rest.
    for (const bit of bits) {
      expect(bit.classes().filter((name) => name.startsWith('animate-'))).toEqual(['animate-confetti-burst']);
      expect(Number.parseInt(bit.attributes('style')!.match(/animation-delay: (\d+)ms/)![1]!)).toBeLessThanOrEqual(240);
    }
    // Strips, dots and squares in several colors, out to both sides of the window.
    expect(new Set(bits.map((bit) => bit.classes().find((name) => name.startsWith('bg-')))).size).toBeGreaterThanOrEqual(6);
    const shape = (bit: (typeof bits)[number]) =>
      bit.classes('rounded-full') ? 'dot' : bit.classes().some((name) => name.startsWith('h-')) ? 'strip' : 'square';
    expect(new Set(bits.map(shape))).toEqual(new Set(['dot', 'strip', 'square']));
    const across = bits.map((bit) => Number.parseFloat(bit.attributes('style')!.match(/--dx: (-?[\d.]+)vw/)![1]!));
    expect(Math.min(...across)).toBeLessThan(-40);
    expect(Math.max(...across)).toBeGreaterThan(40);
    expect(confetti('1 of 10 right').html()).toBe(confetti(null).html());
    // Fixed to the window, so the screen's scrolling column clips none of it, and over the card without taking a press.
    expect(confetti(null).classes()).toEqual(expect.arrayContaining(['pointer-events-none', 'fixed', 'inset-x-0']));
    expect(confetti(null).classes()).not.toContain('overflow-hidden');
  });

  // Nothing is left on the screen: not a bit lying still where the burst has been.
  it('takes its confetti out once the last bit has fallen', async () => {
    const end = mountInApp(FoundFlags, { props: { codes: ['SE'], score: null } });
    const bits = end.findAll('[data-confetti] [data-origin] > span');
    for (const bit of bits.slice(1)) await bit.trigger('animationend');
    expect(end.find('[data-confetti]').exists()).toBe(true);
    await bits[0]!.trigger('animationend');
    expect(end.find('[data-confetti]').exists()).toBe(false);
  });

  it('has no confetti with reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));
    expect(
      mountInApp(FoundFlags, { props: { codes: ['SE'], score: null } })
        .find('[data-confetti]')
        .exists(),
    ).toBe(false);
  });

  it('leads to another round, where the focus is, and home', async () => {
    const end = mountInApp(FoundFlags, { props: { codes: ['SE'], score: '1 of 2' }, on: device({ hash: '#/play/pairs/world' }), attach: true });
    expect(end.text()).toContain('1 of 2');
    const [again, home] = end.findAll('button').slice(-2);
    expect([again!.text(), home!.text()]).toEqual(['Play again', 'Home']);
    expect(document.activeElement).toBe(again!.element);
    await again!.trigger('click');
    expect(end.emitted('again')).toHaveLength(1);
    await home!.trigger('click');
    expect(end.device.navigation.route.value).toEqual({ name: 'home' });
    end.unmount();
  });
});

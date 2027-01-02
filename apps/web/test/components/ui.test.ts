import { Volume2 } from '@lucide/vue';
import { describe, expect, it, vi } from 'vitest';
import ChoiceCard from '../../src/presentation/components/ui/ChoiceCard.vue';
import type { Tint } from '../../src/presentation/components/ui/tints';
import IconButton from '../../src/presentation/components/ui/IconButton.vue';
import Mascot from '../../src/presentation/components/ui/Mascot.vue';
import SegmentedChoice from '../../src/presentation/components/ui/SegmentedChoice.vue';
import SelectChoice from '../../src/presentation/components/ui/SelectChoice.vue';
import Sheet from '../../src/presentation/components/ui/Sheet.vue';
import TopBar from '../../src/presentation/components/ui/TopBar.vue';
import UiButton from '../../src/presentation/components/ui/UiButton.vue';
import { chooseRadio, device, mountInApp } from '../support/app';

describe('a button', () => {
  it('shows its words and icon, and is off when disabled', () => {
    const button = mountInApp(UiButton, { props: { icon: Volume2, disabled: true, type: 'submit' }, slots: { default: 'Try it' } });
    expect(button.text()).toBe('Try it');
    expect(button.find('svg').attributes('aria-hidden')).toBe('true');
    expect(button.attributes()).toMatchObject({ type: 'submit', disabled: '' });
  });

  it('that is busy says it is off, but can keep the focus', async () => {
    const button = mountInApp(UiButton, { slots: { default: 'Try it' } });
    expect(button.attributes('aria-disabled')).toBeUndefined();
    await button.setProps({ busy: true });
    expect(button.attributes('aria-disabled')).toBe('true');
    expect(button.attributes('disabled')).toBeUndefined();
  });

  it('as a link is no piece but underlined words, a small icon before them, as tall a target as the others', () => {
    const link = mountInApp(UiButton, { props: { kind: 'link', icon: Volume2 }, slots: { default: 'Where it comes from' } });
    expect(link.classes()).toContain('min-h-target');
    expect(link.classes().filter((name) => /^(press-|piece)/.test(name))).toEqual([]);
    // Underlined, so it is told for a link by more than its color.
    expect(link.get('span').classes()).toEqual(expect.arrayContaining(['underline', 'decoration-2']));
    expect(link.get('svg').attributes('width')).toBe('20');
    const action = mountInApp(UiButton, { props: { kind: 'quiet', icon: Volume2 }, slots: { default: 'Try it' } });
    expect(action.classes()).toEqual(expect.arrayContaining(['press-action', 'min-h-target']));
    expect(action.get('span').classes()).not.toContain('underline');
    expect(action.get('svg').attributes('width')).toBe('24');
  });

  it('with an icon alone has a name, and says whether it is on when it is a switch', async () => {
    const button = mountInApp(IconButton, { props: { icon: Volume2, label: 'Voice' } });
    expect(button.attributes('aria-label')).toBe('Voice');
    expect(button.attributes('aria-pressed')).toBeUndefined();
    await button.setProps({ pressed: false });
    expect(button.attributes('aria-pressed')).toBe('false');
  });
});

describe('a choice card', () => {
  it('is named by its label, the picture left out', () => {
    const card = mountInApp(ChoiceCard, { props: { label: 'Find pairs' }, slots: { default: '<svg />' } });
    expect(card.text()).toBe('Find pairs');
    expect(card.find('svg').element.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(card.attributes('aria-pressed')).toBeUndefined();
  });

  it('lays its picture on its game’s color, or on the plain fill', () => {
    const picture = (tint?: Tint) =>
      mountInApp(ChoiceCard, { props: { label: 'Paint', tint }, slots: { default: '<svg />' } }).get('svg').element.parentElement!;
    expect(picture('grape').classList).toContain('bg-tint-grape');
    expect(picture().classList).toContain('bg-fill');
  });

  it('alone, has a picture by its word for a child who can’t read it, which a screen reader passes over', () => {
    const card = mountInApp(ChoiceCard, { props: { label: 'Play', alone: true, icon: Volume2 } });
    expect(card.get('svg').attributes()).toMatchObject({ 'aria-hidden': 'true', width: '32' });
    expect(card.text()).toBe('Play');
  });

  it('draws a name smaller on a narrow card, where it breaks a word only as the last resort', () => {
    const name = mountInApp(ChoiceCard, { props: { label: 'Western Europe' } })
      .findAll('span')
      .at(-1)!;
    expect(name.element.parentElement!.classList).toContain('@container');
    expect(name.classes()).toEqual(expect.arrayContaining(['@max-cramped-name:text-cramped-name', 'wrap-anywhere']));
  });
});

it('a segmented choice is a named set of radio buttons', async () => {
  const options = [
    { value: 'on', label: 'On' },
    { value: 'off', label: 'Off' },
  ];
  const choice = mountInApp(SegmentedChoice, { props: { label: 'Voice', options, modelValue: 'on' } });
  expect(choice.get('legend').text()).toBe('Voice');
  const [on, off] = choice.findAll('input');
  expect((on!.element as HTMLInputElement).checked).toBe(true);
  await off!.setValue();
  expect(choice.emitted('update:modelValue')).toEqual([['off']]);
  expect(choice.find('svg').exists()).toBe(false);
});

it('a segmented choice by pictures shows each one, may leave its name to a screen reader, and tells every press', async () => {
  const options = [
    { value: 'easy', label: 'Easy', icon: Volume2 },
    { value: 'hard', label: 'Hard', icon: Volume2 },
  ];
  const choice = mountInApp(SegmentedChoice, { props: { label: 'Choose a level', labelHidden: true, options, modelValue: 'easy' } });
  expect(choice.get('legend').classes()).toContain('sr-only');
  expect(choice.findAll('label svg')).toHaveLength(2);
  const [easy, hard] = choice.findAll('input');
  await easy!.trigger('click');
  await hard!.setValue();
  expect(choice.emitted('pick')).toEqual([['easy'], ['hard']]);
});

it('a segmented choice at a large system font shares its track by the words, which break rather than push the last one off it', () => {
  const options = ['a', 'b', 'c'].map((value) => ({ value, label: value.toUpperCase() }));
  const choice = (stacked: boolean) => mountInApp(SegmentedChoice, { props: { label: 'Where', options, modelValue: 'c', stacked } });
  expect(choice(false).get('fieldset').classes()).toContain('@container');
  const cramped = ['min-w-0', 'flex-auto', 'text-cramped-option', 'wrap-anywhere'].map((name) => `@max-cramped-options:${name}`);
  for (const option of choice(false).findAll('label')) expect(option.classes()).toEqual(expect.arrayContaining(cramped));
  expect(choice(false).get('fieldset > div').classes()).toContain('@max-cramped-options:flex-wrap');
  expect(choice(true).get('label').classes()).not.toContain('@max-cramped-options:flex-auto');
});

it('a segmented choice keeps the room each word takes when bold, so that none moves as another is picked', () => {
  const options = ['Easy', 'Hard'].map((label) => ({ value: label, label }));
  const choice = mountInApp(SegmentedChoice, { props: { label: 'Level', options, modelValue: 'Easy' } });
  expect(choice.findAll('.word').map((word) => word.attributes('data-word'))).toEqual(['Easy', 'Hard']);
});

it('a stacked segmented choice lists its options one under another, the chosen one to be focused first', () => {
  const options = ['a', 'b', 'c'].map((value) => ({ value, label: value.toUpperCase() }));
  const choice = mountInApp(SegmentedChoice, { props: { label: 'Where', options, modelValue: 'c', stacked: true } });
  expect(choice.get('fieldset > div').classes()).toContain('flex-col');
  expect(choice.findAll('input').map((input) => input.attributes('autofocus') !== undefined)).toEqual([false, false, true]);
  // A choice side by side is all in view, and leaves the focus where it is.
  const beside = mountInApp(SegmentedChoice, { props: { label: 'Where', options, modelValue: 'c' } });
  expect(beside.find('input[autofocus]').exists()).toBe(false);
});

// The chosen option is a piece raised on its ledge (styles.css's --piece-depth): with the ledge counted, its room is even all round,
// under a mouse too (`segments`, held in test/styles.test.ts).
it('a segmented choice leaves the chosen option as much room under its ledge as over it and at its sides', () => {
  const options = ['a', 'b', 'c'].map((value) => ({ value, label: value.toUpperCase() }));
  const track = (stacked: boolean) => mountInApp(SegmentedChoice, { props: { label: 'Where', options, modelValue: 'b', stacked } }).get('fieldset > div');
  for (const stacked of [false, true]) {
    expect(track(stacked).classes()).toEqual(expect.arrayContaining(['segments', 'piece', 'p-1.5', 'pb-[calc(0.375rem+var(--piece-depth))]']));
    expect(track(stacked).get('label:has(input:checked)').classes()).toEqual(expect.arrayContaining(['piece', 'piece-select']));
  }
  // One under another, the gap under the chosen one holds its ledge as well.
  expect(track(true).classes()).toContain('gap-[calc(0.25rem+var(--piece-depth))]');
  expect(track(false).classes()).toContain('gap-1');
});

it('a stacked segmented choice moves with the arrow keys, and picks only at a press, Enter or Space', async () => {
  const options = ['a', 'b', 'c'].map((value) => ({ value, label: value.toUpperCase() }));
  const choice = mountInApp(SegmentedChoice, { props: { labelledby: 'title', options, modelValue: 'a', stacked: true } });
  expect(choice.get('fieldset').attributes('aria-labelledby')).toBe('title');
  expect(choice.find('legend').exists()).toBe(false);
  const [, b, c] = choice.findAll('input');
  // What a browser does at an arrow key: it checks the next one, with a click of no presses, and changes.
  await chooseRadio(b!, 0);
  expect(choice.emitted('update:modelValue')).toEqual([['b']]);
  expect(choice.emitted('pick')).toBeUndefined();
  await b!.trigger('keydown', { key: 'Enter' });
  await b!.trigger('keydown', { key: ' ' });
  await chooseRadio(c!);
  expect(choice.emitted('pick')).toEqual([['b'], ['b'], ['c']]);
});

describe('the top bar', () => {
  it('goes back, and tells a screen reader which screen opened', async () => {
    const on = device({ hash: '#/settings' });
    const bar = mountInApp(TopBar, { props: { title: 'Settings' }, on, attach: true });
    expect(document.activeElement).toBe(bar.get('h1').element);
    await bar.get('button[aria-label="Back"]').trigger('click');
    expect(on.navigation.route.value).toEqual({ name: 'home' });
    bar.unmount();
  });

  it('has no way back at home', () => {
    expect(
      mountInApp(TopBar, { props: { title: 'Flagmingo', home: true } })
        .find('button')
        .exists(),
    ).toBe(false);
  });

  it('puts its start before the title at home, and only there, where the way back is', () => {
    const slots = { start: '<img data-start alt="" />' };
    const home = mountInApp(TopBar, { props: { title: 'Flagmingo', home: true }, slots });
    expect(home.get('header').element.firstElementChild?.querySelector('[data-start]')).not.toBeNull();
    expect(
      mountInApp(TopBar, { props: { title: 'Settings' }, slots })
        .find('[data-start]')
        .exists(),
    ).toBe(false);
  });

  // At the largest font on a 360 px phone the name and the mascot together were wider than the bar, and the name ran under Settings.
  it('gives its title the room where the bar is cramped: the start goes and a word too wide breaks', () => {
    const slots = { start: '<img data-start alt="" />' };
    const home = mountInApp(TopBar, { props: { title: 'Flagmingo', home: true }, slots });
    expect(home.get('header').classes()).toContain('@container');
    expect(home.get('[data-start]').element.parentElement!.className).toContain('@max-cramped:hidden');
    expect(home.get('h1').classes()).toEqual(expect.arrayContaining(['wrap-anywhere', '@max-cramped:hyphens-auto']));
    expect(mountInApp(TopBar, { props: { title: 'Flagmingo', home: true } }).get('header').element.firstElementChild?.tagName).toBe('H1');
  });

  it('shows a title broken at its soft hyphen and says it whole', () => {
    const broken = mountInApp(TopBar, { props: { title: 'Flag\u00ADmingo', home: true } }).get('h1');
    expect(broken.text()).toBe('Flag\u00ADmingo');
    expect(broken.attributes('aria-label')).toBe('Flagmingo');
    expect(
      mountInApp(TopBar, { props: { title: 'Settings' } })
        .get('h1')
        .attributes('aria-label'),
    ).toBeUndefined();
  });
});

describe('the mascot', () => {
  const picture = (pose: 'standing' | 'happy') => mountInApp(Mascot, { props: { pose } }).get('img');

  it.each(['standing', 'happy'] as const)('%s is a picture a screen reader passes over, which takes no tap', (pose) => {
    const mascot = picture(pose);
    expect(mascot.attributes()).toMatchObject({ alt: '', draggable: 'false', 'data-mascot': pose });
    expect(mascot.attributes('src')).toMatch(new RegExp(`mascot-${pose}`));
    expect(mascot.classes()).toContain('pointer-events-none');
  });

  it('hops at a round’s end alone, inside the room it keeps above itself, and keeps its size in pixels at a large font', () => {
    const happy = mountInApp(Mascot, { props: { pose: 'happy' } });
    expect(happy.get('img').classes()).toContain('animate-hop');
    expect(happy.classes()).toEqual(expect.arrayContaining(['pt-hop', 'short:pt-hop-short', 'roomy:pt-hop-roomy']));
    expect(picture('standing').classes()).not.toContain('animate-hop');
    expect(picture('standing').classes()).toContain('h-mascot');
  });

  // Its box and size match its file's (test/styles.test.ts reads the files).
  it.each([
    ['standing', 'mascot'],
    ['happy', 'mascot-happy'],
  ] as const)('%s takes its size from its token', (pose, token) => {
    expect(picture(pose).classes()).toContain(`h-${token}`);
  });

  it('jumps larger where there is room, and smaller in a phone held sideways', () => {
    expect(picture('happy').classes()).toEqual(expect.arrayContaining(['short:h-mascot-happy-short', 'roomy:h-mascot-happy-roomy']));
  });
});

describe('a picker', () => {
  it('is the device’s own list, named by its label, each option in its language', async () => {
    const options = [
      { value: 'de', label: 'Deutsch', lang: 'de' },
      { value: 'el', label: 'Ελληνικά', lang: 'el' },
    ];
    const picker = mountInApp(SelectChoice, { props: { label: 'Language', options, modelValue: 'de' } });
    const select = picker.get('select');
    expect(picker.get(`label[for="${select.attributes('id')}"]`).text()).toBe('Language');
    expect(picker.findAll('option').map((option) => [option.text(), option.attributes('lang')])).toEqual([
      ['Deutsch', 'de'],
      ['Ελληνικά', 'el'],
    ]);
    expect((select.element as HTMLSelectElement).value).toBe('de');
    expect(picker.get('svg').attributes('aria-hidden')).toBe('true');
    // A white piece, as a choice's track is: on a tray, the tray's shade (`.piece` reads it).
    expect(select.classes()).toContain('piece');
    await select.setValue('el');
    expect(picker.emitted('update:modelValue')).toEqual([['el']]);
    expect(select.attributes('aria-describedby')).toBeUndefined();
    await picker.setProps({ describedby: 'note' });
    expect(select.attributes('aria-describedby')).toBe('note');
  });
});

describe('a sheet', () => {
  const open = () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const on = device();
    const sheet = mountInApp(Sheet, { props: { title: 'About' }, slots: { default: '<p>Words</p>' }, on, attach: true });
    expect(showModal).toHaveBeenCalled();
    return { sheet, on };
  };

  it('is named by its title', () => {
    const { sheet } = open();
    expect(document.getElementById(sheet.get('dialog').attributes('aria-labelledby')!)?.textContent).toBe('About');
    sheet.unmount();
  });

  it.each([
    ['the cross', (sheet: ReturnType<typeof open>['sheet']) => sheet.get('button').trigger('click')],
    ['a press outside', (sheet: ReturnType<typeof open>['sheet']) => sheet.get('dialog').trigger('click')],
    ['Escape', (sheet: ReturnType<typeof open>['sheet']) => sheet.get('dialog').trigger('cancel')],
  ])('closes at %s', async (_what, close) => {
    const { sheet } = open();
    await sheet.get('p').trigger('click');
    expect(sheet.emitted('close')).toBeUndefined();
    await close(sheet);
    expect(sheet.emitted('close')).toHaveLength(1);
    sheet.unmount();
  });

  it('closes at the device’s Back, and leaves the screen open', () => {
    const { sheet, on } = open();
    on.window.back();
    expect(sheet.emitted('close')).toHaveLength(1);
    sheet.unmount();
  });
});

import { MODES, type ModeId } from '@flags/domain';
import { expect, expectTypeOf, it } from 'vitest';
import ModePicture from '../../src/presentation/screens/ModePicture.vue';
import { PICTURES, type Picture } from '../../src/presentation/screens/modePictures';
import { MODE_TINTS } from '../../src/presentation/screens/modeTints';
import type { Tint } from '../../src/presentation/components/ui/tints';
import { mountInApp } from '../support/app';

it('has a picture for every game: a new game doesn’t typecheck until it has one', () => {
  expectTypeOf(PICTURES).toEqualTypeOf<Readonly<Record<ModeId, Picture>>>();
  expect(Object.keys(PICTURES).toSorted()).toEqual(MODES.toSorted());
});

it.each(MODES)('draws %s with something in it', (mode) => {
  expect(Object.keys(PICTURES[mode]).length).toBeGreaterThan(0);
  const picture = mountInApp(ModePicture, { props: { mode } }).get('svg');
  expect(picture.element.childElementCount).toBeGreaterThan(0);
});

it('draws a game by its parts: the map with its lit land, flags, and the hand that taps', () => {
  const picture = mountInApp(ModePicture, { props: { mode: 'which-flag' } });
  expect(picture.get('g[transform]').attributes('transform')).toBe('translate(40 8) scale(0.5)');
  expect(picture.findAll('path.fill-lit')).toHaveLength(1);
  expect(picture.findAll('image')).toHaveLength(3);
  expect(picture.find('.lucide-pointer').exists()).toBe(true);
  expect(picture.find('text').exists()).toBe(false);
});

// Lucide's hand is lines, one a finger: filled, each closes with a straight cut, and the card shows through the knuckles.
it.each(['find-flag', 'which-flag', 'map-find'] as const)('fills the hand of %s as one closed shape under its lines', (mode) => {
  const hand = mountInApp(ModePicture, { props: { mode } }).get('.lucide-pointer');
  expect(hand.classes()).not.toContain('picture-fill');
  const under = hand.element.previousElementSibling!;
  for (const name of ['x', 'y', 'width', 'height']) expect(under.getAttribute(name), name).toBe(hand.attributes(name));
  const shapes = [...under.querySelectorAll('path.picture-fill')].map((path) => path.getAttribute('d')!);
  expect(shapes).toHaveLength(1);
  expect(shapes[0]).toMatch(/^M[^Mm]*Z$/);
});

it('gives every game a color of its own, the ground of its picture', () => {
  expectTypeOf(MODE_TINTS).toEqualTypeOf<Readonly<Record<ModeId, Tint>>>();
  expect(Object.keys(MODE_TINTS).toSorted()).toEqual(MODES.toSorted());
  expect(new Set(Object.values(MODE_TINTS)).size).toBe(MODES.length);
});

it('gives a smaller map its own sea, and lays a whole picture’s map on the card’s color', () => {
  expect(
    mountInApp(ModePicture, { props: { mode: 'which-flag' } })
      .find('rect.fill-sea')
      .exists(),
  ).toBe(true);
  expect(
    mountInApp(ModePicture, { props: { mode: 'map-find' } })
      .find('rect.fill-sea')
      .exists(),
  ).toBe(false);
});

it('draws a trip as a globe with its land cut to it, and the red dot at the end of its way', () => {
  const picture = mountInApp(ModePicture, { props: { mode: 'travel' } });
  const cut = picture.get('clipPath').attributes('id');
  expect(picture.get('g[clip-path]').attributes('clip-path')).toBe(`url(#${cut})`);
  expect(picture.findAll('circle.map-traveler-dot')).toHaveLength(1);
});

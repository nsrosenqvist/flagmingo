// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NAME_TYPE } from '../src/presentation/components/game/pairsBoard';
import cardType from './support/cardType.json';
import questionType from './support/questionType.json';

// scripts/measureType.ts measured the bar's and the cards' type once, in Chromium, and the wrapping tests read the widths it wrote. A
// change of either type fails here until the script is run again: the tests would otherwise wrap names in a type the app no longer has.

const src = join(import.meta.dirname, '../src');
const styles = readFileSync(join(src, 'styles.css'), 'utf8');
const WEIGHTS: Readonly<Record<string, number>> = { 'font-medium': 500, 'font-semibold': 600, 'font-bold': 700, 'font-extrabold': 800, 'font-black': 900 };

/** A measured font's weight and size, from its CSS shorthand ("600 16px \"Inter Variable\""). */
function measured(font: string): { weight: number; size: number } {
  const [, weight, size] = /^(\d+) (\d+)px "Inter Variable"$/.exec(font) ?? [];
  return { weight: Number(weight), size: Number(size) };
}

/** The weight a list of Tailwind classes sets: exactly one of them. */
function weightOf(classes: readonly string[]): number {
  const weights = classes.filter((name) => name in WEIGHTS);
  expect(weights).toHaveLength(1);
  return WEIGHTS[weights[0]!]!;
}

/** A theme variable of styles.css, in rem. */
const remOf = (name: string): string => new RegExp(`${name}: ([^;]+);`).exec(styles)?.[1] ?? '';

describe('the type the tests measured', () => {
  it('is a pairs card’s name’s', () => {
    const classes = NAME_TYPE.split(' ');
    expect(classes).toContain('text-body');
    expect(weightOf(classes)).toBe(measured(cardType.font).weight);
    expect(remOf('--text-body')).toBe(`${measured(cardType.font).size / 16}rem`);
  });

  it('is the question bar’s on a 360 px phone', () => {
    const bar = readFileSync(join(src, 'presentation/components/game/QuestionBar.vue'), 'utf8');
    const classes = /class="([^"]*)"\s+data-question/.exec(bar)?.[1]?.split(' ') ?? [];
    expect(classes).toContain('text-question');
    expect(weightOf(classes)).toBe(measured(questionType.font).weight);
    // `--question` grows with the screen from its floor: a 360 px phone's is the floor.
    // Its rem is the bars' own (`--bar-rem`), the normal font's 16 px there.
    const rem = String.raw`([\d.]+) \* var\(--bar-rem\)`;
    const [, floor, base, perVw] = new RegExp(String.raw`--question: clamp\(${rem}, ${rem} \+ ([\d.]+)vw, ${rem}\);`).exec(styles) ?? [];
    const at360 = Math.max(Number(floor) * 16, Number(base) * 16 + Number(perVw) * 3.6);
    expect(at360).toBe(measured(questionType.font).size);
  });
});

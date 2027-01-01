import { describe, expect, it } from 'vitest';
import { HOMES, SMALL_REGIONS, TIERS } from '../scripts/curated.ts';
import { boxOf, inPolygon, inShape, largest, middleOf, unwrapRing, visualCenter } from '../scripts/geometry.ts';
import type { Polygon } from '../scripts/geometry.ts';
import { homesOf } from '../scripts/homes.ts';
import { buildNames, checkCurated, curatedOf, hasSyllable, readableBreaks, storedNames } from '../scripts/names.ts';
import { simplifyPath } from '../scripts/simplifyPath.ts';
import { COUNTRIES, LOCALES, REGIONS, loadNames, namesIn, type Locale } from '../src/index';

const square = (west: number, south: number, size: number): Polygon => [
  [
    [west, south],
    [west + size, south],
    [west + size, south + size],
    [west, south + size],
    [west, south],
  ],
];

describe('generated/', () => {
  it.each(LOCALES)('was rebuilt after the last change to the names in %s', async (locale) => {
    await loadNames(locale);
    const codes = COUNTRIES.map(({ code }) => code);
    expect(namesIn(locale)).toEqual(buildNames(locale, codes));
  });

  it('was rebuilt after the last change to the regions', () => {
    expect(Object.fromEntries(REGIONS.filter((region) => region.kind === 'small').map((region) => [region.id, region.countries]))).toEqual(SMALL_REGIONS);
    for (const { code, tier } of COUNTRIES) expect(tier, code).toBe(TIERS[1].includes(code) ? 1 : TIERS[2].includes(code) ? 2 : 3);
    const homes = homesOf(COUNTRIES, SMALL_REGIONS, HOMES);
    for (const { code, home } of COUNTRIES) expect(home, code).toBe(homes.get(code));
  });
});

describe('the curated names', () => {
  const codes = COUNTRIES.map(({ code }) => code);

  it('are a file for every language', () => {
    expect(() => curatedOf('xx' as Locale)).toThrow('no such file');
  });

  it('choose nothing for nothing: no name for a code that isn’t ours, no code twice, no break for a word no name has', () => {
    expect(() => checkCurated('sv', codes, { names: { SE: 'Sverige' } })).not.toThrow();
    expect(() => checkCurated('sv', codes, { also: { XX: ['Ingenstans'] } })).toThrow('names "XX"');
    expect(() => checkCurated('sv', codes, { breaks: ['Central|afri|kanska'] })).not.toThrow();
    expect(() => checkCurated('sv', codes, { breaks: ['Ingen|stans|landet'] })).toThrow('breaks "Ingen|stans|landet"');
    expect(() => checkCurated('sv', codes, { tooLongForACard: ['XX'] })).toThrow('names "XX"');
    expect(() => checkCurated('sv', codes, { tooLongForACard: ['VC', 'CF', 'VC'] })).toThrow('lists "VC" twice');
  });

  it('mark a label too long for a card, and the file keeps the mark only where it is', () => {
    const names = buildNames('sv', ['SE', 'VC'], { tooLongForACard: ['VC'] });
    expect([names.SE!.tooLongForACard, names.VC!.tooLongForACard]).toEqual([false, true]);
    const stored = storedNames(names);
    expect('tooLongForACard' in stored.SE!).toBe(false);
    expect(stored.VC!.tooLongForACard).toBe(true);
  });

  it('break only where each piece can be read', () => {
    expect(() => checkCurated('en-US', codes, { breaks: ['An|dorra'] })).toThrow('breaks "An|dorra" where a piece can’t be read');
    expect(() => checkCurated('bg', codes, { breaks: ['Ав|с|тра|лия'] })).toThrow('where a piece can’t be read');
  });

  it('break a form of a name where the label breaks the word it holds', () => {
    const { CF } = buildNames('sv', codes);
    expect(CF!.hyphenatedPossessive).toBe('Central\u00ADafri\u00ADkanska repu\u00ADblikens');
  });
});

describe('readableBreaks', () => {
  const read = (word: string, locale: Locale) => readableBreaks(word.replaceAll('|', '\u00AD'), locale).replaceAll('\u00AD', '|');

  it('joins a piece without a syllable to both its neighbors', () => {
    expect(read('Ав|с|т|ра|лия', 'bg')).toBe('Авст|ра|лия');
    expect(read('Af|g|ha|ni|stan', 'da')).toBe('Afgha|ni|stan');
    expect(read('Tur|k|me|nis|tan', 'hr')).toBe('Turkme|nis|tan');
  });

  it('leaves at least three letters at either end of a word', () => {
    expect(read('Re|pu|bli|ka', 'cs')).toBe('Repu|blika');
    expect(read('Sey|chel|le', 'hu')).toBe('Sey|chelle');
    expect(read('d’I|voire', 'en-US')).toBe('d’Ivoire');
    expect(read('An|dorra', 'en-US')).toBe('Andorra');
  });

  it('keeps breaks that read', () => {
    expect(read('Central|afri|kanska', 'sv')).toBe('Central|afri|kanska');
    expect(read('Hrvat|ska', 'hr')).toBe('Hrvat|ska');
  });
});

describe('hasSyllable', () => {
  it('finds a vowel in each script, and a syllabic r or l where a language has one', () => {
    expect(hasSyllable('str', 'de')).toBe(false);
    expect(hasSyllable('стра', 'bg')).toBe(true);
    expect(hasSyllable('ъл', 'bg')).toBe(true);
    expect(hasSyllable('й', 'bg')).toBe(false);
    expect(hasSyllable('στά', 'el')).toBe(true);
    expect(hasSyllable('kső', 'hu')).toBe(true);
    expect(hasSyllable('øer', 'da')).toBe(true);
    expect(hasSyllable('Hr', 'hr')).toBe(true);
    expect(hasSyllable('Hr', 'de')).toBe(false);
  });
});

describe('homesOf', () => {
  const at = (code: string, continent: string, x: number, y = 0) => ({ code, continent, center: [x, y] as const });
  const regions = { north: ['AA', 'AB', 'AC', 'AD'], south: ['AC', 'AD', 'AE', 'AF'] };
  const world = [at('AA', 'one', 0), at('AB', 'one', 1), at('AC', 'one', 2), at('AD', 'one', 3), at('AE', 'one', 4), at('AF', 'one', 5)];

  it('gives a country the region it is in, or the chosen one of those it is in', () => {
    const homes = homesOf(world, regions, { AC: 'south', AD: 'north' });
    expect(Object.fromEntries(homes)).toEqual({ AA: 'north', AB: 'north', AC: 'south', AD: 'north', AE: 'south', AF: 'south' });
  });

  it('gives one in no region the home of the nearest on its continent, unless one is chosen for it', () => {
    const lonely = [...world, at('BA', 'one', 4.4), at('BB', 'two', 0.1), at('BC', 'two', 4.4)];
    expect(() => homesOf(lonely, regions, { AC: 'south', AD: 'north' })).toThrow('BB has no home');
    const homes = homesOf(lonely.slice(0, -2), regions, { AC: 'south', AD: 'north' });
    expect(homes.get('BA')).toBe('south');
    expect(homesOf(lonely.slice(0, -2), regions, { AC: 'south', AD: 'north', BA: 'north' }).get('BA')).toBe('north');
  });

  it('asks for a choice where a country is in several regions, and for none where it is in one', () => {
    expect(() => homesOf(world, regions, { AD: 'north' })).toThrow('AC is in north, south');
    expect(() => homesOf(world, regions, { AC: 'north', AD: 'east' })).toThrow('AD is in north, south');
    expect(() => homesOf(world, regions, { AC: 'north', AD: 'north', AA: 'north' })).toThrow('AA is in north only');
  });
});

describe('geometry', () => {
  it('runs a ring on past the antimeridian', () => {
    const ring = unwrapRing([
      [179, 0],
      [-179, 0],
      [-179, 1],
      [179, 0],
    ]);
    expect(ring.map(([x]) => x)).toEqual([179, 181, 181, 179]);
    expect(inShape([-179.5, 0.1], [[ring]])).toBe(true);
  });

  it('finds the largest part by its size on the ground, not in degrees', () => {
    const [arctic, tropic] = [square(0, 75, 10), square(0, 0, 8)];
    expect(largest([arctic, tropic])).toBe(tropic);
  });

  it('keeps the center out of a hole and in the thick part', () => {
    const ringShaped: Polygon = [square(0, 0, 10)[0]!, square(2, 2, 5)[0]!];
    const center = visualCenter(ringShaped);
    expect(inPolygon(center, ringShaped)).toBe(true);
    expect(Math.max(...center)).toBeGreaterThan(7);
    expect(boxOf(ringShaped[0]!)).toEqual([0, 0, 10, 10]);
  });

  it('has the middle where the land balances, or nearest to it on the land and off its edge', () => {
    // A head with a long handle: the roomy center is in the head, the middle on the way down.
    const paddle: Polygon = [
      [
        [0, 0],
        [2, 0],
        [2, 20],
        [4, 20],
        [4, 24],
        [-2, 24],
        [-2, 20],
        [0, 20],
        [0, 0],
      ],
    ];
    expect(visualCenter(paddle)[1]).toBeGreaterThan(20);
    expect(middleOf(paddle)[0]).toBeCloseTo(1);
    expect(middleOf(paddle)[1]).toBeGreaterThan(12);
    expect(middleOf(paddle)[1]).toBeLessThan(18);
    // A horseshoe balances in the bay.
    const horseshoe: Polygon = [
      [
        [0, 0],
        [10, 0],
        [10, 2],
        [2, 2],
        [2, 8],
        [10, 8],
        [10, 10],
        [0, 10],
        [0, 0],
      ],
    ];
    const [x, y] = middleOf(horseshoe);
    expect(inPolygon([x, y], horseshoe)).toBe(true);
    expect(x).toBeLessThan(2);
    expect(Math.abs(y - 5)).toBeLessThan(1);
  });
});

describe('simplifyPath', () => {
  /** Every point of a path made of relative moves and lines only. */
  const pointsOf = (d: string) => {
    let [x, y] = [0, 0];
    const numbers = (d.match(/-?(\d*\.\d+|\d+)/g) ?? []).map(Number);
    return numbers.flatMap((value, i) => (i % 2 === 0 ? [[(x += value), (y += numbers[i + 1]!)] as const] : []));
  };

  it('drops points on a straight line', () => {
    expect(simplifyPath('M0 0L10 0L20 0V20H0Z', 0.1)).toBe('m0 0 20 0 0 20-20 0z');
  });

  it.each([
    ['arcs', 'M0 50a50 50 0 1 0 100 0a50 50 0 1 0-100 0z'],
    ['arcs with their flags run together', 'M0 50a50 50 0 10100 0a50 50 0 10-100 0z'],
    ['curves', 'M0 50C0 77.6 22.4 100 50 100S100 77.6 100 50S77.6 0 50 0S0 22.4 0 50z'],
  ])('keeps a circle of %s round', (_, d) => {
    const points = pointsOf(simplifyPath(d, 0.2));
    expect(points.length).toBeGreaterThan(12);
    for (const [x, y] of points) expect(Math.abs(Math.hypot(x - 50, y - 50) - 50)).toBeLessThan(0.3);
  });

  it('follows quadratic curves to their ends', () => {
    const points = pointsOf(simplifyPath('M0 0q10 20 20 0t20 0', 0.1));
    const [x, y] = points.at(-1)!;
    expect(Math.hypot(x - 40, y)).toBeLessThan(0.2);
    expect(Math.max(...points.map((point) => point[1]))).toBeCloseTo(10, 0);
    expect(Math.min(...points.map((point) => point[1]))).toBeCloseTo(-10, 0);
  });

  it('leaves out specks, but never the dot of a stroke', () => {
    expect(simplifyPath('M0 0h1v1z', 0.1, 2)).toBe('');
    expect(simplifyPath('M5 5h0', 0.1)).toBe('m5 5h0');
  });
});

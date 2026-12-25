import { foldName } from '@flags/domain';
import { LONG_WORD, readableBreaks, stemIn } from '../scripts/names.ts';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  CONTINENTS,
  COUNTRIES,
  LOCALES,
  REGIONS,
  acceptedNamesIn,
  countryNameOf,
  countryOf,
  languageOf,
  loadNames,
  tooLongForACardIn,
  type Locale,
} from '../src/index';

const codes = COUNTRIES.map((country) => country.code);
const strange = (list: readonly string[], of: string) => list.filter((code) => code === of || !codes.includes(code));

describe('the 197 countries', () => {
  it('are all there once, by code', () => {
    expect(codes).toHaveLength(197);
    expect(codes).toEqual([...new Set(codes)].sort());
    expect(codes.filter((code) => !/^[A-Z]{2}$/.test(code))).toEqual([]);
    expect(codes).toEqual(expect.arrayContaining(['VA', 'PS', 'XK', 'TW', 'TV', 'SS']));
  });

  it('leave territories out', () => {
    expect(codes.filter((code) => ['GL', 'EH', 'PR', 'HK', 'GF', 'AQ', 'AX', 'FO'].includes(code))).toEqual([]);
  });

  it('are found by code, and an unknown code is an error', () => {
    expect(countryOf('SE').code).toBe('SE');
    expect(() => countryOf('XX')).toThrow(RangeError);
  });

  it('are known to a child anywhere, less known and little known', () => {
    const count = (tier: number) => COUNTRIES.filter((country) => country.tier === tier).length;
    // The first tier is the world's, without anyone's home (ADR 0003): a home region adds its own to it.
    expect(count(1)).toBeGreaterThanOrEqual(25);
    expect(count(1)).toBeLessThanOrEqual(32);
    expect(count(2)).toBeGreaterThanOrEqual(85);
    expect(count(2)).toBeLessThanOrEqual(105);
    expect(count(1) + count(2) + count(3)).toBe(197);
    for (const continent of CONTINENTS)
      expect(
        COUNTRIES.some((country) => country.continent === continent && country.tier === 1),
        continent,
      ).toBe(true);
    expect(['SE', 'NO', 'EE', 'JM'].map((code) => countryOf(code).tier)).toEqual([2, 2, 2, 2]);
  });

  it('each have a small region as their home, one of their own where they are in any', () => {
    const small = REGIONS.filter((region) => region.kind === 'small');
    for (const { code, home } of COUNTRIES) {
      const own = small.filter((region) => region.countries.includes(code));
      expect(
        small.map((region) => region.id),
        code,
      ).toContain(home);
      if (own.length > 0)
        expect(
          own.map((region) => region.id),
          code,
        ).toContain(home);
    }
    expect(['SE', 'NO', 'EE', 'US', 'CA', 'GB', 'CU', 'TW', 'RU', 'FJ', 'LU'].map((code) => countryOf(code).home)).toEqual([
      'nordics',
      'nordics',
      'baltic-sea',
      'north-america-big',
      'north-america-big',
      'british-isles-and-neighbors',
      'caribbean-big',
      'east-asia',
      'eastern-europe',
      'australia-and-neighbors',
      'western-europe',
    ]);
  });

  it("are on the continent a child's atlas has them on", () => {
    expect(COUNTRIES.filter((country) => !CONTINENTS.includes(country.continent))).toEqual([]);
    const on = (list: string) => list.split(' ').map((code) => countryOf(code).continent);
    expect(on('RU CY TR EG KZ GE AM AZ PA CU AU')).toEqual([
      'europe',
      'europe',
      'asia',
      'africa',
      'asia',
      'asia',
      'asia',
      'asia',
      'north-america',
      'north-america',
      'oceania',
    ]);
  });
});

describe('names', () => {
  beforeAll(() => Promise.all(LOCALES.map(loadNames)));

  it.each(LOCALES)('in %s are there for every country', (locale) => {
    for (const { code } of COUNTRIES) expect(countryNameOf(code, locale).label, code).not.toBe('');
  });

  it('have an article in a sentence only where the language has one', () => {
    expect(countryNameOf('NL', 'en-US')).toMatchObject({ label: 'Netherlands', sentence: 'the Netherlands' });
    expect(countryNameOf('NL', 'sv')).toMatchObject({ label: 'Nederländerna', sentence: 'Nederländerna' });
    expect(countryNameOf('SE', 'en-US').sentence).toBe('Sweden');
  });

  it('say whose, with the ending each language gives a name', () => {
    expect(['SE', 'NL', 'VC', 'MU', 'CY'].map((code) => countryNameOf(code, 'en-US').possessive)).toEqual([
      'Sweden’s',
      'the Netherlands’',
      'Saint Vincent and the Grenadines’',
      'Mauritius’s',
      'Cyprus’s',
    ]);
    expect(['SE', 'EE', 'GA', 'NL', 'CH', 'MU', 'BD', 'US'].map((code) => countryNameOf(code, 'sv').possessive)).toEqual([
      'Sveriges',
      'Estlands',
      'Gabons',
      'Nederländernas',
      'Schweiz',
      'Mauritius',
      'Bangladeshs',
      'USA:s',
    ]);
  });

  it.each(LOCALES)('in %s are filled in, with curly apostrophes and no stray spaces', (locale) => {
    for (const country of COUNTRIES) {
      const { label, sentence, also, possessive } = countryNameOf(country.code, locale);
      for (const text of [label, sentence, ...also]) expect(text, country.code).toMatch(/^\S[^'(),]*\S$/);
      // A name may begin with its article on a card. Irish lowers it in a sentence ("An Fhrainc", "an Fhrainc"); Spanish keeps
      // "El Salvador" whole.
      const article = languageOf(locale).articles.find((word) => label.startsWith(`${word[0]!.toLocaleUpperCase(locale)}${word.slice(1)} `));
      const lowered = article === undefined ? label : `${article}${label.slice(article.length)}`;
      expect(sentence.endsWith(label) || sentence.endsWith(lowered), country.code).toBe(true);
      expect(possessive.startsWith(sentence), country.code).toBe(true);
    }
  });

  // Which labels are too long is apps/web/test/pairsNames.test.ts's to measure; here, only that the list is the names' own.
  it.each(LOCALES)('tell in %s which labels are too long for a card, as its names say', (locale) => {
    const long = codes.filter((code) => countryNameOf(code, locale).tooLongForACard);
    expect(tooLongForACardIn(locale)).toEqual(long);
  });

  it('tell a label too long for a card from one that isn’t', () => {
    expect(countryNameOf('VC', 'en-US').tooLongForACard).toBe(true);
    expect(countryNameOf('SE', 'en-US').tooLongForACard).toBe(false);
  });

  it('break where the language breaks a long word', () => {
    expect(countryNameOf('CF', 'sv').hyphenated).toBe('Central\u00ADafri\u00ADkanska repu\u00ADbliken');
    expect(countryNameOf('CF', 'de').hyphenated).toBe('Zen\u00ADtral\u00ADafri\u00ADka\u00ADni\u00ADsche Republik');
  });

  /**
   * The long words no break can leave readable (`readableBreaks`), each with why. Maltese "Awstralja" is "Aw-stral-ja": either break
   * leaves two letters alone on a line.
   */
  const UNBREAKABLE: Partial<Record<Locale, readonly string[]>> = { mt: ['Awstralja'] };

  /** Every word of every shown form, broken as it is shown, with the label's words it may add an ending to. */
  const shownWords = (locale: Locale) =>
    COUNTRIES.flatMap(({ code }) => {
      const name = countryNameOf(code, locale);
      const labelWords = name.label.split(/[ -]/);
      return [name.hyphenated, name.hyphenatedSentence, name.hyphenatedPossessive].flatMap((form) =>
        form.split(/[ -]/).map((word) => ({ code, word, labelWords })),
      );
    });

  it.each(LOCALES)('in %s break on a narrow card and in a question where every long word has its places', (locale) => {
    for (const country of COUNTRIES) {
      const name = countryNameOf(country.code, locale);
      const shown = [
        [name.label, name.hyphenated],
        [name.sentence, name.hyphenatedSentence],
        [name.possessive, name.hyphenatedPossessive],
      ];
      for (const [form, hyphenated] of shown) expect(hyphenated!.replaceAll('\u00AD', ''), country.code).toBe(form);
    }
    const unbroken = new Set<string>();
    for (const { word, labelWords } of shownWords(locale)) {
      // An ending ("Finland’s") makes no word long: it breaks where the label's word does.
      const plain = word.replaceAll('\u00AD', '');
      const stem = stemIn(plain, labelWords) ?? plain;
      if (stem.length >= LONG_WORD && !word.includes('\u00AD')) unbroken.add(plain);
    }
    expect([...unbroken]).toEqual(UNBREAKABLE[locale] ?? []);
  });

  it.each(LOCALES)('in %s break only where each piece has a syllable and three letters are left at either end', (locale) => {
    const unreadable = shownWords(locale).filter(({ word }) => readableBreaks(word, locale) !== word);
    expect(unreadable.map(({ code, word }) => `${code} ${word.replaceAll('\u00AD', '|')}`)).toEqual([]);
  });

  it('count when typed as the label, the sentence’s form and the other answers, with the language’s articles', () => {
    const { countries, articles } = acceptedNamesIn('en-US');
    expect(countries.NL).toEqual(expect.arrayContaining(['Netherlands', 'the Netherlands', 'Holland']));
    expect(articles).toEqual(['the']);
    expect(acceptedNamesIn('en-US')).toBe(acceptedNamesIn('en-US'));
  });

  it.each(LOCALES)('in %s mean one country when typed, except the Congos', (locale) => {
    // As the game's matcher reads them: a country twice would be an answer listed for nothing, the rules already forgive the difference.
    const { articles, countries } = acceptedNamesIn(locale);
    const owners = new Map<string, string[]>();
    for (const [code, accepted] of Object.entries(countries)) {
      for (const text of new Set(accepted.map((each) => foldName(each, articles)))) owners.set(text, [...(owners.get(text) ?? []), code]);
    }
    expect(Object.keys(countries).toSorted()).toEqual(COUNTRIES.map(({ code }) => code).toSorted());
    // Only "Congo" (or the language's word for it) may stand for both.
    const shared = [...owners].filter(([, found]) => found.length > 1);
    expect(shared.filter(([, found]) => found.join() !== 'CD,CG')).toEqual([]);
    expect(shared.length).toBeLessThanOrEqual(1);
    if (locale === 'en-US' || locale === 'sv') expect(shared).toEqual([[locale === 'sv' ? 'kongo' : 'congo', ['CD', 'CG']]]);
  });
});

describe('neighbors and lookalikes', () => {
  it('go both ways, between countries of ours', () => {
    for (const { code, neighbors, lookalikes } of COUNTRIES) {
      expect(strange(neighbors, code), code).toEqual([]);
      expect(strange(lookalikes, code), code).toEqual([]);
      expect(new Set(neighbors).size, code).toBe(neighbors.length);
      expect(new Set(lookalikes).size, code).toBe(lookalikes.length);
      for (const other of neighbors) expect(countryOf(other).neighbors, `${code} and ${other}`).toContain(code);
      for (const other of lookalikes) expect(countryOf(other).lookalikes, `${code} and ${other}`).toContain(code);
    }
  });

  it('share a land border, near the country itself', () => {
    expect(countryOf('SE').neighbors).toEqual(['FI', 'NO']);
    expect(countryOf('FR').neighbors).toEqual(['AD', 'BE', 'CH', 'DE', 'ES', 'IT', 'LU', 'MC']);
    expect(countryOf('MA').neighbors).toEqual(['DZ']);
    expect(countryOf('UA').neighbors).toContain('RU');
    expect(countryOf('XK').neighbors).toEqual(['AL', 'ME', 'MK', 'RS']);
    expect(countryOf('BW').neighbors).toContain('ZM');
    expect(['IS', 'JP', 'MT', 'TV', 'AU'].flatMap((code) => countryOf(code).neighbors)).toEqual([]);
  });

  it('give every flag at least five others to be mixed up with, the likest first', () => {
    expect(COUNTRIES.filter((country) => country.lookalikes.length < 5).map((country) => country.code)).toEqual([]);
    expect(['RO', 'ID', 'AU', 'NO'].map((code) => countryOf(code).lookalikes[0])).toEqual(['TD', 'MC', 'NZ', 'IS']);
  });

  it('names the twins, whose flags the eye cannot tell apart', () => {
    const twins = COUNTRIES.filter((country) => country.twin !== null);
    expect(twins.map(({ code, twin }) => `${code}-${twin}`)).toEqual(['ID-MC', 'MC-ID', 'RO-TD', 'TD-RO']);
    for (const { lookalikes, twin } of twins) expect(lookalikes).toContain(twin);
  });
});

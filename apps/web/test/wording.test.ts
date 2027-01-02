import type { Line } from '@flags/app';
import { definitionOf, LEVELS, MODES } from '@flags/domain';
import { afterEach, describe, expect, expectTypeOf, it } from 'vitest';
import { packagedCatalog as catalog } from '../src/infrastructure/countries/packagedCatalog';
import { messagesOf, setLocale } from '../src/presentation/i18n';
import { colorLabel, forTheEar, HOW_TO_PLAY, WORDINGS, wordingOf, type Wordings } from '../src/presentation/wording';
import './support/everyLanguage';

const { byName, countryLabel, heardLines, sentenceName, shownLines, wordsOf } = wordingOf(catalog);

afterEach(() => setLocale('en-US', catalog));

it('puts a name in a sentence in its sentence form, with a capital where it opens one', () => {
  expect(countryLabel('NL')).toBe('Netherlands');
  expect(sentenceName('NL')).toBe('the Netherlands');
  expect(heardLines([{ kind: 'find', code: 'NL' }])).toBe('Can you find the Netherlands?');
  expect(heardLines([{ kind: 'flag-of', code: 'NL' }])).toBe('Which flag does the Netherlands have?');
  expect(heardLines([{ kind: 'thats', code: 'NL' }])).toBe('That’s the Netherlands.');
  expect(heardLines([{ kind: 'twin', code: 'TD' }])).toBe('That’s Chad. Its flag looks just the same!');
  expect(heardLines([{ kind: 'right', code: 'NL' }])).toBe('Yes! The Netherlands.');
  expect(heardLines([{ kind: 'name', code: 'NL' }])).toBe('The Netherlands');
});

it('words a line without a country, in the language of the moment', () => {
  expect(heardLines([{ kind: 'which-country' }])).toBe('Which country is this?');
  expect(heardLines([{ kind: 'where' }])).toBe('Where is this country?');
  expect(heardLines([{ kind: 'game', mode: 'pairs' }])).toBe('Find the pairs.');
  setLocale('sv', catalog);
  expect(heardLines([{ kind: 'which-country' }])).toBe('Vilket land är det här?');
  expect(heardLines([{ kind: 'find', code: 'SE' }])).toContain('Sverige');
  expect(heardLines([{ kind: 'flag-of', code: 'FI' }])).toBe('Vilken flagga har Finland?');
  expect(heardLines([{ kind: 'where' }])).toBe('Var ligger det här landet?');
  expect(heardLines([{ kind: 'place', region: 'nordics' }])).toBe('Norden.');
});

/** A line of every kind: a new kind doesn't typecheck here until it is worded below. */
const EVERY_KIND: { readonly [K in Line['kind']]: Extract<Line, { readonly kind: K }> } = {
  game: { kind: 'game', mode: 'find-flag' },
  play: { kind: 'play' },
  'how-to-play': { kind: 'how-to-play', mode: 'find-flag', level: 'easy' },
  place: { kind: 'place', region: 'nordics' },
  find: { kind: 'find', code: 'NL' },
  'which-country': { kind: 'which-country' },
  'flag-of': { kind: 'flag-of', code: 'NL' },
  where: { kind: 'where' },
  right: { kind: 'right', code: 'NL' },
  'name-yes': { kind: 'name-yes', code: 'NL' },
  yes: { kind: 'yes' },
  thats: { kind: 'thats', code: 'NL' },
  twin: { kind: 'twin', code: 'TD' },
  'not-a-country': { kind: 'not-a-country' },
  here: { kind: 'here', code: 'NL' },
  name: { kind: 'name', code: 'NL' },
  'round-over': { kind: 'round-over' },
  'play-again': { kind: 'play-again' },
  paint: { kind: 'paint', code: 'NL' },
  'which-layout': { kind: 'which-layout', code: 'NL' },
  'other-layout': { kind: 'other-layout', layout: 'cross' },
  color: { kind: 'color', color: 'red' },
  'part-is': { kind: 'part-is', color: 'blue' },
  'pick-color': { kind: 'pick-color' },
  painted: { kind: 'painted', code: 'NL' },
  'fly-to': { kind: 'fly-to', code: 'NL' },
  'fly-back': { kind: 'fly-back', code: 'NL' },
  'fly-to-flag': { kind: 'fly-to-flag' },
  ticket: { kind: 'ticket' },
  'next-stop': { kind: 'next-stop' },
};

describe('every kind of line', () => {
  it('has its own wording: the table is every kind’s, so one that leaves a kind out doesn’t typecheck', () => {
    expectTypeOf(WORDINGS).toEqualTypeOf<Wordings>();
  });

  it('is worded in English', () => {
    const words = Object.fromEntries(Object.values(EVERY_KIND).map((line) => [line.kind, heardLines([line])]));
    expect(words).toEqual({
      game: 'Find the flag.',
      play: 'Play.',
      'how-to-play': 'Listen for the country, and tap its flag.',
      place: 'The Nordics.',
      find: 'Can you find the Netherlands?',
      'which-country': 'Which country is this?',
      'flag-of': 'Which flag does the Netherlands have?',
      where: 'Where is this country?',
      right: 'Yes! The Netherlands.',
      'name-yes': 'The Netherlands. Yes!',
      yes: 'Yes!',
      thats: 'That’s the Netherlands.',
      twin: 'That’s Chad. Its flag looks just the same!',
      'not-a-country': 'There’s no country with that name.',
      here: 'Here is the Netherlands.',
      name: 'The Netherlands',
      'round-over': 'Well done!',
      'play-again': 'Play again?',
      paint: 'Can you color the Netherlands’ flag?',
      'which-layout': 'What does the Netherlands’ flag look like?',
      'other-layout': 'That one has a cross.',
      color: 'Red',
      'part-is': 'This part is blue.',
      'pick-color': 'Pick a color first.',
      painted: 'Yes! That’s the Netherlands’ flag.',
      'fly-to': 'Fly to the Netherlands!',
      'fly-back': 'Fly back to the Netherlands!',
      'fly-to-flag': 'Fly to this country!',
      ticket: 'Remember the order!',
      'next-stop': 'Where do we fly now?',
    });
  });

  it.each(catalog.locales)('in %s, fills every value its message takes', async (locale) => {
    const { spoken } = await messagesOf(locale);
    await setLocale(locale, catalog);
    for (const line of Object.values(EVERY_KIND)) {
      // Its sentences take no values, and each is checked below.
      if (line.kind === 'how-to-play') continue;
      const message: string = line.kind === 'game' ? spoken.games[line.mode] : spoken[line.kind];
      const values = message.match(/\{\w+\}/g) ?? [];
      const words = heardLines([line]);
      expect(words, line.kind).not.toMatch(/[{}]/);
      // Each value its message takes is there: the words are longer than the message without them by a letter a value at least.
      expect(words.length - message.replaceAll(/\{\w+\}/g, '').length, line.kind).toBeGreaterThanOrEqual(values.length);
    }
  });
});

describe('a game said by its name', () => {
  const cases = catalog.locales.flatMap((locale) => MODES.map((mode) => [locale, mode] as const));

  // Greek asks with ";", its question mark.
  const closing = (locale: string) => (locale === 'el' ? '.;!' : '.?!');

  it.each(cases)('in %s, %s is one sentence, closed by one mark', (locale, mode) => {
    setLocale(locale, catalog);
    const marks = closing(locale);
    expect(heardLines([{ kind: 'game', mode }])).toMatch(new RegExp(`[^${marks}…][${marks}]$`));
  });

  it('keeps a question a question: no period after its question mark', () => {
    expect(heardLines([{ kind: 'game', mode: 'which-flag' }])).toBe('Which flag?');
    expect(heardLines([{ kind: 'game', mode: 'map-find' }])).toBe('Find the country on the map.');
    setLocale('sv', catalog);
    expect(heardLines([{ kind: 'game', mode: 'which-flag' }])).toBe('Vilken flagga?');
  });
});

describe('how a game is played', () => {
  const PLAYED = MODES.flatMap((mode) => LEVELS.map((level) => ({ mode, level, exists: definitionOf(mode, level) !== null })));

  it('is told of every level a game has, and of no other', () => {
    for (const { mode, level, exists } of PLAYED) expect(HOW_TO_PLAY[mode][level] !== null, `${mode} on ${level}`).toBe(exists);
  });

  it.each(catalog.locales)('in %s, is a short sentence or two after the game’s name, each closed by its mark', async (locale) => {
    await setLocale(locale, catalog);
    for (const { mode, level, exists } of PLAYED) {
      if (!exists) continue;
      const words = heardLines([{ kind: 'how-to-play', mode, level }]);
      expect(words, `${mode} on ${level}`).toMatch(/^\p{Lu}[^.!?;]+[.!]( \p{Lu}[^.!?;]+[.!])?$/u);
      expect(words.length, words).toBeLessThanOrEqual(90);
    }
  });

  it('uses every sentence there is', async () => {
    const { spoken } = await messagesOf('en-US');
    const sentences = Object.entries(spoken.howToPlay).flatMap(([mode, levels]) => Object.keys(levels).map((level) => `spoken.howToPlay.${mode}.${level}`));
    expect(new Set(Object.values(HOW_TO_PLAY).flatMap((levels) => Object.values(levels).filter((key) => key !== null)))).toEqual(new Set(sentences));
  });
});

it('orders countries by name, in the alphabet of the language', () => {
  expect(byName(['AE', 'AT', 'AF', 'ZW'])).toEqual(['AF', 'AT', 'AE', 'ZW']);
  setLocale('sv', catalog);
  expect(byName(['AT', 'ZW', 'AF'])).toEqual(['AF', 'ZW', 'AT']);
});

it('words coloring in: colors and layouts by name, a color that opens its line with a capital', () => {
  expect(heardLines([{ kind: 'paint', code: 'NL' }])).toBe('Can you color the Netherlands’ flag?');
  expect(heardLines([{ kind: 'color', color: 'red' }])).toBe('Red');
  expect(heardLines([{ kind: 'part-is', color: 'blue' }])).toBe('This part is blue.');
  expect(heardLines([{ kind: 'part-is', color: 'dark-blue' }])).toBe('This part is dark blue.');
  expect(heardLines([{ kind: 'color', color: 'dark-blue' }])).toBe('Dark blue');
  expect(heardLines([{ kind: 'other-layout', layout: 'cross' }])).toBe('That one has a cross.');
  expect(heardLines([{ kind: 'pick-color' }])).toBe('Pick a color first.');
  setLocale('sv', catalog);
  expect(heardLines([{ kind: 'color', color: 'yellow' }])).toBe('Gul');
  expect(heardLines([{ kind: 'part-is', color: 'white' }])).toBe('Den här delen är vit.');
  expect(heardLines([{ kind: 'part-is', color: 'dark-blue' }])).toBe('Den här delen är mörkblå.');
  expect(heardLines([{ kind: 'color', color: 'dark-blue' }])).toBe('Mörkblå');
  // Written, it may break between its words; on a label, which only a screen reader gets, it is whole.
  expect(shownLines([{ kind: 'color', color: 'dark-blue' }])).toBe('Mörk\u00ADblå');
  expect(colorLabel('dark-blue')).toBe('Mörkblå');
  expect(heardLines([{ kind: 'other-layout', layout: 'horizontal' }])).toBe('Den har liggande ränder.');
  expect(heardLines([{ kind: 'painted', code: 'SE' }])).toBe('Ja! Det är Sveriges flagga.');
});

describe('a long name', () => {
  const SHY = '\u00AD';

  it('is written breakable at its syllables, also with an article or an ending', () => {
    expect(shownLines([{ kind: 'find', code: 'BA' }])).toBe(`Can you find Bosnia and Herze${SHY}govina?`);
    expect(shownLines([{ kind: 'name', code: 'NL' }])).toBe(`The Nether${SHY}lands`);
    expect(shownLines([{ kind: 'paint', code: 'VC' }])).toBe(`Can you color Saint Vincent and the Grena${SHY}dines’ flag?`);
    setLocale('sv', catalog);
    expect(shownLines([{ kind: 'find', code: 'CF' }])).toBe(`Kan du hitta Central${SHY}afri${SHY}kanska repu${SHY}bliken?`);
    expect(shownLines([{ kind: 'painted', code: 'CF' }])).toBe(`Ja! Det är Central${SHY}afri${SHY}kanska repu${SHY}blikens flagga.`);
    expect(shownLines([{ kind: 'thats', code: 'CG' }])).toBe(`Det där är Kongo-Brazza${SHY}ville.`);
  });

  it('is said and read out whole: the voice and a screen reader get no soft hyphen', () => {
    const lines = [
      { kind: 'thats', code: 'CF' },
      { kind: 'here', code: 'BA' },
    ] as const;
    expect(heardLines(lines)).toBe('That’s the Central African Republic. Here is Bosnia and Herzegovina.');
    setLocale('sv', catalog);
    expect(heardLines([{ kind: 'painted', code: 'CF' }])).toBe('Ja! Det är Centralafrikanska republikens flagga.');
    const { shown, heard } = wordsOf(lines);
    expect([shown.includes(SHY), heard.includes(SHY), forTheEar(shown)]).toEqual([true, false, heard]);
  });

  it('is asked for in few words where the bar has no room, and said in full', () => {
    const wordsIn = (locale: 'sv' | 'nl' | 'cs', kind: 'fly-to' | 'fly-back') => (setLocale(locale, catalog), wordsOf([{ kind, code: 'IS' }]));
    expect(wordsIn('sv', 'fly-to')).toEqual({ shown: 'Till Island!', heard: 'Flyg till Island!' });
    expect(wordsIn('sv', 'fly-back')).toEqual({ shown: 'Tillbaka till Island!', heard: 'Flyg tillbaka till Island!' });
    expect(wordsIn('nl', 'fly-to')).toEqual({ shown: `Naar IJsland!`, heard: 'Vlieg naar IJsland!' });
    // No words of its own for the ear: it says what it shows, not English.
    expect(wordsIn('cs', 'fly-to')).toEqual({ shown: 'Leť: Island!', heard: 'Leť: Island!' });
  });

  it('leaves words without a country’s name as they are, to the eye and the ear', () => {
    expect(wordsOf([{ kind: 'which-country' }])).toEqual({ shown: 'Which country is this?', heard: 'Which country is this?' });
  });
});

import { describe, expect, it } from 'vitest';
import { countriesNamed, foldName, type AcceptedNames } from '../src/index';

const ENGLISH: AcceptedNames = {
  articles: ['the'],
  countries: {
    NE: ['Niger'],
    NG: ['Nigeria'],
    IR: ['Iran'],
    IQ: ['Iraq'],
    ML: ['Mali'],
    MW: ['Malawi'],
    AT: ['Austria'],
    AU: ['Australia'],
    SK: ['Slovakia'],
    SI: ['Slovenia'],
    NL: ['Netherlands', 'the Netherlands', 'Holland'],
    CI: ['Côte d’Ivoire', 'Ivory Coast'],
    GW: ['Guinea-Bissau'],
    GN: ['Guinea'],
    GQ: ['Equatorial Guinea'],
    PG: ['Papua New Guinea'],
    DM: ['Dominica'],
    DO: ['Dominican Republic', 'the Dominican Republic'],
    CG: ['Republic of the Congo', 'Congo'],
    CD: ['DR Congo', 'Congo'],
    TD: ['Chad'],
  },
};
const SWEDISH: AcceptedNames = {
  articles: [],
  countries: {
    IS: ['Island'],
    IE: ['Irland'],
    AT: ['Österrike'],
    AX: ['Åland'],
    NL: ['Nederländerna'],
    IR: ['Iran'],
    IQ: ['Irak'],
    SK: ['Slovakien'],
    SI: ['Slovenien'],
    NE: ['Niger'],
    NG: ['Nigeria'],
    TR: ['Turkiet'],
  },
};

describe('a written name', () => {
  it.each([
    ['nETHERLANDS', 'NL'],
    ['The Netherlands', 'NL'],
    ['holland', 'NL'],
    ["cote d'ivoire", 'CI'],
    ['Cote dIvoire', 'CI'],
    ['guinea bissau', 'GW'],
    ['  Guinea–Bissau ', 'GW'],
    ['chad', 'TD'],
  ])('counts in any case, with or without accents, hyphens and "the": %s', (text, code) => {
    expect(countriesNamed(text, ENGLISH)).toEqual([code]);
  });

  it.each([
    ['Osterrike', 'AT'],
    ['österike', 'AT'],
    ['Aland', 'AX'],
    ['Nederlanderna', 'NL'],
    ['Nederlenderna', 'NL'],
    ['Turkeit', 'TR'],
  ])('counts in Swedish: %s', (text, code) => {
    expect(countriesNamed(text, SWEDISH)).toEqual([code]);
  });

  it.each([
    ['Austrlia', null],
    ['Austrailia', 'AU'],
    ['Ostralia', 'AU'],
    ['Autria', 'AT'],
    ['Netherlnds', 'NL'],
    ['Nethrlnds', 'NL'],
    ['Nthrlnds', null],
    ['Malaw', 'MW'],
    ['Chd', null],
    ['Chadd', null],
    ['Equatorial Gunea', 'GQ'],
  ])('forgives one slip from five letters and two from nine: %s', (text, code) => {
    expect(countriesNamed(text, ENGLISH)).toEqual(code ? [code] : []);
  });

  it('is never another country, by name', () => {
    for (const names of [ENGLISH, SWEDISH]) {
      for (const [code, [label]] of Object.entries(names.countries)) expect(countriesNamed(label!, names)).toEqual([code]);
    }
  });

  it.each(['Nigera', 'Nigeri', 'Slovania', 'Irap', 'Malai'])('is nobody’s when it is as near to two: %s', (text) => {
    expect(countriesNamed(text, ENGLISH)).toEqual([]);
  });

  it('is nobody’s between Island and Irland', () => {
    expect(countriesNamed('Irsland', SWEDISH)).toEqual([]);
    expect(countriesNamed('Iland', SWEDISH)).toEqual([]);
  });

  it('is both countries’ where they share it', () => {
    expect(countriesNamed('Congo', ENGLISH)).toEqual(['CG', 'CD']);
  });

  it('is nothing when empty', () => {
    expect(countriesNamed(' ’ ', ENGLISH)).toEqual([]);
  });

  it('folds letters that are more than an accent', () => {
    expect(foldName('Færøerne', [])).toBe('faeroerne');
    expect(foldName('The Gambia', ['the'])).toBe('gambia');
    expect(foldName('The Gambia', [])).toBe('thegambia');
    expect(foldName('Thessaly', [])).toBe('thessaly');
  });

  it('leaves out a leading article of the language, however it is joined', () => {
    const maltese = ['il-', 'l-', 'iċ-', 'iż-', 'it-'];
    expect(['il-Ġermanja', 'Il Ġermanja', 'ġermanja', 'IŻ-Żvezja', 'iz Zvezja', 'L-Awstrija'].map((text) => foldName(text, maltese))).toEqual([
      'germanja',
      'germanja',
      'germanja',
      'zvezja',
      'zvezja',
      'awstrija',
    ]);
    const italian = ['il', 'la', 'i', 'gli', 'l’'];
    expect(['l’Italia', "L'Italia", 'l Italia', 'gli Stati Uniti', 'Islanda', 'Il'].map((text) => foldName(text, italian))).toEqual([
      'italia',
      'italia',
      'italia',
      'statiuniti',
      'islanda',
      'il',
    ]);
    expect(foldName('Theland', ['the'])).toBe('theland');
    expect(foldName('the Netherlands', ['die'])).toBe('thenetherlands');
    const german: AcceptedNames = { articles: ['der', 'die', 'das'], countries: { CH: ['Schweiz'], NL: ['Niederlande'], DE: ['Deutschland'] } };
    expect(countriesNamed('die Schweiz', german)).toEqual(['CH']);
    expect(countriesNamed('Die Niederlande', german)).toEqual(['NL']);
  });

  it('folds Greek: tonos, dialytika and the final sigma, in any case', () => {
    expect(foldName('Κύπρος', [])).toBe('κυπροσ');
    expect(foldName('ΚΥΠΡΟΣ', [])).toBe(foldName('Κυπρος', []));
    expect(foldName('Ελλάδα', [])).toBe(foldName('ελλαδα', []));
    expect(foldName('Ϊταλία', [])).toBe('ιταλια');
    expect(countriesNamed('ΚΥΠΡΟΣ', { articles: [], countries: { CY: ['Κύπρος'], GR: ['Ελλάδα'] } })).toEqual(['CY']);
  });

  it('folds Cyrillic, case and breve alike', () => {
    expect(foldName('БЪЛГАРИЯ', [])).toBe('българия');
    expect(foldName('Йемен', [])).toBe(foldName('иемен', []));
    expect(countriesNamed('бЪлгария', { articles: [], countries: { BG: ['България'], RO: ['Румъния'] } })).toEqual(['BG']);
  });

  it('folds every Latin mark of the EU’s languages', () => {
    expect(foldName('Ħal Malta Żebbuġ Ċirkewwa', [])).toBe('halmaltazebbugcirkewwa');
    expect(foldName('Magyarország Fülöp-szigetek Kőrös Űr', [])).toBe('magyarorszagfulopszigetekkorosur');
    expect(foldName('Latvija Ēģipte Lietuvā Ķīna Ņujorka', [])).toBe('latvijaegiptelietuvakinanujorka');
    expect(foldName('Ąžuolas Ėglė Įvairūs Ųų', [])).toBe('azuolasegleivairusuu');
    expect(foldName('Țara Românească', [])).toBe('tararomaneasca');
    expect(foldName('Ţara Românească Timişoara', [])).toBe(foldName('Țara Românească Timișoara', []));
    expect(foldName('ș ş ț ţ', [])).toBe('sstt');
    expect(countriesNamed('Tara Romaneasca', { articles: [], countries: { RO: ['Ţara Românească'] } })).toEqual(['RO']);
    expect(foldName('Česko Slovenská Słowacja Hrvatska Đakovo Søren Ísland Éire', [])).toBe('ceskoslovenskaslowacjahrvatskadakovosorenislandeire');
  });
});

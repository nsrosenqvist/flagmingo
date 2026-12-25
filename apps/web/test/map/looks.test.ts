// @vitest-environment node
import { answer, answerTyped, startRound, viewOf, type Level, type ModeId, type Round } from '@flags/domain';
import { expect, it } from 'vitest';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { looksOf } from '../../src/presentation/map/looks';
import { mapStatesOf } from '../../src/presentation/screens/play/questionBoard';

const nordics = catalog.regionOf('nordics');
const start = (mode: ModeId, level: Level): Round =>
  startRound({ mode, level, countries: catalog.countries.filter(({ code }) => nordics.countries.includes(code)), region: nordics.id, random: () => 0.3 });
const asked = (round: Round) => viewOf(round).question!;
const wrongOf = (round: Round) => asked(round).options.find(({ code }) => code !== asked(round).code)!.code;
const looks = (round: Round) => looksOf(mapStatesOf(viewOf(round)), [asked(round).code]);

it('shows nothing of a round that is over', () => {
  expect(mapStatesOf({ question: null, answered: null })).toEqual({});
});

it('stripes a country whose name was chosen wrong, and gives the asked one its flag once it is named', () => {
  let round = start('name-country', 'medium');
  const { code } = asked(round);
  const wrong = wrongOf(round);
  expect(looks(round)).toEqual(new Map([[code, 'lit']]));
  round = answer(round, wrong).round;
  expect(looks(round)).toEqual(
    new Map([
      [wrong, 'wrong'],
      [code, 'lit'],
    ]),
  );
  round = answer(round, code).round;
  expect(looks(round)).toEqual(
    new Map([
      [wrong, 'wrong'],
      [code, 'found'],
    ]),
  );
});

it('gives the asked country its flag when its name is written right at the first try', () => {
  let round = start('name-country', 'hard');
  const { code } = asked(round);
  round = answerTyped(round, code, { countries: { [code]: [code] }, articles: [] }).round;
  expect(viewOf(round).question!.options).toEqual([]);
  expect(looks(round)).toEqual(new Map([[code, 'found']]));
});

it('stripes the country of a flag tapped wrong where its flag is asked for', () => {
  let round = start('which-flag', 'easy');
  const { code } = asked(round);
  const wrong = wrongOf(round);
  round = answer(round, wrong).round;
  expect(looks(round)).toEqual(
    new Map([
      [wrong, 'wrong'],
      [code, 'lit'],
    ]),
  );
  round = answer(round, code).round;
  expect(looks(round)).toEqual(
    new Map([
      [wrong, 'wrong'],
      [code, 'found'],
    ]),
  );
});

it('shows every option where the map is the answer, and points the asked one out after two tries', () => {
  let round = start('map-find', 'easy');
  const { code, options } = asked(round);
  const [one, two] = options.filter((option) => option.code !== code).map((option) => option.code);
  expect(Object.keys(mapStatesOf(viewOf(round))).toSorted()).toEqual(options.map((option) => option.code).toSorted());
  round = answer(answer(round, one!).round, two!).round;
  expect(mapStatesOf(viewOf(round))).toMatchObject({ [one!]: 'wrong', [two!]: 'wrong', [code]: 'hint' });
  round = answer(round, code).round;
  expect(mapStatesOf(viewOf(round))[code]).toBe('right');
});

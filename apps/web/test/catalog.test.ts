// @vitest-environment node
import { regionsFor as regionsAtHome, startOf as startIn } from '@flags/app';
import { expect, it } from 'vitest';
import { definitionOf, LEVELS, MODES, type Level, type ModeId } from '@flags/domain';
import { packagedCatalog as catalog } from '../src/infrastructure/countries/packagedCatalog';
import { i18n } from '../src/presentation/i18n';

const { countryOf, loadShapes, nameOf, regionOf } = catalog;
const NORDICS = regionOf('nordics');
const regionsFor = (mode: ModeId, level: Level) => regionsAtHome(mode, level, NORDICS, catalog);
const modesFor = (level: Level) => MODES.filter((mode) => definitionOf(mode, level));
const startOf = (mode: ModeId, level: Level) => startIn(mode, level, catalog);

it('has a place with countries and words for every game', () => {
  for (const level of LEVELS) {
    for (const mode of modesFor(level)) {
      const regions = regionsFor(mode, level);
      expect(regions[0]?.kind, `${mode} ${level}`).toBe(definitionOf(mode, level)!.regions[0]);
      for (const { id, countries } of regions) {
        expect(countries.length).toBeGreaterThan(0);
        expect(i18n.global.te(`regions.${id}`), id).toBe(true);
      }
    }
  }
});

it('lists the player’s home first of the small regions, and the rest in their order', () => {
  const ids = (home: string) => regionsAtHome('map-find', 'easy', regionOf(home), catalog).map(({ id }) => id);
  const nordics = ids('nordics');
  expect(nordics[0]).toBe('nordics');
  const american = ids('north-america-big');
  expect(american[0]).toBe('north-america-big');
  expect(american.slice(1)).toEqual(nordics.filter((id) => id !== 'north-america-big'));
  // A home isn't a continent: the continents keep their order.
  expect(regionsAtHome('explore', 'easy', regionOf('north-america-big'), catalog).slice(0, 7)).toEqual(
    regionsAtHome('explore', 'easy', NORDICS, catalog).slice(0, 7),
  );
});

it('has no place for a game the level doesn’t have', () => {
  expect(regionsFor('name-flag', 'easy')).toEqual([]);
  expect(startOf('name-flag', 'easy')).toBeUndefined();
});

it('starts a game in one of its places where there is no choice of where', () => {
  expect(startOf('pairs', 'easy')?.id).toBe('world');
  expect(startOf('pairs', 'medium')).toBeUndefined();
  expect(startOf('paint', 'hard')?.id).toBe('world');
  for (const level of LEVELS) for (const mode of modesFor(level)) expect(regionsFor(mode, level)).toContain(startOf(mode, level) ?? regionsFor(mode, level)[0]);
});

it('knows its countries and regions, and no others', () => {
  expect(nameOf('SE', 'sv').label).toBe('Sverige');
  expect(() => countryOf('ZZ')).toThrow('ZZ');
  expect(() => regionOf('atlantis')).toThrow('atlantis');
});

it('draws every country, and the land that is only scenery', async () => {
  const codes = (await loadShapes()).features.map((shape) => shape.properties.code);
  expect(regionOf('world').countries.filter((code) => !codes.includes(code))).toEqual([]);
  expect(codes).toContain(null);
});

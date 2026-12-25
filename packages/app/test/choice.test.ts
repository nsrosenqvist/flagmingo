import { describe, expect, it } from 'vitest';
import { countriesOf } from '../src/index';
import { COUNTRIES, HOME, MemoryCatalog, region } from './fixtures';

describe('a game’s countries', () => {
  it('are only the region’s', () => {
    expect(countriesOf({ region: region('SE', 'NL'), home: HOME }, new MemoryCatalog()).map((country) => country.code)).toEqual(['SE', 'NL']);
  });

  it('are as well known as they are to a player at home', () => {
    const catalog = new MemoryCatalog({ countries: COUNTRIES.map((country) => ({ ...country, tier: 3 })) });
    const tiers = countriesOf({ region: region('SE', 'NL'), home: HOME }, catalog).map(({ code, tier }) => [code, tier]);
    expect(tiers).toEqual([
      ['SE', 1],
      ['NL', 3],
    ]);
  });
});

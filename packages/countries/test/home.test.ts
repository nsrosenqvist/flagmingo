import { atHome } from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { COUNTRIES, countryOf, regionOf } from '../src/index';

/** The world as a child at home there finds it (ADR 0003), as a game plays it (`countriesOf` in packages/app). */
const worldFrom = (code: string) => atHome(COUNTRIES, regionOf(countryOf(code).home).countries);
const tierOne = (code: string) =>
  worldFrom(code)
    .filter((country) => country.tier === 1)
    .map((country) => country.code);

/** Tier 1 before ADR 0003: chosen for a child in Sweden. */
const SWEDISH = 'SE NO DK FI IS DE PL GB IE FR ES PT IT GR NL BE CH AT TR HR UA EE LV LT RU US CA MX BR AR EG ZA KE MA CN JP KR IN TH AU NZ JM'.split(' ');

describe('the world’s countries at home', () => {
  it('give a player in Sweden much the same easy rounds as before', () => {
    const now = tierOne('SE');
    // Nothing new: every one was in the old list, and most of the old list still is.
    expect(now.filter((code) => !SWEDISH.includes(code))).toEqual([]);
    expect(now.length).toBeGreaterThanOrEqual(SWEDISH.length * 0.75);
    expect(now).toEqual(expect.arrayContaining(['SE', 'NO', 'DK', 'FI', 'IS']));
    // And what left tier 1 is a step away, on medium.
    const tiers = new Map(worldFrom('SE').map((country) => [country.code, country.tier]));
    for (const code of SWEDISH) expect(tiers.get(code), code).toBeLessThanOrEqual(2);
  });

  it('give a player in the United States their own neighbors, not Sweden’s', () => {
    const now = tierOne('US');
    expect(now).toEqual(expect.arrayContaining(['US', 'CA', 'MX', 'CU']));
    expect(now).not.toContain('SE');
  });

  it('are at home where a device set to them is', () => {
    expect(['GB', 'DE', 'BR', 'IN', 'JM', 'FJ'].map((code) => countryOf(code).home)).toEqual([
      'british-isles-and-neighbors',
      'central-europe',
      'south-america-big',
      'south-asia',
      'caribbean-big',
      'australia-and-neighbors',
    ]);
  });
});

import countries from '../generated/countries.json';
import regions from '../generated/regions.json';
import type { Country, CountryCode, Region } from './index';

/** All 197, by code. */
export const COUNTRIES = countries as unknown as readonly Country[];

/** The world, the six continents, then the small regions. */
export const REGIONS = regions as unknown as readonly Region[];

const byCode = new Map(COUNTRIES.map((country) => [country.code, country]));
const byId = new Map(REGIONS.map((region) => [region.id, region]));

/** Throws for a code that isn't one of the 197: codes come from this package. */
export function countryOf(code: CountryCode): Country {
  const country = byCode.get(code);
  if (country === undefined) throw new RangeError(`No country ${code}`);
  return country;
}

/** Throws for an id that isn't in `REGIONS`. */
export function regionOf(id: string): Region {
  const region = byId.get(id);
  if (region === undefined) throw new RangeError(`No region ${id}`);
  return region;
}

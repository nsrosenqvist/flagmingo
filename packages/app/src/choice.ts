import type { Country, Region } from '@flags/countries';
import { atHome, type Level } from '@flags/domain';
import type { CountryCatalog } from './ports';

/** What every game is started with: a mode's own choice adds its fields to these. */
export interface GameChoice {
  readonly level: Level;
  readonly region: Region;
  /** The player's home region (ADR 0003): its countries are as well known as the world's best known (`countriesOf`). */
  readonly home: Region;
  /** The first game since the player picked it: only that one says, on easy, the place picked (`linesForOpening`). Playing again doesn't. */
  readonly firstRound: boolean;
}

/**
 * The countries a game is played with: the region's, as well known as they are to a player at home in `home`. Their `tier` is the
 * player's from here on, not the world's of the country data.
 */
export function countriesOf({ region, home }: Pick<GameChoice, 'region' | 'home'>, { countries }: Pick<CountryCatalog, 'countries'>): readonly Country[] {
  return atHome(
    countries.filter((country) => region.countries.includes(country.code)),
    home.countries,
  );
}

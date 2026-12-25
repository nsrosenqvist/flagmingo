import {
  acceptedNamesIn,
  COUNTRIES,
  countryNameOf,
  countryOf,
  hasNames,
  LANGUAGES,
  languageOf,
  loadNames,
  LOCALES,
  PAINTABLE_FLAGS,
  REGIONS,
  regionOf,
  shapesToGeoJson,
  SOURCE_LOCALE,
  tooLongForACardIn,
  type ShapeCollection,
} from '@flags/countries';
import type { CountryCatalog, SettingsCatalog } from '@flags/app';
import type { CountryNames } from '../../presentation/gameData';
import type { ScreenCatalog } from '../../presentation/services';
import type { SpokenLanguages } from '../speech/voices';

// Each flag is a file of its own, asked for when it is shown. Inlined, the small ones would weigh on the app's start.
const FLAGS = import.meta.glob<string>('../../../../../packages/countries/generated/flags/*.svg', { query: '?no-inline', import: 'default', eager: true });
const flagByCode = new Map(Object.entries(FLAGS).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.svg'.length).toUpperCase(), url]));

let shapes: ShapeCollection | undefined;

/**
 * The country catalog from the package built into the app (ADR 0007): the one place in the web app that reads `@flags/countries`, its
 * functions as well as its data; elsewhere only its types are imported (tools/architecture holds it). The countries, regions and
 * languages come with the app's start; each language's names, and the shapes, are files of their own, fetched when they are asked for.
 * One object answers everyone; `main.ts` wires it as what each may ask.
 */
export const packagedCatalog: CountryCatalog & SettingsCatalog & ScreenCatalog & CountryNames & SpokenLanguages = {
  countries: COUNTRIES,
  regions: REGIONS,
  paintable: PAINTABLE_FLAGS,
  languages: LANGUAGES,
  locales: LOCALES,
  sourceLocale: SOURCE_LOCALE,
  acceptedNamesIn,
  tooLongForACardIn,
  countryOf,
  regionOf,
  languageOf,
  nameOf: countryNameOf,
  hasNames,
  loadNames,
  flagUrl: (code) => flagByCode.get(code)!,
  loadShapes: async () => (shapes ??= shapesToGeoJson((await import('@flags/countries/shapes')).default)),
};

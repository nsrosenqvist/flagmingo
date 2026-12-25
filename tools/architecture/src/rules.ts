/**
 * The layers and what each may import: the "Imports" column of the flags-architecture skill, held as data. A change here
 * changes what the guard lets through, so it is listed for the merge (scripts/guard-diff.sh, "architecture guard").
 */

/** A module a layer names: a package (its name, or a subpath of it), a folder a path resolves into, or one module. */
export type Target =
  | { readonly package: string }
  /** A module from the repository root, without its extension (a specifier may leave it out). */
  | { readonly module: string }
  /** Paths from the repository root; `ending` narrows it to one kind of file. */
  | { readonly folder: string; readonly ending?: string };

export interface Layer {
  readonly name: string;
  /** The files that are the layer, from the repository root: a folder (ending in `/`) or one file. */
  readonly files: readonly string[];
  /** Files in its folders that are another layer's. */
  readonly except?: readonly string[];
  /** If set, every specifier must be one of these. */
  readonly imports?: readonly Target[];
  /** Specifiers the layer may never have. */
  readonly never?: readonly Target[];
  /** Modules it may import types from, and nothing else: a type is gone when the code runs. With `imports`, the module is there too. */
  readonly typesOnly?: readonly Target[];
  /** Names it may never use in its code (comments and strings aside), with what to do instead. */
  readonly banned?: readonly { readonly name: string; readonly pattern: RegExp }[];
}

/** Where the guard reads: each package's and app's own code, unit tests, end-to-end tests and the scripts of its brand pictures (not the data scripts or tools). */
export const SCANNED = ['packages/*/src', 'packages/*/test', 'apps/*/src', 'apps/*/test', 'apps/*/e2e', 'apps/*/brand'];
export const EXTENSIONS = /\.(?:[cm]?[jt]sx?|vue)$/;

/**
 * The one file of the web app that reads the country data (ADR 0007). Everyone else asks the catalog it is wired as; a function of the
 * package is a value too, with no exception for one that holds no data.
 */
const PACKAGED_CATALOG = 'apps/web/src/infrastructure/countries/packagedCatalog.ts';
const COUNTRY_DATA: Target = { package: '@flags/countries' };
/** What the games and the settings ask of the country data, and the names. */
const GAME_DATA: Target = { module: 'apps/web/src/presentation/gameData' };

/**
 * Every scanned file belongs to at least one layer (a file under no layer fails), so a new package or folder is placed here,
 * with the skill's table, before it passes. A file may be in two: a store is presentation too.
 */
export const LAYERS: readonly Layer[] = [
  {
    name: 'domain',
    files: ['packages/domain/src/'],
    imports: [{ folder: 'packages/domain/src/' }],
  },
  {
    name: 'use cases',
    files: ['packages/app/src/'],
    // Contracts and zod join this list with packages/contracts.
    imports: [{ package: '@flags/domain' }, COUNTRY_DATA, { folder: 'packages/app/src/' }],
    // What a use case knows of countries it asks its port (`CountryCatalog`).
    typesOnly: [COUNTRY_DATA],
    // The ES library typechecks these; a use case takes a port for the clock, randomness and the locale's formats instead.
    banned: [
      { name: 'Date.now', pattern: /\bDate\s*\.\s*now\b/ },
      { name: 'Math.random', pattern: /\bMath\s*\.\s*random\b/ },
      { name: 'new Date', pattern: /\bnew\s+Date\b/ },
      { name: 'Date()', pattern: /(?<!\bnew\s+)(?<![.\w$])Date\s*\(/ },
      { name: 'Intl', pattern: /\bIntl\b/ },
      { name: 'a locale method (localeCompare, toLocale…)', pattern: /\.\s*(?:localeCompare|toLocale\w*)\b/ },
    ],
  },
  {
    name: 'country data',
    files: ['packages/countries/src/'],
    imports: [
      { folder: 'packages/countries/src/' },
      { folder: 'packages/countries/generated/', ending: '.json' },
      // Pure geometry with no I/O: it turns the built TopoJSON into the shapes' GeoJSON (shapesToGeoJson).
      { package: '#topojson-client' },
    ],
  },
  {
    name: 'presentation',
    files: ['apps/web/src/presentation/', 'apps/web/src/App.vue'],
    // Adapters are wired in main.ts; a screen or a store reaches them through the use cases' ports.
    never: [{ folder: 'apps/web/src/infrastructure/' }],
    // The countries come as services (`ScreenCatalog`, `GameData`).
    typesOnly: [COUNTRY_DATA],
    banned: [
      { name: 'localStorage', pattern: /\blocalStorage\b/ },
      { name: 'sessionStorage', pattern: /\bsessionStorage\b/ },
      { name: 'indexedDB', pattern: /\bindexedDB\b/ },
      // `api.fetch(id)` is another object's method; `window.fetch(` and `globalThis.fetch(` are the network.
      { name: 'fetch', pattern: /(?:(?<![.\w$])|(?<=\b(?:window|globalThis|self)\s*\.\s*))fetch\s*\(/ },
      { name: 'XMLHttpRequest', pattern: /\bXMLHttpRequest\b/ },
    ],
  },
  {
    name: 'components',
    files: ['apps/web/src/presentation/screens/', 'apps/web/src/presentation/components/', 'apps/web/src/presentation/map/', 'apps/web/src/App.vue'],
    // A component draws what it is given: a name in words (`useWording`), a country, a flag (`ScreenCatalog`). What a game asks of the
    // data is the game's, and no component may name a country in a language not shown, or fetch one.
    never: [GAME_DATA],
  },
  {
    name: 'stores',
    files: ['apps/web/src/presentation/stores/'],
    // Screen state calls a use case and keeps its answer: no country data, map, component or adapter of its own. Of
    // presentation it takes the words (i18n), the injected ports (services, gameData) and other stores.
    imports: [
      { package: '@flags/app' },
      { package: '@flags/domain' },
      { package: 'pinia' },
      { package: 'vue' },
      { folder: 'apps/web/src/presentation/i18n/' },
      { module: 'apps/web/src/presentation/services' },
      GAME_DATA,
      { folder: 'apps/web/src/presentation/stores/' },
    ],
  },
  {
    name: 'Worker',
    files: ['apps/api/'],
    never: [{ package: '@flags/web' }, { folder: 'apps/web/' }],
  },
  // Adapters and their wiring import anything, but the country data has its own.
  { name: 'adapters', files: ['apps/web/src/infrastructure/', 'apps/web/src/main.ts'], except: [PACKAGED_CATALOG], typesOnly: [COUNTRY_DATA] },
  { name: 'country catalog', files: [PACKAGED_CATALOG] },
  // Placed, with nothing to keep beyond the relative-path rule: unit tests import their package, Vitest and fixtures.
  { name: 'unit tests', files: ['packages/domain/test/', 'packages/countries/test/'] },
  // A use case is tested on the catalog in memory (packages/app/test/fixtures.ts), the web app on the one it is wired with.
  { name: 'tests past the catalog', files: ['packages/app/test/', 'apps/web/test/'], typesOnly: [COUNTRY_DATA] },
  // Run by Playwright, in Node: what they need of the data comes from support/countryData.ts, by the paths in EXCEPTIONS.
  { name: 'end-to-end tests', files: ['apps/web/e2e/'], typesOnly: [COUNTRY_DATA] },
  // Play's images and the link preview, made by Playwright as the end-to-end tests play, and with their data from the same file.
  { name: 'brand pictures', files: ['apps/web/brand/'], typesOnly: [COUNTRY_DATA] },
];

/** A relative specifier that may leave its package, and why. Each must still be needed: one that matches nothing fails. */
export interface Exception {
  readonly file: string;
  readonly specifier: string;
  readonly why: string;
}

const E2E_COUNTRY_DATA = 'apps/web/e2e/support/countryData.ts';
const WHY_E2E =
  'A test plays as someone who knows the answers, which the page never tells. Playwright runs it in Node, which can load neither the wired catalog (its flags are a glob of Vite’s) nor the package by its name (its JSON imports are a bundler’s).';

export const EXCEPTIONS: readonly Exception[] = [
  {
    file: PACKAGED_CATALOG,
    specifier: '../../../../../packages/countries/generated/flags/*.svg',
    why: 'The catalog globs every flag file to load each on demand. A path keeps the glob visible to this guard; an alias in vite.config would hide it.',
  },
  { file: E2E_COUNTRY_DATA, specifier: '../../../../packages/countries/src/paintable.ts', why: WHY_E2E },
  {
    file: E2E_COUNTRY_DATA,
    specifier: '../../../../packages/countries/generated/names/*.json',
    why: `${WHY_E2E} The suite plays in English, the store's screenshots (brand/play) in every language.`,
  },
  {
    file: E2E_COUNTRY_DATA,
    specifier: '../../../../packages/countries/src/locales.ts',
    why: `${WHY_E2E} The store's images are made in the languages asked for, which must be the game's (brand/play/request.ts).`,
  },
  {
    file: E2E_COUNTRY_DATA,
    specifier: '../../../../packages/countries/generated/flags/*.svg',
    why: `${WHY_E2E} The link preview shows flags, which its page is given from the files (brand/play/linkPreview.ts).`,
  },
];

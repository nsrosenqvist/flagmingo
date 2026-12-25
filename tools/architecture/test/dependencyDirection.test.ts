import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { scannedFiles, violations, type SourceFile } from '../src/check.ts';
import { EXCEPTIONS, LAYERS } from '../src/rules.ts';

/**
 * The dependency-direction guard: which layer may import what (the flags-architecture skill's "Imports" column, held in
 * src/rules.ts), no relative path out of a package, and what a layer may never touch. Each rule is shown failing on a file
 * made up here; the real code is then checked against them all.
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** The violations of one made-up file, with no exceptions. */
const of = (path: string, text: string): string[] => violations([{ path, text }], LAYERS, []);

describe('the code', () => {
  const files = scannedFiles(root);

  it('keeps every rule', () => {
    expect(violations(files)).toEqual([]);
  });

  it('is read in every package and app, src, test and e2e', () => {
    for (const folder of [
      'packages/domain/src/',
      'packages/app/test/',
      'packages/countries/src/',
      'apps/web/src/presentation/',
      'apps/web/test/',
      'apps/web/e2e/',
      'apps/api/src/',
    ]) {
      expect(
        files.some(({ path }) => path.startsWith(folder)),
        folder,
      ).toBe(true);
    }
    expect(files.some(({ path }) => path.endsWith('.vue'))).toBe(true);
    expect(files.some(({ path }) => /^packages\/[^/]+\/scripts\/|^tools\//.test(path))).toBe(false);
  });
});

describe('a file', () => {
  it('belongs to a layer, so a new package or folder fails until it is placed', () => {
    expect(of('packages/contracts/src/index.ts', "import { z } from 'zod';\n")).toEqual([
      "packages/contracts/src/index.ts: belongs to no layer; place it in tools/architecture/src/rules.ts, with the skill's table",
    ]);
    expect(of('apps/web/src/router.ts', '')).toHaveLength(1);
    expect(of('apps/web/src/main.tsx', '')).toHaveLength(1);
    expect(of('apps/web/src/main.ts', '')).toEqual([]);
  });
});

describe('a relative path', () => {
  it('may not leave its package, in an import, a glob, a mock or a file next to it', () => {
    expect(of('packages/app/test/round.test.ts', "import { x } from '../../domain/src/index.ts';\n")).toEqual([
      "packages/app/test/round.test.ts:1: '../../domain/src/index.ts' leaves packages/app/ by a relative path; import the package by its name",
    ]);
    expect(of('apps/web/src/presentation/flags.ts', "const all = import.meta.glob('../../../../packages/countries/generated/*.json');\n")).toHaveLength(1);
    expect(of('apps/web/test/a.test.ts', "vi.mock('../../api/src/index.ts');\n")).toHaveLength(1);
    expect(of('apps/web/test/a.test.ts', "const file = new URL('../../../packages/countries/generated/shapes.json', import.meta.url);\n")).toHaveLength(1);
    expect(of('apps/web/test/a.test.ts', 'const table = await import(`../../../packages/countries/generated/names/${locale}.json`);\n')).toEqual([
      "apps/web/test/a.test.ts:1: '../../../packages/countries/generated/names/*.json' leaves apps/web/ by a relative path; import the package by its name",
    ]);
  });

  it('may move anywhere inside its package', () => {
    expect(of('apps/web/test/a.test.ts', "import { App } from '../src/App.vue';\nconst file = new URL('../e2e/x.json', import.meta.url);\n")).toEqual([]);
  });

  it('reads a root-absolute path from its package, which it cannot leave', () => {
    expect(of('apps/web/src/presentation/flags.ts', "const all = import.meta.glob('/../src/infrastructure/*.ts');\n")).toEqual([
      "apps/web/src/presentation/flags.ts:1: presentation may never import '/../src/infrastructure/*.ts'",
    ]);
  });

  it('may leave it where an exception names the file and the path, and the exception must still be needed', () => {
    const catalog: SourceFile = { path: EXCEPTIONS[0]!.file, text: `import.meta.glob('${EXCEPTIONS[0]!.specifier}');\n` };
    const one = EXCEPTIONS.slice(0, 1);
    expect(violations([catalog], LAYERS, one)).toEqual([]);
    expect(violations([{ ...catalog, path: 'apps/web/src/presentation/other.ts' }], LAYERS, one)).toEqual([
      `apps/web/src/presentation/other.ts:1: '${EXCEPTIONS[0]!.specifier}' leaves apps/web/ by a relative path; import the package by its name`,
      `${EXCEPTIONS[0]!.file}: the exception for '${EXCEPTIONS[0]!.specifier}' is no longer needed; remove it`,
    ]);
  });
});

describe('the domain', () => {
  it('imports only its own files', () => {
    expect(of('packages/domain/src/round.ts', "import { pick } from './random.ts';\nimport type { Mode } from './modes';\n")).toEqual([]);
    expect(of('packages/domain/src/round.ts', "import { COUNTRIES } from '@flags/countries';\n")).toEqual([
      "packages/domain/src/round.ts:1: domain may not import '@flags/countries'",
    ]);
    expect(of('packages/domain/src/round.ts', "import { readFileSync } from 'node:fs';\n")).toHaveLength(1);
    expect(of('packages/domain/src/round.ts', "import { x } from '../test/fixtures.ts';\n")).toHaveLength(1);
  });

  it('leaves its tests free to import Vitest', () => {
    expect(of('packages/domain/test/round.test.ts', "import { it } from 'vitest';\nimport { x } from '../src/index.ts';\n")).toEqual([]);
  });
});

describe('a use case', () => {
  it('imports the domain, the countries’ types and its own files', () => {
    expect(
      of(
        'packages/app/src/playRound.ts',
        "import { MODES } from '@flags/domain';\nimport type { Country } from '@flags/countries';\nimport type { Clock } from './ports';\n",
      ),
    ).toEqual([]);
    expect(of('packages/app/src/playRound.ts', "import { ref } from 'vue';\n")).toEqual(["packages/app/src/playRound.ts:1: use cases may not import 'vue'"]);
    expect(of('packages/app/src/playRound.ts', "import { x } from '@flags/web';\n")).toHaveLength(1);
  });

  it('takes the clock, randomness and the formats through a port', () => {
    const code = [
      'const now = Date.now();',
      'const roll = Math.random();',
      'const day = new Date(now);',
      "const words = new Intl.ListFormat('en');",
      'const stamp = Date();',
      'names.sort((a, b) => a.localeCompare(b));',
      'const shown = score.toLocaleString();',
      'const share = done.get(code)! / total; const later = Date.now();',
      '',
    ].join('\n');
    expect(of('packages/app/src/clock.ts', code)).toEqual([
      'packages/app/src/clock.ts:1: use cases may not use Date.now',
      'packages/app/src/clock.ts:8: use cases may not use Date.now',
      'packages/app/src/clock.ts:2: use cases may not use Math.random',
      'packages/app/src/clock.ts:3: use cases may not use new Date',
      'packages/app/src/clock.ts:5: use cases may not use Date()',
      'packages/app/src/clock.ts:4: use cases may not use Intl',
      'packages/app/src/clock.ts:6: use cases may not use a locale method (localeCompare, toLocale…)',
      'packages/app/src/clock.ts:7: use cases may not use a locale method (localeCompare, toLocale…)',
    ]);
    expect(of('packages/app/src/clock.ts', 'const at = clock.Date(); const up = name.toUpperCase();\n')).toEqual([]);
  });

  it('may name them in a comment or a string', () => {
    const code = [
      '// Not Math.random(): the order is a port.',
      '/** Date.now() and new Date() come from the clock. */',
      "const why = 'Intl is the presentation’s';",
      '',
    ].join('\n');
    expect(of('packages/app/src/clock.ts', code)).toEqual([]);
  });
});

describe('the country data’s values', () => {
  const CATALOG = 'apps/web/src/infrastructure/countries/packagedCatalog.ts';
  const NO_VALUES = [
    ['packages/app/src/settings.ts', 'use cases'],
    ['packages/app/test/fixtures.ts', 'tests past the catalog'],
    ['apps/web/src/main.ts', 'adapters'],
    ['apps/web/src/infrastructure/speech/voices.ts', 'adapters'],
    ['apps/web/src/infrastructure/countries/other.ts', 'adapters'],
    ['apps/web/src/presentation/wording.ts', 'presentation'],
    ['apps/web/src/App.vue', 'presentation'],
    ['apps/web/test/wording.test.ts', 'tests past the catalog'],
    ['apps/web/e2e/paint.spec.ts', 'end-to-end tests'],
  ] as const;
  const inFile = (path: string, code: string) => (path.endsWith('.vue') ? `<script setup lang="ts">${code}</script>\n` : code);

  it.each(NO_VALUES)('don’t reach %s, which may take the types', (path, layer) => {
    for (const code of [
      "import { COUNTRIES } from '@flags/countries';",
      "import { COUNTRIES, type Country } from '@flags/countries';",
      "import * as data from '@flags/countries';",
      "import '@flags/countries';",
      "export { languageOf } from '@flags/countries';",
      "export * from '@flags/countries';",
      "const { loadNames } = await import('@flags/countries');",
      "const { loadNames } = await vi.importActual<any>('@flags/countries');",
    ])
      expect(of(path, inFile(path, code)), code).toEqual([`${path}:1: ${layer} may import only types from '@flags/countries'`]);
    expect(of(path, inFile(path, "const shapes = await import('@flags/countries/shapes');"))).toEqual([
      `${path}:1: ${layer} may import only types from '@flags/countries/shapes'`,
    ]);
    for (const code of ["import type { Country } from '@flags/countries';", "import { type Country, type Region as Place } from '@flags/countries';"])
      expect(of(path, inFile(path, code)), code).toEqual([]);
  });

  it('are read by the one catalog that is wired, which is still an adapter', () => {
    expect(of(CATALOG, "import { COUNTRIES } from '@flags/countries';\nconst shapes = await import('@flags/countries/shapes');\n")).toEqual([]);
    expect(of('apps/web/src/presentation/catalog.ts', "import { x } from '../infrastructure/countries/packagedCatalog';\n")).toEqual([
      "apps/web/src/presentation/catalog.ts:1: presentation may never import '../infrastructure/countries/packagedCatalog'",
    ]);
  });
});

describe('the country data', () => {
  it('imports its own files, the generated tables and #topojson-client', () => {
    const code = [
      "import countries from '../generated/countries.json';",
      "import { feature } from '#topojson-client';",
      "import type { Region } from './regions';",
      '',
    ].join('\n');
    expect(of('packages/countries/src/index.ts', code)).toEqual([]);
    expect(of('packages/countries/src/index.ts', "import { feature } from 'topojson-client';\n")).toEqual([
      "packages/countries/src/index.ts:1: country data may not import 'topojson-client'",
    ]);
    expect(of('packages/countries/src/index.ts', "import flag from '../generated/flags/se.svg';\n")).toHaveLength(1);
    expect(of('packages/countries/src/index.ts', "import { TIERS } from '../scripts/curated.ts';\n")).toHaveLength(1);
  });
});

describe('presentation', () => {
  it('never imports an adapter', () => {
    expect(of('apps/web/src/presentation/screens/useMap.ts', "import { LocalStore } from '../../infrastructure/storage/LocalStore';\n")).toEqual([
      "apps/web/src/presentation/screens/useMap.ts:1: presentation may never import '../../infrastructure/storage/LocalStore'",
    ]);
    expect(of('apps/web/src/App.vue', "<script setup>\nimport { LocalStore } from './infrastructure/storage/LocalStore';\n</script>\n")).toHaveLength(1);
    expect(of('apps/web/src/main.ts', "import { LocalStore } from './infrastructure/storage/LocalStore';\n")).toEqual([]);
  });

  it('never reads storage itself, in a component’s script or a store', () => {
    const component = [
      '<template>',
      '  <p>localStorage</p>',
      '</template>',
      '<script setup lang="ts">',
      "const saved = localStorage.getItem('a');",
      '</script>',
      '',
    ].join('\n');
    expect(of('apps/web/src/presentation/screens/Home.vue', component)).toEqual([
      'apps/web/src/presentation/screens/Home.vue:5: presentation may not use localStorage',
    ]);
    expect(of('apps/web/src/presentation/stores/a.ts', 'sessionStorage.clear();\nindexedDB.open(name);\n')).toEqual([
      'apps/web/src/presentation/stores/a.ts:1: presentation may not use sessionStorage',
      'apps/web/src/presentation/stores/a.ts:2: presentation may not use indexedDB',
    ]);
    expect(of('apps/web/src/infrastructure/storage/LocalStore.ts', "localStorage.getItem('a');\n")).toEqual([]);
  });

  it('never calls the network itself', () => {
    expect(of('apps/web/src/presentation/screens/useNews.ts', "const page = await fetch('/api');\nconst old = new XMLHttpRequest();\n")).toEqual([
      'apps/web/src/presentation/screens/useNews.ts:1: presentation may not use fetch',
      'apps/web/src/presentation/screens/useNews.ts:2: presentation may not use XMLHttpRequest',
    ]);
    expect(of('apps/web/src/presentation/screens/useNews.ts', "await window.fetch('/a');\nawait globalThis .fetch('/b');\n")).toEqual([
      'apps/web/src/presentation/screens/useNews.ts:1: presentation may not use fetch',
      'apps/web/src/presentation/screens/useNews.ts:2: presentation may not use fetch',
    ]);
    expect(of('apps/web/src/presentation/screens/useNews.ts', 'const page = await news.fetch(id); const prefetch = () => 1;\n')).toEqual([]);
  });
});

describe('a component', () => {
  it('never reaches what the games and the settings ask of the country data, nor the names', () => {
    for (const [path, specifier] of [
      ['apps/web/src/presentation/screens/play/PairsPlay.vue', '../../gameData'],
      ['apps/web/src/presentation/components/game/FlagImage.vue', '../../gameData.ts'],
      ['apps/web/src/presentation/map/QuizMap.vue', '../gameData'],
      ['apps/web/src/App.vue', './presentation/gameData'],
    ] as const)
      expect(of(path, `<script setup lang="ts">import { useGameData } from '${specifier}';</script>\n`)).toEqual([
        `${path}:1: components may never import '${specifier}'`,
      ]);
    for (const asker of ['session.ts', 'wording.ts', 'stores/settings.ts'])
      expect(of(`apps/web/src/presentation/${asker}`, `import { useGameData } from '${asker.includes('/') ? '..' : '.'}/gameData';\n`), asker).toEqual([]);
  });
});

describe('an end-to-end test', () => {
  it('reads the country data in one file, and nothing else past its package', () => {
    const names = "new URL('../../../packages/countries/generated/names/en-US.json', import.meta.url);\n";
    expect(of('apps/web/e2e/paint.spec.ts', names)).toHaveLength(1);
    const templated = 'new URL(`../../../packages/countries/generated/names/${locale}.json`, import.meta.url);\n';
    expect(of('apps/web/e2e/paint.spec.ts', templated)).toHaveLength(1);
    expect(EXCEPTIONS.filter(({ file }) => file.includes('/e2e/')).map(({ file }) => file)).toEqual(Array(4).fill('apps/web/e2e/support/countryData.ts'));
  });
});

describe('a brand picture’s script', () => {
  it('reads the country data through the end-to-end tests’ file, and only its types by name', () => {
    expect(of('apps/web/brand/play/screens.ts', "import { flagColors } from '../../e2e/support/countryData.ts';\n")).toEqual([]);
    expect(of('apps/web/brand/play/request.ts', "import type { Locale } from '@flags/countries';\n")).toEqual([]);
    expect(of('apps/web/brand/play/request.ts', "import { LOCALES } from '@flags/countries';\n")).toHaveLength(1);
    const flags = 'new URL(`../../../../packages/countries/generated/flags/${code}.svg`, import.meta.url);\n';
    expect(of('apps/web/brand/play/linkPreview.ts', flags)).toHaveLength(1);
  });
});

describe('a store', () => {
  it('imports a use case, the domain, Pinia, Vue, the words, the services and other stores, not the data, the map or a component', () => {
    const code = [
      "import { readSettings } from '@flags/app';",
      "import type { Mode } from '@flags/domain';",
      "import { defineStore } from 'pinia';",
      "import { ref } from 'vue';",
      "import { setLocale } from '../i18n';",
      "import { t } from '../i18n/words.ts';",
      "import { useServices } from '../services';",
      "import { useSettingsStore } from './settings';",
      '',
    ].join('\n');
    expect(of('apps/web/src/presentation/stores/settings.ts', code)).toEqual([]);
    expect(of('apps/web/src/presentation/stores/round.ts', "import { COUNTRIES } from '@flags/countries';\nimport maplibre from 'maplibre-gl';\n")).toEqual([
      "apps/web/src/presentation/stores/round.ts:1: presentation may import only types from '@flags/countries'",
      "apps/web/src/presentation/stores/round.ts:1: stores may not import '@flags/countries'",
      "apps/web/src/presentation/stores/round.ts:2: stores may not import 'maplibre-gl'",
    ]);
    const throughPresentation = [
      "import { countryOf } from '../catalog';",
      "import { MapLibreBoard } from '../map/maplibre/MapLibreBoard';",
      "import Card from '../components/Card.vue';",
      "import { x } from '../servicesOld';",
      '',
    ].join('\n');
    expect(of('apps/web/src/presentation/stores/round.ts', throughPresentation)).toEqual([
      "apps/web/src/presentation/stores/round.ts:1: stores may not import '../catalog'",
      "apps/web/src/presentation/stores/round.ts:2: stores may not import '../map/maplibre/MapLibreBoard'",
      "apps/web/src/presentation/stores/round.ts:3: stores may not import '../components/Card.vue'",
      "apps/web/src/presentation/stores/round.ts:4: stores may not import '../servicesOld'",
    ]);
  });
});

describe('the Worker', () => {
  it('imports nothing from the web app', () => {
    expect(of('apps/api/src/index.ts', "import { flagUrl } from '@flags/web/catalog';\n")).toEqual([
      "apps/api/src/index.ts:1: Worker may never import '@flags/web/catalog'",
    ]);
    expect(of('apps/api/test/index.test.ts', "import { t } from '../../web/src/presentation/i18n';\n")).toEqual([
      "apps/api/test/index.test.ts:1: '../../web/src/presentation/i18n' leaves apps/api/ by a relative path; import the package by its name",
      "apps/api/test/index.test.ts:1: Worker may never import '../../web/src/presentation/i18n'",
    ]);
    expect(of('apps/api/src/index.ts', "import { Hono } from 'hono';\n")).toEqual([]);
  });
});

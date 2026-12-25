import { afterEach } from 'vitest';
import { packagedCatalog as catalog } from '../src/infrastructure/countries/packagedCatalog';
import { i18n, loadLocale } from '../src/presentation/i18n';
import { late } from './support/lateLanguages';

/**
 * English, and Swedish as the language to switch to: fetched before a test, as the app fetches the player's before it starts, so that
 * showing one is then at once. A file that shows others imports `support/everyLanguage.ts`: all 24 are fetched again in every file.
 */
await Promise.all((['en-US', 'sv'] as const).map((locale) => loadLocale(locale, catalog)));

// A test that shows a language not fetched yet would go on in English, and could pass on English words: it fails instead. One asked for
// before the tests, in `beforeAll` or as the file is read, fails the first of them. A language is fetched once its words are in, not its
// names alone: `loadLocale` asks for the names of any whose words are missing.
const { loadNames } = catalog;
Object.assign(catalog, {
  loadNames: (locale: Parameters<typeof loadNames>[0]) => {
    if (!catalog.hasNames(locale) || !i18n.global.availableLocales.includes(locale)) late.push(locale);
    return loadNames(locale);
  },
});
afterEach(() => {
  const asked = new Set(late.splice(0));
  if (asked.size > 0) throw new Error(`Shown before it was fetched: ${[...asked].join(', ')}. Import test/support/everyLanguage.ts.`);
});

import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { loadLocale } from '../../src/presentation/i18n';
import { late } from './lateLanguages';

/** Imported by a test file that shows other languages than English and Swedish (`setup.ts`): each is then shown at once. */
await Promise.all(catalog.locales.map((locale) => loadLocale(locale, catalog)));
late.length = 0;

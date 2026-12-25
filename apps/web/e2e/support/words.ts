import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Locale } from '@flags/countries';

/**
 * The app's words in a locale, read from its locale files, for what drives the app from outside: the e2e suite, and the store images
 * (`brand/play`), whose captions agree with them. Nothing of Playwright's, so that a unit test may read them too.
 */

type Messages = { readonly [key: string]: string | Messages };
type Params = Readonly<Record<string, string | number>>;
/** A locale's words by key, as the screens show them: `t('play.again')`, `t('play.part', { n: 1 })`. */
export type Words = (key: string, params?: Params) => string;

/**
 * Words written as a label, the way the game writes one (`asLabel` in `src/presentation/wording.ts`): "rot" is "Rot", and Greek's
 * "άσπρο" is "Ασπρο". What a button is named by, found exactly: a capital that drops its accent is found by no case-blind match.
 */
export const asLabel = (words: string, locale: Locale): string => words.charAt(0).toLocaleUpperCase(locale) + words.slice(1);

export function wordsOf(locale: Locale): Words {
  const folder = join(import.meta.dirname, '../../src/presentation/i18n/locales', locale);
  const messages: Messages = Object.fromEntries(
    readdirSync(folder)
      .filter((file) => file.endsWith('.json'))
      .map((file) => [basename(file, '.json'), JSON.parse(readFileSync(join(folder, file), 'utf8')) as Messages]),
  );
  return (key, params = {}) => {
    const found = key.split('.').reduce<string | Messages | undefined>((at, part) => (typeof at === 'object' ? at[part] : undefined), messages);
    if (typeof found !== 'string') throw new Error(`No words for ${key} in ${locale}`);
    return found.replace(/\{(\w+)\}/g, (whole, name: string) => String(params[name] ?? whole));
  };
}

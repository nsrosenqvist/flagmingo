import type { Locale } from '@flags/countries';
import { createI18n } from 'vue-i18n';
import type { CountryNames } from '../gameData';
import enUS, { type Messages } from './locales/en-US';
import { pluralRuleOf } from './plural';

// The store names the language through here: stores don't import the countries package (tools/architecture).
export type { Locale, Messages };

/** The locale whose words come with the app, and stand in where another has none: the game's `sourceLocale` (`locales.test.ts`). */
const SOURCE_LOCALE = 'en-US' satisfies Locale;

/** Every other locale's messages, each its own chunk, fetched when the language is chosen. */
const LATER = import.meta.glob<Messages>(['./locales/*/index.ts', '!./locales/en-US/index.ts'], { import: 'default' });

/** The words of `locale`, typed against en-US's (`locales/<tag>/index.ts`). */
export const messagesOf = async (locale: Locale): Promise<Messages> => (locale === SOURCE_LOCALE ? enUS : LATER[`./locales/${locale}/index.ts`]!());

type Leaves<T> = { [K in keyof T & string]: T[K] extends string ? K : `${K}.${Leaves<T[K]>}` }[keyof T & string];
/** Every key there is: `settings.language.title`. */
export type MessageKey = Leaves<Messages>;

export const i18n = createI18n({
  legacy: false,
  locale: SOURCE_LOCALE,
  fallbackLocale: SOURCE_LOCALE,
  messages: { [SOURCE_LOCALE]: enUS } as Record<Locale, Messages>,
  pluralRules: Object.fromEntries([SOURCE_LOCALE, ...Object.keys(LATER).map((path) => path.split('/')[2]!)].map((locale) => [locale, pluralRuleOf(locale)])),
});

/**
 * The words for `key` in the game's language. Read in a template or a computed, it follows the language. With `count`, the message's
 * plural form for it (`plural.ts`).
 */
export function t(key: MessageKey, params: Readonly<Record<string, string | number>> = {}, count?: number): string {
  const translate = i18n.global.t as (key: string, params: object, plural?: number) => string;
  return count === undefined ? translate(key, params) : translate(key, params, count);
}

/**
 * A spoken line as it is heard: the language's own words for the ear (`spoken.heard`), where the bar had no room for them and shows
 * fewer, else what is shown.
 */
export function tHeard(key: `spoken.${string}` & MessageKey, params: Readonly<Record<string, string | number>> = {}): string {
  const heard = key.replace('spoken.', 'spoken.heard.');
  // Asked of the language itself: one without the line says what it shows, never the source's.
  return t(i18n.global.te(heard, currentLocale()) ? (heard as MessageKey) : key, params);
}

/** vue-i18n's composer, as components use it, with keys the compiler checks. */
export const useI18n = (): { readonly t: typeof t } => ({ t });

export const currentLocale = (): Locale => i18n.global.locale.value;

/** Where a language's country names come from. */
type Names = Pick<CountryNames, 'hasNames' | 'loadNames'>;

const isLoaded = (locale: Locale, names: Names): boolean => i18n.global.availableLocales.includes(locale) && names.hasNames(locale);

/**
 * Fetches the words and the country names of `locale`, once. The one place that waits for names: a language is shown only after it, so
 * a game, which is played in the one shown, has its names from the start.
 */
export async function loadLocale(locale: Locale, names: Names): Promise<void> {
  if (isLoaded(locale, names)) return;
  const [messages] = await Promise.all([messagesOf(locale), names.loadNames(locale)]);
  i18n.global.setLocaleMessage(locale, messages);
}

/** How often a language was asked for: a fetch that ends after another ask changes nothing. */
let asks = 0;

/** What came of asking for a language: shown, its words not fetched (the one before still shown), or another asked for since. */
export type Switched = 'shown' | 'failed' | 'overtaken';

/**
 * The language of the text, the names and the voice, at once; `<html lang>` says so to screen readers. A language already fetched
 * comes at once; another once its words and names are here, the old one shown meanwhile. One whose words can't be fetched leaves the
 * old one shown: offline, or on a page left open over a release, where Vite's `vite:preloadError` has the page load again as the new
 * build (`reloadOnceForMissingChunks`). The last ask has the say, even for the same language asked again.
 */
export async function setLocale(locale: Locale, names: Names): Promise<Switched> {
  const ask = ++asks;
  if (!isLoaded(locale, names)) {
    try {
      await loadLocale(locale, names);
    } catch {
      return ask === asks ? 'failed' : 'overtaken';
    }
  }
  if (ask !== asks) return 'overtaken';
  i18n.global.locale.value = locale;
  document.documentElement.lang = locale;
  return 'shown';
}

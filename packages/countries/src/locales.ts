/**
 * The languages the game is in: the 24 official languages of the EU (ADR 0005). The one list of them: the type, the picker, the voice,
 * the country names' build and the words' folders all follow it.
 *
 * In the EU's own order, by each language's name for itself, as the EU's sites and documents list them (Bulgarian as "bălgarski", Greek as
 * "elliniká"): a player looks for their language by the name they know it by, and the order is the one Europeans already meet.
 */
export const LANGUAGES = [
  { locale: 'bg', endonym: 'Български', voice: 'bg-BG', articles: [] },
  { locale: 'es', endonym: 'Español', voice: 'es-ES', articles: ['el', 'la', 'los', 'las'] },
  { locale: 'cs', endonym: 'Čeština', voice: 'cs-CZ', articles: [] },
  { locale: 'da', endonym: 'Dansk', voice: 'da-DK', articles: [] },
  { locale: 'de', endonym: 'Deutsch', voice: 'de-DE', articles: ['der', 'die', 'das'] },
  { locale: 'et', endonym: 'Eesti', voice: 'et-EE', articles: [] },
  { locale: 'el', endonym: 'Ελληνικά', voice: 'el-GR', articles: ['ο', 'η', 'το', 'οι', 'τα'] },
  { locale: 'en-US', endonym: 'English', voice: 'en-US', articles: ['the'] },
  { locale: 'fr', endonym: 'Français', voice: 'fr-FR', articles: ['le', 'la', 'les', 'l’'] },
  { locale: 'ga', endonym: 'Gaeilge', voice: 'ga-IE', articles: ['an', 'na'] },
  { locale: 'hr', endonym: 'Hrvatski', voice: 'hr-HR', articles: [] },
  { locale: 'it', endonym: 'Italiano', voice: 'it-IT', articles: ['il', 'lo', 'la', 'i', 'gli', 'le', 'l’'] },
  { locale: 'lv', endonym: 'Latviešu', voice: 'lv-LV', articles: [] },
  { locale: 'lt', endonym: 'Lietuvių', voice: 'lt-LT', articles: [] },
  { locale: 'hu', endonym: 'Magyar', voice: 'hu-HU', articles: ['a', 'az'] },
  { locale: 'mt', endonym: 'Malti', voice: 'mt-MT', articles: ['il-', 'l-', 'iċ-', 'id-', 'in-', 'ir-', 'is-', 'it-', 'ix-', 'iż-'] },
  { locale: 'nl', endonym: 'Nederlands', voice: 'nl-NL', articles: ['de', 'het'] },
  { locale: 'pl', endonym: 'Polski', voice: 'pl-PL', articles: [] },
  { locale: 'pt-PT', endonym: 'Português', voice: 'pt-PT', articles: ['o', 'a', 'os', 'as'] },
  { locale: 'ro', endonym: 'Română', voice: 'ro-RO', articles: [] },
  { locale: 'sk', endonym: 'Slovenčina', voice: 'sk-SK', articles: [] },
  { locale: 'sl', endonym: 'Slovenščina', voice: 'sl-SI', articles: [] },
  { locale: 'fi', endonym: 'Suomi', voice: 'fi-FI', articles: [] },
  { locale: 'sv', endonym: 'Svenska', voice: 'sv-SE', articles: [] },
] as const satisfies readonly Language[];

export interface Language {
  /** Its tag (BCP 47), the name of its folders: `en-US`, `pt-PT`, `de`. */
  readonly locale: string;
  /** Its name in itself, as the picker shows it to someone who reads only that language: "Deutsch", "Ελληνικά". */
  readonly endonym: string;
  /** The tag of the voices that speak it (BCP 47): `de-DE`. Where the device has none, nothing is said. */
  readonly voice: string;
  /**
   * The articles a country's name may start with when written ("die Schweiz", "l’Italia", "il-Ġermanja"), which the typed answer
   * may have or leave out. One ending in "-" or "’" joins the name. Empty where articles are endings ("Nederländerna") or absent.
   */
  readonly articles: readonly string[];
}

/** A language the game is in, by its tag. */
export type Locale = (typeof LANGUAGES)[number]['locale'];

/**
 * The language the words are written in first, every other translated from it: the one a message missing elsewhere falls back to, and
 * the one played in where the device speaks none of the game's.
 */
export const SOURCE_LOCALE = 'en-US' satisfies Locale;

/** The tags, in the list's order. */
export const LOCALES: readonly Locale[] = LANGUAGES.map(({ locale }) => locale);

/** The language with this tag. */
export const languageOf = (locale: Locale): Language => LANGUAGES.find((language) => language.locale === locale)!;

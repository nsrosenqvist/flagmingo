/** Languages by their tags (BCP 47): which of the game's a device means. */

/** A tag's language, without its region: `pt` for `pt-PT`, and for `pt_BR`, as some devices write it. */
export const languageSubtag = (tag: string): string => tag.toLowerCase().split(/[-_]/)[0]!;

/**
 * Which of the game's languages a tag from the device means, matched by its language alone (`en-GB` is en-US, `pt-BR` is pt-PT, `sv-FI`
 * is Swedish); none for a language the game isn't in (`nb`).
 */
export const localeFor = <L extends string>(tag: string, locales: readonly L[]): L | undefined =>
  locales.find((locale) => languageSubtag(locale) === languageSubtag(tag));

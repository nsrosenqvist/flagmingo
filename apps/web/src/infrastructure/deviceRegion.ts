/**
 * The country the device is set to, from its first language: `sv-SE` is SE, and a language alone is its likeliest country (`sv` is
 * SE, `en` is US). Null without a language, or when the language names no country (`419`, Latin America, gives its language's).
 * Read once, on the device; never sent anywhere (ADR 0003).
 */
export function deviceRegion(languages: readonly string[]): string | null {
  const [first] = languages;
  if (first === undefined) return null;
  try {
    const locale = new Intl.Locale(first);
    const region = locale.maximize().region;
    if (region !== undefined && /^[A-Z]{2}$/.test(region)) return region;
    return new Intl.Locale(locale.language).maximize().region ?? null;
  } catch {
    return null;
  }
}

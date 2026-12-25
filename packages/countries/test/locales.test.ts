import { languageSubtag } from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { LANGUAGES, LOCALES, countryNameOf, hasNames, languageOf, loadNames, namesIn } from '../src/index';

describe('the languages', () => {
  it('are the 24 official languages of the EU, each once, in the EU’s order', () => {
    expect(LOCALES).toEqual([
      'bg',
      'es',
      'cs',
      'da',
      'de',
      'et',
      'el',
      'en-US',
      'fr',
      'ga',
      'hr',
      'it',
      'lv',
      'lt',
      'hu',
      'mt',
      'nl',
      'pl',
      'pt-PT',
      'ro',
      'sk',
      'sl',
      'fi',
      'sv',
    ]);
    expect(new Set(LANGUAGES.map(({ endonym }) => endonym)).size).toBe(24);
  });

  it('are each a language of their own, so a device’s tag matches one of them at most', () => {
    expect(new Set(LOCALES.map(languageSubtag)).size).toBe(LOCALES.length);
  });

  it('each have a voice in their own language', () => {
    for (const { locale, voice } of LANGUAGES) expect(languageSubtag(voice), locale).toBe(languageSubtag(locale));
    expect(languageOf('pt-PT')).toEqual({ locale: 'pt-PT', endonym: 'Português', voice: 'pt-PT', articles: ['o', 'a', 'os', 'as'] });
  });
});

describe('the names', () => {
  it('are loaded one language at a time, and asked for only once loaded', async () => {
    expect(hasNames('mt')).toBe(false);
    expect(() => namesIn('mt')).toThrow('The names in mt aren’t loaded');
    await loadNames('mt');
    await loadNames('mt');
    expect(hasNames('mt')).toBe(true);
    expect(namesIn('mt').SE).toBe(countryNameOf('SE', 'mt'));
    expect(() => countryNameOf('XX', 'mt')).toThrow(RangeError);
  });
});

// @vitest-environment node
import type { Locale } from '@flags/countries';
import { describe, expect, it } from 'vitest';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { spokenIn as tagOf, voiceFor as voiceSpeaking, type VoiceFacts } from '../../src/infrastructure/speech/voices';

const spokenIn = (locale: Locale) => tagOf(locale, catalog);
/** The device's voice for a language, as the speakers ask for it. */
const voiceFor = <Voice extends VoiceFacts>(voices: readonly Voice[], locale: Locale) => voiceSpeaking(voices, spokenIn(locale));
const voice = (lang: string, localService = true, name = lang, quality?: number) => ({ lang, localService, name, quality }) as VoiceFacts & { name: string };

describe('the voice for a language', () => {
  it('is the exact tag’s, the device’s own before one from the network', () => {
    expect(voiceFor([voice('en-GB'), voice('en-US', false, 'network'), voice('en_US', true, 'own')], 'en-US')?.name).toBe('own');
  });

  it('is another country’s of the same language, or none', () => {
    expect(voiceFor([voice('de-DE'), voice('sv-FI')], 'sv')?.lang).toBe('sv-FI');
    expect(voiceFor([voice('de-DE')], 'sv')).toBeNull();
  });

  it('is the best sounding of the device’s own, where the device rates them, else the first listed', () => {
    const rated = [voice('sv-SE', true, 'plain', 300), voice('sv-SE', false, 'online', 500), voice('sv-SE', true, 'fine', 400)];
    expect(voiceFor(rated, 'sv')?.name).toBe('fine');
    expect(voiceFor([voice('sv-SE', true, 'first'), voice('sv-SE', true, 'second')], 'sv')?.name).toBe('first');
  });

  it('is never another language’s: a device without one says nothing', () => {
    const device = [voice('en-US'), voice('de-DE'), voice('pt-BR'), voice('sr-RS'), voice('nb-NO')];
    expect(voiceFor(device, 'mt')).toBeNull();
    expect(voiceFor(device, 'hr')).toBeNull();
    expect(voiceFor(device, 'da')).toBeNull();
    expect(voiceFor(device, 'pt-PT')?.lang).toBe('pt-BR');
    expect(voiceFor([voice('el-GR'), voice('bg-BG')], 'el')?.lang).toBe('el-GR');
  });

  it.each(catalog.locales)('in %s is found by the tag its voices have', (locale) => {
    const others = catalog.locales.filter((other) => other !== locale).map((other) => voice(spokenIn(other)));
    expect(voiceFor([...others, voice(spokenIn(locale), true, 'it')], locale)?.name).toBe('it');
    expect(voiceFor(others, locale)).toBeNull();
  });
});

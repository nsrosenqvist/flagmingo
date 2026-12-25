// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAPTIONS, SHOTS, captionsOf } from '../brand/play/captions.ts';
import { wordsOf } from '../e2e/support/words.ts';
import { packagedCatalog } from '../src/infrastructure/countries/packagedCatalog';

const LOCALES = packagedCatalog.locales;

// The captions over Google Play's screenshots (brand/README.md): every locale of the game has them, for every shot.
describe("the store screenshots' captions", () => {
  it('are a file for each locale of the game, and no other', () => {
    const files = readdirSync(CAPTIONS).map((file) => file.replace(/\.json$/, ''));
    expect(files.toSorted()).toEqual(LOCALES.toSorted());
  });

  it.each(LOCALES)('%s has one for every shot', (locale) => {
    const captions = captionsOf(locale);
    expect(Object.keys(captions)).toEqual(SHOTS.map(({ shot }) => shot));
  });

  it.each(LOCALES)("%s names a shot after its game where the caption is the game's name, rather than copying it", (locale) => {
    const t = wordsOf(locale);
    const captions = captionsOf(locale);
    for (const entry of SHOTS) {
      if ('game' in entry && !('named' in entry) && captions[entry.shot] === t(`modes.${entry.game}`)) {
        expect(captionsFile(locale)[entry.shot], `${locale}: ${entry.shot}`).toEqual({ game: entry.game });
      }
    }
  });

  it('are in en-US as the owner wrote them', () => {
    expect(captionsOf('en-US')).toEqual({
      home: 'Flags and maps, from easy to hard',
      flag: 'Find the flag',
      map: 'Find it on the map',
      paint: 'Color the flag',
      pairs: 'Find the pairs',
      end: 'See every flag you found',
    });
  });
});

function captionsFile(locale: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(CAPTIONS, `${locale}.json`), 'utf8')) as Record<string, unknown>;
}

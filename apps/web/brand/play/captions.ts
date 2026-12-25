import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ModeId } from '@flags/domain';
import type { Locale } from '@flags/countries';
import { wordsOf } from '../../e2e/support/words.ts';

/**
 * The screenshots, in Play's order, and the caption over each. A caption isn't the app's text, so it isn't in the app's namespaces: it is
 * in `captions/<locale>.json`, one file per locale. Where a caption is simply its game's name, it is read from the app's own locale files
 * (`modes.json`), never copied: a file names the game instead (`{ "game": "pairs" }`), and the flag question and color the flag always do.
 */
export const SHOTS = [
  { shot: 'home', file: '1-home' },
  { shot: 'flag', file: '2-flag-question', game: 'find-flag', named: true },
  { shot: 'map', file: '3-map-question', game: 'map-find' },
  { shot: 'paint', file: '4-color-the-flag', game: 'paint', named: true },
  { shot: 'pairs', file: '5-pairs', game: 'pairs' },
  { shot: 'end', file: '6-round-end' },
] as const satisfies readonly { shot: string; file: string; game?: ModeId; named?: true }[];

export type Shot = (typeof SHOTS)[number]['shot'];
type Entry = (typeof SHOTS)[number];

/** The shots a locale's file has a caption for: all but those named by their game. */
export const WRITTEN = SHOTS.filter((entry): entry is Exclude<Entry, { named: true }> => !('named' in entry)).map(({ shot }) => shot);

/** Where the caption files are. */
export const CAPTIONS = join(import.meta.dirname, 'captions');

/** What a caption file holds for a shot: its words, or the name of the shot's own game. */
type Written = string | { readonly game: ModeId };

/** A locale's captions, by shot. Throws on a missing file, a missing or extra shot, an empty caption, or a game not the shot's own. */
export function captionsOf(locale: Locale): Readonly<Record<Shot, string>> {
  const path = join(CAPTIONS, `${locale}.json`);
  let file: Readonly<Record<string, Written>>;
  try {
    file = JSON.parse(readFileSync(path, 'utf8')) as Readonly<Record<string, Written>>;
  } catch (error) {
    throw new Error(`No captions for ${locale} (brand/play/captions/${locale}.json)`, { cause: error });
  }
  const extra = Object.keys(file).filter((shot) => !WRITTEN.some((written) => written === shot));
  if (extra.length > 0) throw new Error(`${locale}: captions for no shot: ${extra.join(', ')}`);
  const t = wordsOf(locale);
  const nameOf = (entry: Entry): string => {
    if (!('game' in entry)) throw new Error(`${locale}: ${entry.shot} has no game to be named after`);
    return t(`modes.${entry.game}`);
  };
  return Object.fromEntries(
    SHOTS.map((entry) => {
      if ('named' in entry) return [entry.shot, nameOf(entry)];
      const written = file[entry.shot];
      if (written === undefined) throw new Error(`${locale}: no caption for ${entry.shot}`);
      if (typeof written === 'string') {
        if (written.trim() === '') throw new Error(`${locale}: an empty caption for ${entry.shot}`);
        return [entry.shot, written];
      }
      if (!('game' in entry) || written.game !== entry.game) throw new Error(`${locale}: ${entry.shot} is named after a game not its own`);
      return [entry.shot, nameOf(entry)];
    }),
  ) as Record<Shot, string>;
}

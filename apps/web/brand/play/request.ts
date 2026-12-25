import type { Locale } from '@flags/countries';
import { LOCALES } from '../../e2e/support/countryData.ts';
import { SHOTS, type Shot } from './captions.ts';

/** What `store.sh` asks for, in its environment: it keeps the defaults, so nothing here has one. */

/** The folder to write the images in, under one folder per locale. */
export function requestedOut(): string {
  const out = process.env['STORE_OUT'];
  if (!out) throw new Error('No STORE_OUT: run ../store.sh or ../link-preview.sh');
  return out;
}

/** The locales `store.sh` asks for in STORE_LOCALES, separated by spaces or commas; `all` is every one the game is in. */
export function requestedLocales(): readonly Locale[] {
  const asked = process.env['STORE_LOCALES'];
  if (asked === undefined) throw new Error('No STORE_LOCALES: run ../store.sh');
  const names = asked.split(/[\s,]+/).filter((name) => name !== '');
  if (names.includes('all')) return LOCALES;
  const unknown = names.filter((name) => !LOCALES.some((locale) => locale === name));
  if (unknown.length > 0) throw new Error(`Not a locale of the game: ${unknown.join(', ')}. It has ${LOCALES.join(', ')}.`);
  return names as Locale[];
}

/** The device a player in that language has: `sv` is Swedish in Sweden, so the game's default home is the player's (ADR 0003). */
export const deviceLanguageOf = (locale: Locale): string => {
  const { language, region } = new Intl.Locale(locale).maximize();
  return region === undefined ? language : `${language}-${region}`;
};

/** Whether the screenshots carry their captions (`STORE_CAPTIONS=on`), or are the bare screens (`off`, `store.sh --no-captions`). */
export function requestedCaptions(): boolean {
  const asked = process.env['STORE_CAPTIONS'];
  if (asked !== 'on' && asked !== 'off') throw new Error(`STORE_CAPTIONS is on or off, not ${asked}: run ../store.sh`);
  return asked === 'on';
}

/**
 * The screenshots `store.sh` asks for in STORE_SHOTS (`--shots`), by their names in captions.ts, separated by spaces or commas: `all` is
 * every one, and the feature graphic with them. Fewer remake only those over a locale's earlier ones, as after a change one screen shows.
 */
export function requestedShots(): readonly Shot[] {
  const asked = process.env['STORE_SHOTS'];
  if (asked === undefined) throw new Error('No STORE_SHOTS: run ../store.sh');
  const names = asked.split(/[\s,]+/).filter((name) => name !== '');
  if (names.includes('all')) return SHOTS.map(({ shot }) => shot);
  const unknown = names.filter((name) => !SHOTS.some(({ shot }) => shot === name));
  if (unknown.length > 0 || names.length === 0) {
    throw new Error(`Not a screenshot: ${unknown.join(', ') || '(none)'}. There are ${SHOTS.map(({ shot }) => shot).join(', ')}, or all.`);
  }
  return names as Shot[];
}

/** Whether every picture of a locale is asked for, the feature graphic among them, rather than some of its screenshots. */
export const requestedWhole = (): boolean => requestedShots().length === SHOTS.length;

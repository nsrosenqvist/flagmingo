// @vitest-environment node
import { dealtInPairs, definitionOf } from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { packagedCatalog as catalog } from '../src/infrastructure/countries/packagedCatalog';
import { gridFor } from '../src/presentation/components/game/boardGrid';
import { leastCard } from '../src/presentation/components/game/nameFit';
import { NAME_LINES, NAME_TYPE, PAIRS_INSET, pairsCards } from '../src/presentation/components/game/pairsBoard';
import cardType from './support/cardType.json';
import './support/everyLanguage';
import { widthIn } from './support/typeWidth';

/** A text's width in a card's type (`NAME_TYPE`), rounded up as the board's canvas rounds it (`measureIn`). */
const cardWidth = widthIn(cardType);
const measure = (text: string): number => Math.ceil(cardWidth(text));
/**
 * The line height of a card's type: `NAME_TYPE`'s `leading-<n>`, n × 4 px. 16 px type on 20 px lines, three of them inside the card's
 * padding and border.
 */
const LINE_HEIGHT = Number(/\bleading-(\d+)\b/.exec(NAME_TYPE)?.[1]) * 4;
/** The smallest pairs board: a 360 × 640 phone's, measured in Chromium (the shots of pairs on hard). */
const SMALLEST = { width: 328, height: 442 };

describe('a name on a pairs card', () => {
  it('is measured as Chromium draws it, its characters’ widths summed', () => {
    // Inter's kerning narrows a Greek line by a little more than a Latin one; the sum errs on the side of a name too long.
    for (const [line, width] of Object.entries(cardType.sentences)) expect(Math.abs(cardWidth(line) / width - 1), line).toBeLessThan(0.015);
  });

  // A game whose cards show names lays them out for the longest it can deal. A name that takes more than three lines on the smallest
  // board's card is left out of the game, by the language's data (`tooLongForACard` in packages/countries' curated files), and no other.
  it.each(catalog.locales)('%s leaves out of a game with names exactly those too long for the smallest board’s card', async (locale) => {
    await catalog.loadNames(locale);
    const hyphenated = (code: string) => catalog.nameOf(code, locale).hyphenated;
    const least = (codes: readonly string[]) => leastCard(codes.map(hyphenated), { lines: NAME_LINES, lineHeight: LINE_HEIGHT, inset: PAIRS_INSET }, measure);
    const tooLong = catalog.tooLongForACardIn(locale);
    const dealt = dealtInPairs('hard', catalog.countries, tooLong).map(({ code }) => code);
    const definition = definitionOf('pairs', 'hard');
    const pairs = definition?.play === 'pairs' ? definition.pairs : 0;
    const { card } = gridFor(SMALLEST, pairsCards(2 * pairs, least(dealt)));
    const over = catalog.countries.map(({ code }) => code).filter((code) => least([code]).width > card!.width);
    expect(over.map((code) => `${code} ${hyphenated(code).replaceAll('\u00AD', '|')}`)).toEqual(
      tooLong.map((code) => `${code} ${hyphenated(code).replaceAll('\u00AD', '|')}`),
    );
  });
});

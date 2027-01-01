import { definitionOf, type CardFace, type CountryFacts, type Level } from './modes';
import { askable, asked, lookAlike, NO_GAMES_YET, type EarlierGames } from './pool';
import { shuffled, type Random } from './random';

/** The game of pairs: cards face down, two turned at a time. */

interface Card {
  readonly code: string;
  readonly face: CardFace;
}

/** A game being played. Plain data: every step answers a new one. Show `viewOfPairs` it, not its fields. */
export interface PairsGame {
  readonly level: Level;
  readonly cards: readonly Card[];
  /** The cards turned up and not matched, by index: none, one, or two unlike ones. */
  readonly up: readonly number[];
  /** The countries matched, in the order they were. */
  readonly matched: readonly string[];
  readonly turns: number;
  readonly scored: boolean;
  readonly over: boolean;
}

export interface PairsView {
  readonly level: Level;
  readonly cards: readonly CardView[];
  /** The countries matched, in the order they were, and how many pairs there are. */
  readonly matched: readonly string[];
  readonly pairs: number;
  /** Two cards turned is a turn. Null on easy, which doesn't count. */
  readonly turns: number | null;
  /** After the last pair, once it is settled: the screen has time to show it. */
  readonly over: boolean;
}

export interface CardView {
  /** For drawing the card's other side. Nothing may tell it while the card is down: no label, no name in the page. */
  readonly code: string;
  readonly face: CardFace;
  readonly state: 'down' | 'up' | 'matched';
}

/** What a card turned came to. `ignored`: a card already up or matched, or a game that is over. */
export type PairsOutcome =
  | { readonly kind: 'turned'; readonly code: string; readonly face: CardFace }
  | { readonly kind: 'matched'; readonly code: string; readonly face: CardFace }
  | { readonly kind: 'unlike'; readonly code: string; readonly face: CardFace }
  | { readonly kind: 'ignored' };

/**
 * Deals a game of pairs. `tooLongForACard` are the countries whose name doesn't fit on a card, by code: the language's, which the
 * caller knows and the domain doesn't.
 */
export function startPairs({
  level,
  countries,
  tooLongForACard,
  earlier = NO_GAMES_YET,
  random,
}: {
  level: Level;
  countries: readonly CountryFacts[];
  tooLongForACard: readonly string[];
  /** What was met before: the pairs are drawn by it. A first game's without it. */
  earlier?: EarlierGames;
  random: Random;
}): PairsGame {
  const definition = definitionOf('pairs', level);
  if (definition?.play !== 'pairs') throw new RangeError(`no pairs at ${level}`);
  const pool = askable(dealtInPairs(level, countries, tooLongForACard), definition.tiers, definition.pairs, earlier, random);
  // Two flags that look alike would be a pair that isn't one: they share a game only where there are no others.
  // A miss is of a question, which turning cards doesn't ask: none comes back here.
  const chosen = asked(pool, definition.pairs, { ...earlier, missed: [] }, random, lookAlike);
  const cards = chosen.flatMap(({ code }) => definition.faces.map((face) => ({ code, face })));
  return { level, cards: shuffled(cards, random), up: [], matched: [], turns: 0, scored: definition.scored, over: cards.length === 0 };
}

/**
 * The countries a game of pairs at a level may deal: all of them where its cards show flags only, and all but those whose name is too
 * long for a card (`tooLongForACard`, by code) where a card shows a name.
 */
export function dealtInPairs<C extends { readonly code: string }>(level: Level, countries: readonly C[], tooLongForACard: readonly string[]): C[] {
  const definition = definitionOf('pairs', level);
  if (definition?.play !== 'pairs' || !definition.faces.includes('name')) return [...countries];
  return countries.filter(({ code }) => !tooLongForACard.includes(code));
}

/** Turns a card up. With two unlike ones still up, they are turned back first. */
export function turn(game: PairsGame, cardIndex: number): { game: PairsGame; outcome: PairsOutcome } {
  const card = game.cards[cardIndex];
  if (!card || game.up.includes(cardIndex) || game.matched.includes(card.code)) return { game, outcome: { kind: 'ignored' } };
  const settled = game.up.length === 2 ? settle(game) : game;
  const first = settled.up[0];
  if (first === undefined) return { game: { ...settled, up: [cardIndex] }, outcome: { kind: 'turned', ...card } };
  const turns = settled.turns + 1;
  if (settled.cards[first]!.code !== card.code) return { game: { ...settled, turns, up: [first, cardIndex] }, outcome: { kind: 'unlike', ...card } };
  return { game: { ...settled, turns, up: [], matched: [...settled.matched, card.code] }, outcome: { kind: 'matched', ...card } };
}

/** After a pause: two unlike cards are turned back, and a game whose pairs are all found is over. Otherwise nothing changes. */
export function settle(game: PairsGame): PairsGame {
  if (game.up.length === 2) return { ...game, up: [] };
  return !game.over && game.matched.length * 2 === game.cards.length ? { ...game, over: true } : game;
}

export function viewOfPairs(game: PairsGame): PairsView {
  return {
    level: game.level,
    cards: game.cards.map((card, index) => ({ ...card, state: game.matched.includes(card.code) ? 'matched' : game.up.includes(index) ? 'up' : 'down' })),
    matched: game.matched,
    pairs: game.cards.length / 2,
    turns: game.scored ? game.turns : null,
    over: game.over,
  };
}

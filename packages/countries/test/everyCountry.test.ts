import {
  answer,
  atHome,
  colorsOf,
  definitionOf,
  earlierGames,
  fitsAFinger,
  flyTo,
  goOnFrom,
  land,
  next,
  NO_PROGRESS,
  paintPart,
  pickColor,
  settlePaint,
  startPaint,
  startPairs,
  startRound,
  startTrip,
  turn,
  turnTicket,
  viewOf,
  viewOfPaint,
  viewOfPairs,
  withPaint,
  withPairs,
  withRound,
  withTrip,
  type FlagDesign,
  type Level,
  type PaintDefinition,
  type Progress,
  type Random,
} from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { COUNTRIES, countryOf, PAINTABLE_FLAGS, regionOf } from '../src/index';

/** Whether games go through the real regions' countries: how many a level asks about, and which look alike, is the country data's. */

const DESIGNS: readonly FlagDesign[] = PAINTABLE_FLAGS;
const SEEDS = [1, 2, 3, 4, 5, 6];

/** Chance with a seed (Lehmer's): the same one plays the same games. */
function seeded(seed: number): Random {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

/** A region as a child at home in Sweden plays it. */
const countriesIn = (region: string) =>
  atHome(
    COUNTRIES.filter(({ code }) => regionOf(region).countries.includes(code)),
    regionOf(countryOf('SE').home).countries,
  );

interface Game {
  readonly asked: readonly string[];
  readonly after: Progress;
}

/** A round of questions, each missed at first with the chance `misses`. */
function round(region: string, level: Level, before: Progress, random: Random, misses: number): Game {
  let game = startRound({ mode: 'find-flag', level, countries: countriesIn(region), region, random, earlier: earlierGames(before) });
  const asked: string[] = [];
  for (let { question } = viewOf(game); question !== null; { question } = viewOf(game)) {
    const { code, options } = question;
    asked.push(code);
    if (random() < misses) game = answer(game, options.find((option) => option.code !== code)!.code).round;
    game = next(answer(game, code).round);
  }
  return { asked, after: withRound(before, game) };
}

function pairs(region: string, level: Level, before: Progress, random: Random): Game {
  let game = startPairs({ level, countries: countriesIn(region), tooLongForACard: [], random, earlier: earlierGames(before) });
  const asked = [...new Set(viewOfPairs(game).cards.map(({ code }) => code))];
  for (const code of asked) for (const [index, card] of game.cards.entries()) if (card.code === code) game = turn(game, index).game;
  return { asked, after: withPairs(before, game) };
}

function paint(region: string, level: Level, before: Progress, random: Random): Game {
  let game = startPaint({ level, countries: countriesIn(region), designs: DESIGNS, random, earlier: earlierGames(before) });
  const asked = game.flags.map(({ design }) => design.code);
  // The layout chosen for it, where a level asks for one: what is under test is which flags come.
  for (game = { ...game, stage: 'paint' }; !viewOfPaint(game).over; game = { ...settlePaint(game), stage: 'paint' }) {
    for (const [part, color] of colorsOf(game.flags[game.at]!.design).entries()) game = paintPart(pickColor(game, color).game, part).game;
  }
  return { asked, after: withPaint(before, game) };
}

/** `count` games one after another, as a player's. */
function played(count: number, seed: number, play: (before: Progress, random: Random) => Game): (readonly string[])[] {
  const random = seeded(seed);
  let progress = NO_PROGRESS;
  return Array.from({ length: count }, () => {
    const { asked, after } = play(progress, random);
    progress = after;
    return asked;
  });
}

/** The countries a level asks about. */
const askedAt = (region: string, level: Level) =>
  countriesIn(region)
    .filter(({ tier }) => definitionOf('find-flag', level)!.tiers.includes(tier))
    .map(({ code }) => code);
const metIn = (games: readonly (readonly string[])[]) => [...new Set(games.flat())].sort();
const sharedBy = (one: readonly string[], other: readonly string[]) => one.filter((code) => other.includes(code)).length;

describe.each(['europe', 'world'])('games one after another, %s', (region) => {
  describe.each(['medium', 'hard'] as const)('%s', (level) => {
    const all = askedAt(region, level).sort();
    const length = 10;
    const fewest = Math.ceil(all.length / length);

    it('meet every country in as few games as there can be, and again and again, where nothing is missed', () => {
      for (const seed of SEEDS) {
        const games = played(4 * fewest, seed, (before, random) => round(region, level, before, random, 0));
        expect(metIn(games.slice(0, fewest))).toEqual(all);
        // From any game on: one country is kept waiting a game longer than the rest at the most.
        for (let from = 1; from + fewest < games.length; from++) expect(metIn(games.slice(from, from + fewest + 1)), `from ${from}`).toEqual(all);
      }
    });

    it.each([0.3, 1])('meet every country though some are missed and come again (chance %d), in the games their third leaves', (misses) => {
      // Those missed take up to a third of a game: the rest of it goes on through the others.
      const most = Math.ceil(all.length / (length - Math.floor(length / 3))) + 1;
      for (const seed of SEEDS) expect(metIn(played(most, seed, (before, random) => round(region, level, before, random, misses)))).toEqual(all);
    });

    it('share no more countries with the one before than they must, and aren’t the same few games over and over', () => {
      const mustShare = Math.max(0, 2 * length - all.length);
      for (const seed of SEEDS) {
        const games = played(30, seed, (before, random) => round(region, level, before, random, 0));
        for (const [index, asked] of games.slice(1).entries()) expect(sharedBy(asked, games[index]!)).toBe(mustShare);
        expect(new Set(games.map((asked) => [...asked].sort().join(' '))).size).toBe(games.length);
      }
    });

    it('share only those missed, up to a third, where some were', () => {
      for (const seed of SEEDS) {
        const games = played(30, seed, (before, random) => round(region, level, before, random, 0.3));
        for (const [index, asked] of games.slice(1).entries()) expect(sharedBy(asked, games[index]!)).toBeLessThanOrEqual(Math.floor(length / 3));
      }
    });
  });
});

/** The countries of a region in the order they join on easy: the best known first, and the largest of those first. Always the same. */
const joiningOrder = (region: string) => {
  const countries = countriesIn(region);
  return [1, 2, 3].flatMap((tier) =>
    countries
      .filter((country) => country.tier === tier)
      .sort((a, b) => a.rank - b.rank)
      .map(({ code }) => code),
  );
};
/** Progress with these found in some game before it was kept in which. */
const foundBefore = (codes: readonly string[]): Progress => ({
  ...NO_PROGRESS,
  rounds: 9,
  countries: Object.fromEntries(codes.map((code) => [code, { found: 1, missed: null, met: 0, foundOnEasy: false }])),
});

it('the first to join in Europe on easy are large, for they are found and remembered more easily', () => {
  let progress = NO_PROGRESS;
  const random = seeded(1);
  const first = askedAt('europe', 'easy');
  const joined: string[][] = [];
  while (joined.length < 5) {
    const { asked, after } = round('europe', 'easy', progress, random, 0);
    const fresh = asked.filter((code) => !first.includes(code) && !joined.flat().includes(code));
    if (fresh.length > 0) joined.push(fresh.sort());
    progress = after;
  }
  expect(joined).toEqual([
    ['PL', 'UA'],
    ['BY', 'RO'],
    ['BG', 'HU'],
    ['AT', 'CZ'],
    ['IE', 'RS'],
  ]);
});

describe.each(['europe', 'world', 'oceania'])('easy games one after another, %s', (region) => {
  const order = joiningOrder(region);
  const first = Math.max(5, askedAt(region, 'easy').length);
  const fewest = Math.ceil(first / 5);
  // The best known, and then two more a game at the most.
  const all = fewest + Math.ceil((order.length - first) / 2);

  it('go through the best known, and then bring two more a game, until every country has come', () => {
    for (const seed of SEEDS) {
      const games = played(all + 2, seed, (before, random) => round(region, 'easy', before, random, 0));
      expect(metIn(games.slice(0, fewest))).toEqual(order.slice(0, first).sort());
      expect(metIn(games)).toEqual([...order].sort());
    }
  });

  it.each([0, 0.5])('never ask about more than two new ones in a game, nor out of their order, whatever is missed (chance %d)', (misses) => {
    for (const seed of SEEDS) {
      const met = new Set(order.slice(0, first));
      let open = first;
      for (const asked of played(all + 2, seed, (before, random) => round(region, 'easy', before, random, misses))) {
        const strangers = asked.filter((code) => !met.has(code));
        expect(strangers.length).toBeLessThanOrEqual(2);
        for (const code of strangers) met.add(code);
        open = Math.max(open, ...asked.map((code) => order.indexOf(code) + 1));
        expect(open).toBeLessThanOrEqual(met.size + 1);
      }
    }
  });

  it('bring two to a child who had found the first ones before any joined, and no more however many were found elsewhere', () => {
    for (const seed of SEEDS) {
      const { asked } = round(region, 'easy', foundBefore(order.slice(0, first)), seeded(seed), 0);
      const joined = order.slice(first, first + 2);
      expect(asked.filter((code) => order.indexOf(code) >= first).sort()).toEqual([...joined].sort());
      const games = played(1, seed, (_, random) => round(region, 'easy', foundBefore(order), random, 0));
      for (const code of games.flat()) expect(order.indexOf(code)).toBeLessThan(first + 2);
    }
  });

  it('offer as many flags that are clearly apart when all have joined as at first', () => {
    const facts = countriesIn(region);
    const factsOf = (code: string) => facts.find((country) => country.code === code)!;
    const everyone: Progress = {
      ...NO_PROGRESS,
      countries: Object.fromEntries(order.map((code) => [code, { found: 1, missed: null, met: 0, foundOnEasy: true }])),
    };
    for (const before of [NO_PROGRESS, foundBefore(order.slice(0, first)), everyone]) {
      for (const seed of SEEDS) {
        const random = seeded(seed);
        let game = startRound({ mode: 'find-flag', level: 'easy', countries: facts, region, random, options: 4, earlier: earlierGames(before) });
        for (let { question } = viewOf(game); question !== null; { question } = viewOf(game)) {
          const answered = factsOf(question.code);
          const others = question.options.filter(({ code }) => code !== answered.code).map(({ code }) => factsOf(code));
          expect(others.length, answered.code).toBe(3);
          for (const other of others) expect([...answered.lookalikes, answered.twin], other.code).not.toContain(other.code);
          for (const other of others) expect([...other.lookalikes, other.twin], answered.code).not.toContain(answered.code);
          game = next(answer(game, answered.code).round);
        }
      }
    }
  });
});

describe.each(['medium', 'hard'] as const)('the other games that choose some countries, %s', (level) => {
  it.each(['europe', 'world'])('pairs, %s: every country is dealt, those that look alike in games of their own', (region) => {
    const definition = definitionOf('pairs', level)!;
    if (definition.play !== 'pairs') throw new Error('not pairs');
    const all = askedAt(region, level).sort();
    const most = Math.ceil(all.length / definition.pairs) + 2;
    for (const seed of SEEDS) {
      const games = played(2 * most, seed, (before, random) => pairs(region, level, before, random));
      expect(metIn(games.slice(0, most))).toEqual(all);
      for (const [index, asked] of games.slice(1).entries()) expect(sharedBy(asked, games[index]!)).toBe(0);
    }
  });

  it('coloring in: every flag a level has comes to be colored', () => {
    const definition = definitionOf('paint', level)!;
    if (definition.play !== 'paint') throw new Error('not coloring');
    const fits = DESIGNS.filter((design) => colorsOf(design).length <= definition.parts && fitsAFinger(design)).map(({ code }) => code);
    const all = askedAt('world', level)
      .filter((code) => fits.includes(code))
      .sort();
    const fewest = Math.ceil(all.length / definition.flags);
    for (const seed of SEEDS) expect(metIn(played(fewest + 1, seed, (before, random) => paint('world', level, before, random)))).toEqual(all);
  });
});

describe('the other games that choose some countries, easy', () => {
  /** No knowing whose flag it is takes part in these, so a country found in them lets the next join. */
  it.each(['europe', 'world', 'oceania'])('pairs, %s: go through the best known, and then bring two more a game', (region) => {
    const order = joiningOrder(region);
    const first = Math.max(3, askedAt(region, 'easy').length);
    const most = Math.ceil(first / 3) + Math.ceil((order.length - first) / 2);
    for (const seed of SEEDS) {
      const games = played(2 * most, seed, (before, random) => pairs(region, 'easy', before, random));
      expect(metIn(games)).toEqual([...order].sort());
    }
  });

  it('coloring in: every flag easy has comes to be colored, the best known first', () => {
    const { parts } = definitionOf('paint', 'easy') as PaintDefinition;
    const fits = DESIGNS.filter((design) => colorsOf(design).length <= parts && fitsAFinger(design)).map(({ code }) => code);
    const order = joiningOrder('world').filter((code) => fits.includes(code));
    const first = askedAt('world', 'easy').filter((code) => fits.includes(code)).length;
    const fewest = Math.ceil(first / 5);
    for (const seed of SEEDS) {
      const games = played(fewest + Math.ceil((order.length - first) / 2) + 2, seed, (before, random) => paint('world', 'easy', before, random));
      expect(metIn(games.slice(0, fewest))).toEqual(order.slice(0, first).sort());
      expect(metIn(games)).toEqual([...order].sort());
    }
  });
});

describe('trips one after another', () => {
  /** A trip flown right from Sweden; what it asks is each new stop, in order. */
  const trip = (region: string, level: Level, before: Progress, random: Random): Game => {
    let now = startTrip({
      level,
      countries: countriesIn(region),
      bounds: regionOf(region).bounds,
      home: COUNTRIES.filter(({ code }) => regionOf('nordics').countries.includes(code)),
      own: 'SE',
      map: { width: 320, height: 440 },
      trips: before.trips,
      options: before.options.travel,
      earlier: earlierGames(before),
      random,
    });
    const asked: string[] = [];
    while (now.ask !== null) {
      if (now.ask.kind === 'new') asked.push(now.ask.code);
      now = goOnFrom(land(flyTo(now.stage === 'ticket' ? turnTicket(now) : now, now.ask.code).trip).trip, random);
    }
    return { asked, after: withTrip(before, now) };
  };
  const butStart = (codes: readonly string[]) => codes.filter((code) => code !== 'SE').sort();

  it('on easy each go to a country it hasn’t been to, until it has been to them all', () => {
    const all = butStart(joiningOrder('world'));
    const first = butStart(askedAt('world', 'easy')).length;
    for (const seed of SEEDS) {
      const games = played(Math.ceil(first / 4) + Math.ceil((all.length - first) / 2), seed, (before, random) => trip('world', 'easy', before, random));
      const met = new Set<string>();
      for (const [index, asked] of games.entries()) {
        const isNew = asked.filter((code) => !met.has(code));
        if (met.size < all.length) expect(isNew.length, `trip ${index + 1}`).toBeGreaterThan(0);
        // Once others join, two at the most are new.
        if (met.size >= first) expect(isNew.length).toBeLessThanOrEqual(2);
        for (const code of asked) met.add(code);
      }
      expect([...met].sort()).toEqual(all);
    }
  });

  it('on easy go on where nothing near is left to find, for a child who found much in other games', () => {
    const order = joiningOrder('world');
    const first = askedAt('world', 'easy').length;
    for (const seed of SEEDS) {
      const random = seeded(seed);
      let progress = foundBefore(order.slice(0, first));
      for (let joined = first; joined < order.length; joined += 2) {
        const waited = order.slice(joined, joined + 2);
        // One trip or two: both of them may be too near each other for the one.
        for (let trips = 0; waited.some((code) => !progress.countries[code]?.foundOnEasy); trips++) {
          expect(trips).toBeLessThan(2);
          progress = trip('world', 'easy', progress, random).after;
        }
      }
      expect(Object.keys(progress.countries)).toHaveLength(order.length);
    }
  });

  it.each([
    ['medium', 6],
    ['hard', 9],
  ] as const)('on %s go to every country of Europe before they come back to one', (level, stops) => {
    const all = butStart(askedAt('europe', level));
    for (const seed of SEEDS) {
      const fewest = Math.ceil(all.length / stops);
      const games = played(fewest, seed, (before, random) => trip('europe', level, before, random));
      expect(metIn(games)).toEqual(all);
    }
  });
});

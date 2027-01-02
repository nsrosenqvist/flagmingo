import { describe, expect, it } from 'vitest';
import {
  earlierGames,
  flyTo,
  goOnFrom,
  laidOut,
  land,
  onMap,
  NO_GAMES_YET,
  NO_PROGRESS,
  questionsAhead,
  startTrip,
  toPlane,
  turnTicket,
  viewOfTrip,
  withTrip,
  type Level,
  type Tier,
  type TravelPlace,
  type Trip,
} from '../src/index';
import { seeded } from './fixtures';

/** A made-up world of countries 15 degrees apart, AA at its middle and every other one further off; all well known but every fourth. */
const WORLD: readonly TravelPlace[] = [-2, -1, 0, 1, 2]
  .flatMap((row) => [-3, -2, -1, 0, 1, 2, 3].map((column) => [column * 15, row * 15] as const))
  .toSorted((one, other) => Math.hypot(...one) - Math.hypot(...other))
  .map((center, index) => ({
    code: String.fromCharCode(65 + Math.floor(index / 26), 65 + (index % 26)),
    tier: (index % 4 === 3 ? 2 : 1) as Tier,
    lookalikes: [],
    center,
  }));
const BOUNDS = [-52, -38, 52, 38] as const;
const HOME = WORLD.slice(0, 3);
/** How many of the countries nearest its start a first easy trip may go to. */
const NEAREST = 8;
/** The smallest phone's map, and that of one held sideways. */
const UPRIGHT = { width: 320, height: 440 };
const SIDEWAYS = { width: 692, height: 190 };
const SEEDS = Array.from({ length: 50 }, (_, seed) => seed);
const begin = (level: Level, more: Partial<Parameters<typeof startTrip>[0]> = {}): Trip =>
  startTrip({ level, countries: WORLD, bounds: BOUNDS, home: HOME, own: 'AA', map: UPRIGHT, random: seeded(1), ...more });

const target = (trip: Trip): string => trip.ask!.code;
const inState = (trip: Trip, state: 'open' | 'wrong' | 'found' | 'start'): string[] =>
  viewOfTrip(trip)
    .places.filter((place) => place.state === state)
    .map(({ code }) => code);
const open = (trip: Trip): string[] => inState(trip, 'open');
const press = (trip: Trip, code: string): Trip => flyTo(trip, code).trip;
/** Presses `n` countries that aren't the one asked for. */
const pressWrong = (trip: Trip, n = 1): Trip => {
  let now = trip;
  for (let i = 0; i < n; i++)
    now = press(
      now,
      open(now).find((code) => code !== target(now))!,
    );
  return now;
};
const asking = (trip: Trip): Trip => (trip.stage === 'ticket' ? turnTicket(trip) : trip);
const arrive = (trip: Trip): Trip => land(press(asking(trip), target(trip))).trip;
const goOn = (trip: Trip, random = seeded(7)): Trip => goOnFrom(trip, random);
/** Every ask of a trip as it is asked, flown right, and the trip at its end. */
function flownThrough(trip: Trip, onTheWay: (trip: Trip) => Trip = (ask) => ask): { asks: Trip[]; end: Trip } {
  const asks: Trip[] = [];
  const random = seeded(7);
  let now = trip;
  while (now.ask !== null) {
    asks.push(now);
    now = goOn(arrive(onTheWay(asking(now))), random);
  }
  return { asks, end: now };
}
const kinds = (asks: readonly Trip[]): string => asks.map(({ ask }) => (ask!.kind === 'new' ? 'N' : 'b')).join('');
/** Where the trip had been before each of its asks, its start first. */
const beenBefore = (asks: readonly Trip[], index: number): string[] => ['AA', ...asks.slice(0, index).map(target)];

describe('an easy trip', () => {
  it('goes to five new countries, and back to three of them, never to where the dot stands', () => {
    for (const seed of SEEDS) {
      const { asks, end } = flownThrough(begin('easy', { random: seeded(seed) }));
      expect(kinds(asks)).toBe('NNbNNbNb');
      const [news, backs] = ['new', 'back'].map((kind) => asks.filter(({ ask }) => ask!.kind === kind).map(target));
      expect(new Set(['AA', ...news!]).size).toBe(6);
      expect(new Set(backs).size).toBe(3);
      asks.forEach((ask, index) => {
        if (ask.ask!.kind === 'back') expect(news).toContain(target(ask));
        expect(target(ask)).not.toBe(ask.at);
        expect(beenBefore(asks, index).includes(target(ask))).toBe(ask.ask!.kind === 'back');
      });
      // It ends where it came to last, and flies nowhere from there.
      expect(end).toMatchObject({ stage: 'over', at: target(asks.at(-1)!), to: null });
      expect(land(end)).toEqual({ trip: end, outcome: { kind: 'ignored' } });
    }
  });

  it('lights up the first country alone, then a new one only with countries it has been to, so that it can be worked out', () => {
    for (const options of [2, 3, 4]) {
      for (const seed of SEEDS) {
        const { asks } = flownThrough(begin('easy', { random: seeded(seed), options }));
        expect(open(asks[0]!)).toEqual([target(asks[0]!)]);
        asks.slice(1).forEach((ask, index) => {
          const unseen = open(ask).filter((code) => !beenBefore(asks, index + 1).includes(code) && code !== target(ask));
          expect(open(ask).length).toBeGreaterThanOrEqual(2);
          expect(open(ask).length).toBeLessThanOrEqual(ask.optionCount);
          expect(open(ask)).not.toContain(ask.at);
          // Going back, one at the most is new to the trip.
          expect(unseen.length).toBeLessThanOrEqual(ask.ask!.kind === 'new' ? 0 : 1);
        });
      }
    }
  });

  it('asks back beside a country it has been to or one new to it, before its start', () => {
    for (const seed of SEEDS) {
      const { asks } = flownThrough(
        begin('easy', { random: seeded(seed), countries: WORLD.map(({ center: [x, y], ...place }) => ({ ...place, center: [3 * x, 2 * y] as const })) }),
      );
      for (const ask of asks) if (ask.ask!.kind === 'back' && open(ask).length === 2) expect(open(ask)).not.toContain('AA');
    }
  });

  it('asks by name and flag, and shows no flag of the countries to press', () => {
    const { asks } = flownThrough(begin('easy'));
    for (const ask of asks) {
      expect(viewOfTrip(ask)).toMatchObject({ question: { named: true, showsFlag: true }, lights: true, ticket: null });
      expect(inState(ask, 'found')).toEqual(ask === asks[0] ? [] : [ask.at]);
    }
  });

  it('grows with the child as the other easy games do, the first country not counted, and remembers it', () => {
    const { asks, end } = flownThrough(begin('easy'));
    expect(asks.map(({ optionCount }) => optionCount)).toEqual([2, 2, 2, 2, 3, 3, 3, 4]);
    expect(withTrip(NO_PROGRESS, end).options).toEqual({ travel: 4 });
    const missed = flownThrough(begin('easy', { options: 4 }), (ask) => (open(ask).length > 1 ? pressWrong(ask) : ask));
    expect(missed.asks.map(({ optionCount }) => optionCount)).toEqual([4, 4, 4, 3, 3, 2, 2, 2]);
  });

  it('shows the map where the traveler and the choices are, still until it has landed', () => {
    const second = goOn(arrive(begin('easy')));
    expect(new Set(viewOfTrip(second).frame)).toEqual(new Set([second.at, ...open(second)]));
    const landed = arrive(second);
    expect(new Set(viewOfTrip(landed).frame)).toEqual(new Set(viewOfTrip(second).frame));
  });

  it('goes further from its start with every trip finished, to countries it hasn’t been to', () => {
    // How far each is from the start, in the middle of the map.
    const away = new Map(
      WORLD.filter(({ tier, code }) => tier === 1 && code !== 'AA').map(({ code, center }) => {
        const { x, y } = toPlane(...center);
        return [code, Math.hypot(x - 0.5, y - 0.5)];
      }),
    );
    const order = [...away.keys()];
    const inOrder = [...away.values()].toSorted((a, b) => a - b);
    for (const seed of SEEDS) {
      const random = seeded(seed);
      let progress = NO_PROGRESS;
      for (let trips = 0; order.some((code) => !progress.countries[code]); trips++) {
        const { asks, end } = flownThrough(begin('easy', { trips, earlier: earlierGames(progress), random }));
        // The eight nearest, and four more for each trip. It always goes to one the last trips didn't.
        const furthest = Math.max(...asks.map((ask) => away.get(target(ask))!));
        expect(furthest).toBeLessThanOrEqual(inOrder[Math.min(NEAREST + 4 * trips, inOrder.length) - 1]! + 1e-9);
        expect(asks.filter((ask) => ask.ask!.kind === 'new' && !progress.countries[target(ask)]).length).toBeGreaterThan(0);
        progress = withTrip(progress, end);
      }
      expect(progress.trips).toBeLessThanOrEqual(Math.ceil(order.length / 4));
    }
  });

  it('goes as far as others wait for it to, however few trips were finished, and the next join then', () => {
    const order = [...WORLD].filter(({ code }) => code !== 'AA').toSorted((a, b) => a.tier - b.tier);
    const first = order.filter(({ tier }) => tier === 1).map(({ code }) => code);
    const foundElsewhere = (codes: readonly string[]) => ({
      missed: [],
      met: Object.fromEntries(codes.map((code) => [code, 1])),
      found: codes,
      foundOnEasy: [],
    });
    const stopsOf = (codes: readonly string[], seed: number) =>
      flownThrough(begin('easy', { earlier: foundElsewhere(codes), random: seeded(seed) })).asks.map(target);
    const furthest = WORLD.filter(({ tier }) => tier === 1).at(-1)!.code;
    const joining = order.slice(first.length, first.length + 2).map(({ code }) => code);
    for (const seed of SEEDS) {
      // All but the furthest were found in other games, and then all: on a first trip, which else goes to the nearest eight alone.
      const all = first.filter((code) => code !== furthest);
      expect(stopsOf(all, seed)).toContain(furthest);
      expect(stopsOf(first, seed).some((code) => joining.includes(code))).toBe(true);
      expect(stopsOf(first, seed).every((code) => [...first, ...joining].includes(code))).toBe(true);
    }
  });

  it('starts with a country nothing hangs on, where there is one: pressed without a choice, it would show nothing of what the child knows', () => {
    const first = WORLD.filter(({ code, tier }) => code !== 'AA' && tier === 1).map(({ code }) => code);
    const earlier = { missed: [], met: {}, found: first, foundOnEasy: [] };
    // The next to join, and the nearest to the start, which a trip would else go to first.
    const joining = WORLD.filter(({ tier }) => tier === 2)
      .slice(0, 2)
      .map(({ code }) => code);
    const near = first[0]!;
    for (const seed of SEEDS) {
      const waiting = flownThrough(begin('easy', { earlier, random: seeded(seed) })).asks.map(target);
      expect(waiting.some((code) => joining.includes(code))).toBe(true);
      expect(joining).not.toContain(waiting[0]);
      const missed = flownThrough(begin('easy', { earlier: { ...earlier, missed: [near] }, random: seeded(seed) })).asks.map(target);
      expect(missed).toContain(near);
      expect(missed[0]).not.toBe(near);
    }
  });

  it('asks about the best known alone', () => {
    for (const seed of SEEDS)
      for (const ask of flownThrough(begin('easy', { random: seeded(seed) })).asks) expect(WORLD.find(({ code }) => code === target(ask))!.tier).toBe(1);
  });
});

describe('where a trip starts', () => {
  it('is the player’s own country, where the device tells one of their home region', () => {
    expect(begin('easy', { own: 'AC' })).toMatchObject({ start: 'AC', at: 'AC' });
  });

  it('is one of the home region’s best known otherwise', () => {
    const home = [{ ...WORLD[3]!, tier: 2 as Tier }, WORLD[4]!];
    for (const own of [null, 'AZ']) expect(begin('easy', { own, home }).start).toBe('AE');
  });

  it('is one of the best known there, in a part of the world that isn’t the player’s', () => {
    const away = WORLD.slice(10, 20);
    const { start } = begin('medium', { countries: away });
    expect(away.find(({ code }) => code === start)!.tier).toBe(1);
    expect(() => begin('medium', { countries: [] })).toThrow('a trip needs a country to start from');
  });

  it('is over at once where there is nowhere to go', () => {
    expect(viewOfTrip(begin('medium', { countries: WORLD.slice(0, 1) }))).toMatchObject({ stage: 'over', question: null, total: 0, firstTry: 0 });
  });
});

describe('a medium trip', () => {
  const asksOf = (seed: number, more = {}) => flownThrough(begin('medium', { random: seeded(seed), ...more })).asks;

  it('goes to six new countries by their flag alone, and back to four by their name alone', () => {
    for (const seed of SEEDS) {
      const asks = asksOf(seed);
      expect(kinds(asks)).toBe('NNNbNbNbNb');
      asks.forEach((ask, index) => {
        const isBack = ask.ask!.kind === 'back';
        expect(viewOfTrip(ask).question).toMatchObject({ named: isBack, showsFlag: !isBack });
        // Back no sooner than two stops after it came there, and once.
        if (isBack) expect(asks.slice(0, index - 1).filter((other) => target(other) === target(ask))).toHaveLength(1);
      });
      expect(viewOfTrip(arrive(asks[3]!)).question).toMatchObject({ named: true, showsFlag: true });
    }
  });

  it('goes back first to those that were missed', () => {
    for (const seed of SEEDS) {
      let asked = 0;
      const { asks } = flownThrough(begin('medium', { random: seeded(seed) }), (ask) => (asked++ === 1 ? pressWrong(ask) : ask));
      expect(target(asks[3]!)).toBe(target(asks[1]!));
    }
  });

  it('lights up four to six, those it has been to and those it hasn’t, which tells nothing', () => {
    const seenIn: number[] = [];
    for (const seed of SEEDS) {
      asksOf(seed).forEach((ask, index, asks) => {
        const choices = open(ask);
        expect(choices.length).toBeGreaterThanOrEqual(4);
        expect(choices.length).toBeLessThanOrEqual(6);
        expect(choices).not.toContain(ask.at);
        const seen = choices.filter((code) => beenBefore(asks, index).includes(code));
        expect(choices.length - seen.length).toBeGreaterThanOrEqual(2);
        if (index >= 3) seenIn.push(seen.length);
      });
    }
    // One at least, and nearly always more: seldom has the map no room for a second.
    expect(Math.min(...seenIn)).toBeGreaterThanOrEqual(1);
    expect(seenIn.filter((count) => count >= 2).length / seenIn.length).toBeGreaterThan(0.95);
  });

  it('shows all of its part of the world', () => {
    expect(viewOfTrip(begin('medium')).frame).toBeNull();
  });

  it('never lights up a country whose flag looks the same as the one asked for', () => {
    const twins = WORLD.slice(0, 6).map((country, index) => ({ ...country, twin: index === 1 ? 'AC' : null }));
    for (const seed of SEEDS)
      for (const ask of asksOf(seed, { countries: twins }))
        if (['AB', 'AC'].includes(target(ask))) expect(open(ask).filter((code) => 'AB AC'.includes(code))).toHaveLength(1);
  });

  it('asks again about countries missed in earlier games', () => {
    const earlier = { ...NO_GAMES_YET, missed: ['AZ', 'AY'] };
    expect(asksOf(1, { earlier }).map(target)).toEqual(expect.arrayContaining(['AZ', 'AY']));
  });

  it('is shorter in a small part of the world', () => {
    expect(kinds(asksOf(1, { countries: WORLD.slice(0, 4) }))).toBe('NNNbbb');
  });
});

describe('a hard trip', () => {
  const flagsOn = (trip: Trip): (string | null)[] => viewOfTrip(trip).ticket!.places.map(({ flag }) => flag);

  it('is three tickets of three flags, no two of them the same', () => {
    for (const seed of SEEDS) {
      const { asks, end } = flownThrough(begin('hard', { random: seeded(seed) }));
      expect(new Set(asks.map(target)).size).toBe(9);
      const shown = asks.filter(({ stage }) => stage === 'ticket').map((ask) => viewOfTrip(ask).ticket!);
      expect(shown.map(({ places }) => places.length)).toEqual([3, 3, 3]);
      expect(shown.flatMap(({ places }) => places.map(({ flag }) => flag))).toEqual(asks.map(target));
      expect(viewOfTrip(end)).toMatchObject({ total: 9, firstTry: 9 });
    }
  });

  it('waits for the player to turn the ticket over, and hides the flags then', () => {
    const up = begin('hard');
    expect(viewOfTrip(up)).toMatchObject({ stage: 'ticket', ticket: { isUp: true }, question: { named: false, showsFlag: false } });
    expect(flyTo(up, target(up)).outcome).toEqual({ kind: 'ignored' });
    expect(viewOfTrip(turnTicket(up)).ticket).toEqual({
      isUp: false,
      places: [
        { flag: null, state: 'next' },
        { flag: null, state: 'ahead' },
        { flag: null, state: 'ahead' },
      ],
    });
  });

  it('lights up nothing: every country but where the dot stands can be pressed', () => {
    const trip = turnTicket(begin('hard'));
    expect(viewOfTrip(trip).lights).toBe(false);
    expect(open(trip)).toEqual(WORLD.map(({ code }) => code).filter((code) => code !== 'AA'));
  });

  it('fills a place as it is reached', () => {
    const trip = turnTicket(begin('hard'));
    const [first, second] = trip.ticket!.stops;
    expect(flagsOn(press(trip, first!))).toEqual([null, null, null]);
    const landed = arrive(trip);
    expect(viewOfTrip(landed).ticket!.places.slice(0, 2)).toEqual([
      { flag: first, state: 'reached' },
      { flag: null, state: 'next' },
    ]);
    expect(target(goOn(landed))).toBe(second);
  });

  it('shows the flag wanted only while its country is pointed out, and never the next one’s', () => {
    for (const wrongs of [0, 1, 2, 3]) {
      const trip = pressWrong(turnTicket(begin('hard')), wrongs);
      const [first] = trip.ticket!.stops;
      const { question } = viewOfTrip(trip);
      expect(question!.hint).toBe(wrongs >= 2);
      expect(flagsOn(trip), `after ${wrongs} wrong`).toEqual([question!.hint ? first : null, null, null]);
      const flying = press(trip, first!);
      expect(flagsOn(flying), `flying after ${wrongs} wrong`).toEqual(flagsOn(trip));
      const landed = land(flying).trip;
      expect(flagsOn(landed), `landed after ${wrongs} wrong`).toEqual([first, null, null]);
      expect(flagsOn(goOn(landed)), `asked on after ${wrongs} wrong`).toEqual([first, null, null]);
    }
  });

  it('turns the ticket up for another look, which costs the first try of that stop alone, and is no miss', () => {
    const looked = turnTicket(turnTicket(begin('hard')));
    expect(viewOfTrip(looked)).toMatchObject({ stage: 'ticket', ticket: { isUp: true } });
    const landed = arrive(looked);
    expect(landed.stops).toEqual([{ code: landed.at, kind: 'new', firstTry: false, hadChoice: true }]);
    expect(withTrip(NO_PROGRESS, landed).countries[landed.at]).toEqual({ found: 1, missed: null, met: 1, foundOnEasy: false });
    expect(arrive(goOn(landed)).stops[1]!.firstTry).toBe(true);
    expect(turnTicket(landed)).toBe(landed);
  });

  it('takes a country with the same flag for no mistake', () => {
    const twins = WORLD.map((country) => ({ ...country, twin: country.code === 'AB' ? 'AC' : country.code === 'AC' ? 'AB' : null }));
    for (const seed of SEEDS) {
      const { asks } = flownThrough(begin('hard', { countries: twins, random: seeded(seed) }));
      for (const ask of asks) if (ask.stage === 'ticket') expect(ask.ticket!.stops.filter((code) => 'AB AC'.includes(code)).length).toBeLessThan(2);
      const asked = asks.find((ask) => target(ask) === 'AB');
      if (!asked) continue;
      const { trip, outcome } = flyTo(asking(asked), 'AC');
      expect([outcome, trip.wrong]).toEqual([{ kind: 'twin', code: 'AC' }, []]);
    }
  });

  it('has the countries of a small part of the world come again on a later ticket, never twice in a row or on one', () => {
    for (const seed of SEEDS) {
      const { asks } = flownThrough(begin('hard', { countries: WORLD.slice(0, 7), random: seeded(seed) }));
      expect(asks).toHaveLength(9);
      for (const ask of asks) {
        expect(target(ask)).not.toBe(ask.at);
        expect(new Set(ask.ticket!.stops).size).toBe(ask.ticket!.stops.length);
      }
    }
  });
});

it('finds nothing where a trip starts, until its first landing', () => {
  for (const level of ['easy', 'medium', 'hard'] as const) {
    const trip = asking(begin(level));
    const flying = press(trip, target(trip));
    for (const before of [begin(level), trip, flying]) expect([inState(before, 'start'), inState(before, 'found')]).toEqual([['AA'], []]);
    expect(flyTo(trip, 'AA').outcome).toEqual({ kind: 'ignored' });
    const landed = land(flying).trip;
    expect([inState(landed, 'start'), inState(landed, 'found')]).toEqual([[], [target(trip)]]);
  }
});

describe('a wrong country', () => {
  it('is not flown to, shows its flag while that ask lasts, and can’t be pressed again for it', () => {
    for (const level of ['medium', 'hard'] as const) {
      const trip = asking(begin(level));
      const wrong = open(trip).find((code) => code !== target(trip))!;
      const { trip: after, outcome } = flyTo(trip, wrong);
      expect(outcome).toEqual({ kind: 'wrong', code: wrong });
      expect(viewOfTrip(after)).toMatchObject({
        stage: 'asking',
        traveler: { at: 'AA', from: null, flying: false },
        question: { code: target(trip), hint: false },
      });
      expect([open(after).includes(wrong), inState(after, 'wrong')]).toEqual([false, [wrong]]);
      expect(flyTo(after, wrong).outcome).toEqual({ kind: 'ignored' });
      const next = goOn(arrive(after));
      expect([inState(next, 'wrong'), next.stops[0]!.firstTry]).toEqual([[], false]);
    }
  });

  it('points the right one out after two, or after one where no more than two are left', () => {
    const hintsIn = (trip: Trip): boolean[] => [0, 1, 2].map((n) => viewOfTrip(pressWrong(trip, n)).question!.hint);
    expect(hintsIn(begin('medium'))).toEqual([false, false, true]);
    expect(hintsIn(asking(begin('hard')))).toEqual([false, false, true]);
    const { asks } = flownThrough(begin('easy', { options: 4 }));
    const last = asks.at(-1)!;
    expect(open(last)).toHaveLength(4);
    expect(hintsIn(last)).toEqual([false, false, true]);
    const pair = goOn(arrive(begin('easy')));
    expect(viewOfTrip(pressWrong(pair)).question!.hint).toBe(true);
    expect(viewOfTrip(arrive(pressWrong(pair))).question!.hint).toBe(false);
  });
});

describe('the questions ahead', () => {
  it('are all that a trip comes to show, from its start: open, pointed out and landed', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const trip = begin(level);
      const ahead = questionsAhead(trip).map(({ stage, question }) => JSON.stringify([stage, question]));
      const shown: string[] = [];
      const note = (now: Trip): Trip => {
        const { stage, question } = viewOfTrip(now);
        shown.push(JSON.stringify([stage, question]));
        return now;
      };
      const random = seeded(3);
      for (let now = trip; now.ask !== null; now = goOn(note(arrive(pointed(now))), random)) note(now);
      function pointed(now: Trip): Trip {
        const open = note(asking(now));
        return viewOfTrip(open).places.filter(({ state }) => state === 'open').length > 2 ? note(pressWrong(open, 2)) : open;
      }
      expect(shown.filter((question) => !ahead.includes(question))).toEqual([]);
      expect(questionsAhead(flownThrough(trip).end)).toEqual([]);
    }
  });
});

describe('a step that isn’t there to take', () => {
  it('changes nothing', () => {
    const trip = begin('easy');
    expect(flyTo(trip, 'ZZ')).toEqual({ trip, outcome: { kind: 'ignored' } });
    expect(flyTo(trip, trip.at)).toEqual({ trip, outcome: { kind: 'ignored' } });
    expect(land(trip)).toEqual({ trip, outcome: { kind: 'ignored' } });
    expect(goOn(trip)).toBe(trip);
    expect(turnTicket(trip)).toBe(trip);
    const flying = press(trip, target(trip));
    expect(flyTo(flying, target(trip))).toEqual({ trip: flying, outcome: { kind: 'ignored' } });
    expect(viewOfTrip(flying)).toMatchObject({ stage: 'flying', traveler: { at: target(trip), from: 'AA', flying: true } });
  });
});

describe('countries that lie closer than a finger is wide', () => {
  /** The made-up world in a hundredth of its size. */
  const CROWD = WORLD.map((country) => ({ ...country, center: [country.center[0] / 100, country.center[1] / 100] as const }));
  const crowded = { countries: CROWD, home: CROWD.slice(0, 1) };
  const apart = (one: string, other: string) => {
    const [a, b] = [one, other].map((code) => CROWD.find((country) => country.code === code)!.center);
    return Math.hypot(a![0] - b![0], a![1] - b![1]);
  };

  it('are four to choose from on medium, as far apart as they come', () => {
    const trip = begin('medium', crowded);
    expect(open(trip)).toHaveLength(4);
    for (const other of open(trip)) if (other !== target(trip)) expect(apart(target(trip), other)).toBeGreaterThan(0.15);
  });

  it('are two on easy', () => {
    const { asks } = flownThrough(begin('easy', crowded));
    for (const ask of asks.slice(1)) expect(open(ask)).toHaveLength(2);
  });
});

describe('a phone that is turned', () => {
  const near = WORLD.map((country) => ({ ...country, center: [country.center[0] / 2, country.center[1] / 2] as const }));
  /** How many are lit up at each ask, the map `turned` as the third one is on the screen. */
  const litUp = (level: Level, turned: typeof UPRIGHT | null): number[] => {
    let trip = begin(level, { countries: near, home: near.slice(0, 1), options: 4 });
    const counts: number[] = [];
    while (trip.ask !== null) {
      if (counts.length === 3 && turned !== null) {
        const before = open(trip);
        trip = onMap(trip, turned);
        expect(open(trip)).toEqual(before);
      }
      counts.push(open(trip).length);
      trip = goOn(arrive(trip));
    }
    return counts;
  };

  it.each(['easy', 'medium'] as const)('keeps the countries lit up on %s, and has the next lie a finger apart on the map as it is then', (level) => {
    const [upright, turned] = [litUp(level, null), litUp(level, SIDEWAYS)];
    expect(turned.slice(0, 4)).toEqual(upright.slice(0, 4));
    const sum = (counts: number[]) => counts.slice(4).reduce((all, count) => all + count, 0);
    expect(sum(turned)).toBeLessThan(sum(upright));
    expect(Math.min(...turned.slice(4))).toBeGreaterThanOrEqual(level === 'easy' ? 2 : 4);
  });
});

describe('a map that is laid out as the trip starts', () => {
  const near = WORLD.map((country) => ({ ...country, center: [country.center[0] / 2, country.center[1] / 2] as const }));
  const start = (level: Level) => begin(level, { countries: near, home: near.slice(0, 1), options: 4 });

  it('has the first countries round a region chosen for its size, and asks for the same one', () => {
    const trip = start('medium');
    const now = laidOut(trip, SIDEWAYS, seeded(2));
    expect(target(now)).toBe(target(trip));
    expect(open(now).length).toBeLessThan(open(trip).length);
    expect(goOn(arrive(now)).map).toEqual(SIDEWAYS);
  });

  it('leaves them where its size is as it was, where one has been pressed, and where the first is alone or every one can be pressed', () => {
    const trip = start('medium');
    expect(open(laidOut(trip, UPRIGHT, seeded(2)))).toEqual(open(trip));
    for (const other of [pressWrong(trip), start('easy'), start('hard')]) expect(open(laidOut(other, SIDEWAYS, seeded(2)))).toEqual(open(other));
  });
});

describe('what is kept of a trip', () => {
  it('is where it came to, each once, and what another was pressed for, to ask about again', () => {
    const missed = arrive(pressWrong(begin('medium')));
    const both = arrive(goOn(missed));
    const progress = withTrip(NO_PROGRESS, both);
    expect(Object.values(progress.countries)).toEqual([
      { found: 1, missed: 1, met: 1, foundOnEasy: false },
      { found: 1, missed: null, met: 1, foundOnEasy: false },
    ]);
    expect([earlierGames(progress).missed, progress.options]).toEqual([[missed.at], {}]);
    // An easy one says that the child found them.
    expect(earlierGames(withTrip(NO_PROGRESS, arrive(goOn(arrive(begin('easy')))))).foundOnEasy).toHaveLength(1);
    expect(viewOfTrip(both)).toMatchObject({ firstTry: 1, stops: both.stops.map(({ code }) => code) });
  });

  it('takes a country that was the only one to press for met and collected, and for no more, until the trip goes back to it', () => {
    for (const seed of SEEDS) {
      const { asks } = flownThrough(begin('easy', { random: seeded(seed) }));
      const code = target(asks[0]!);
      const before = { ...NO_PROGRESS, rounds: 3, countries: { [code]: { found: 1, missed: 2, met: 2, foundOnEasy: false } } };
      expect(withTrip(before, arrive(asks[0]!)).countries[code]).toEqual({ found: 2, missed: 2, met: 4, foundOnEasy: false });
      const back = asks.find((ask) => ask.ask!.kind === 'back' && target(ask) === code);
      if (back) expect(withTrip(before, arrive(back)).countries[code]).toEqual({ found: 2, missed: null, met: 4, foundOnEasy: true });
    }
  });

  it('counts an easy trip flown to its last stop, also where the player leaves right there, and no other', () => {
    const { asks, end } = flownThrough(begin('easy'));
    expect(withTrip(NO_PROGRESS, asks.at(-1)!).trips).toBe(0);
    expect(withTrip(NO_PROGRESS, arrive(asks.at(-1)!)).trips).toBe(1);
    expect(withTrip(NO_PROGRESS, end).trips).toBe(1);
    expect(withTrip(NO_PROGRESS, flownThrough(begin('medium')).end).trips).toBe(0);
    expect(withTrip(NO_PROGRESS, begin('easy'))).toEqual(NO_PROGRESS);
  });

  it('is each country once at the end', () => {
    const view = viewOfTrip(flownThrough(begin('medium')).end);
    expect([view.stops.length, view.found.length]).toEqual([10, 6]);
  });
});

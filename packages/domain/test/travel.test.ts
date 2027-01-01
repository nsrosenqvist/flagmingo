import { describe, expect, it } from 'vitest';
import {
  flyTo,
  goOnFrom,
  land,
  NO_PROGRESS,
  startTrip,
  toAskAgain,
  viewOfTrip,
  withTrip,
  type Level,
  type Tier,
  type TravelPlace,
  type Trip,
  type TripOutcome,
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
const begin = (level: Level, more: Partial<Parameters<typeof startTrip>[0]> = {}): Trip =>
  startTrip({ level, countries: WORLD, bounds: BOUNDS, home: HOME, own: 'AA', random: seeded(1), ...more });

const fly = (trip: Trip, code: string): { trip: Trip; outcome: TripOutcome } => land(flyTo(trip, code).trip);
const right = (trip: Trip): Trip => fly(trip, trip.leg!.code).trip;
const wrongOf = (trip: Trip): string[] => trip.leg!.choices.filter((code) => code !== trip.leg!.code);
const open = (trip: Trip): string[] =>
  viewOfTrip(trip)
    .places.filter(({ isOpen }) => isOpen)
    .map(({ code }) => code);
/** Every ask of a trip, in order, flown right. */
function flownThrough(trip: Trip): { asks: NonNullable<Trip['leg']>[]; end: Trip } {
  const asks: NonNullable<Trip['leg']>[] = [];
  let now = trip;
  while (now.leg !== null) {
    asks.push(now.leg);
    now = goOnFrom(right(now));
  }
  return { asks, end: now };
}

describe('an easy trip', () => {
  it('goes to five new countries, each alone to press, and back to an earlier one after every two and at the end', () => {
    for (let seed = 0; seed < 50; seed++) {
      const { asks, end } = flownThrough(begin('easy', { random: seeded(seed) }));
      expect(asks.map(({ recall }) => recall)).toEqual([false, false, true, false, false, true, false, true]);
      const news = asks.filter(({ recall }) => !recall);
      expect(new Set(['AA', ...news.map(({ code }) => code)]).size).toBe(6);
      for (const { code, choices } of news) expect(choices).toEqual([code]);
      expect(end).toMatchObject({ stage: 'flying', at: asks.at(-1)!.code, to: 'AA' });
      expect(viewOfTrip(end)).toMatchObject({ question: null, traveler: { at: 'AA', flying: true } });
      expect(viewOfTrip(land(end).trip)).toMatchObject({ stage: 'over', stops: news.map(({ code }) => code), total: 5, firstTry: null });
    }
  });

  it('asks back only to where the trip has been, never where it stands, and to each once', () => {
    for (let seed = 0; seed < 50; seed++) {
      let trip = begin('easy', { random: seeded(seed) });
      const been = ['AA'];
      const back: string[] = [];
      while (trip.leg !== null) {
        const { code, choices, recall } = trip.leg;
        if (recall) {
          expect(choices.length).toBeGreaterThan(1);
          for (const choice of choices) expect(been).toContain(choice);
          expect(choices).not.toContain(trip.at);
          back.push(code);
        } else been.push(code);
        trip = goOnFrom(right(trip));
      }
      expect(new Set(back).size).toBe(3);
    }
  });

  it('shows the flags of those to choose from when it asks back, and no other’s that can’t be pressed but where it stands', () => {
    let trip = begin('easy');
    while (!trip.leg!.recall) trip = goOnFrom(right(trip));
    const { places } = viewOfTrip(trip);
    expect(places.every(({ showsFlag }) => showsFlag)).toBe(true);
    expect(places.filter(({ isOpen }) => !isOpen).map(({ code }) => code)).toEqual([trip.at]);
    expect(viewOfTrip(begin('easy')).places).toEqual([
      { code: trip.stops[0]!.code, isOpen: true, showsFlag: false },
      { code: 'AA', isOpen: false, showsFlag: true },
    ]);
  });

  it('names where to fly, and shows the map where the traveler and the choices are, still until it has landed', () => {
    const trip = begin('easy');
    const { code } = trip.leg!;
    expect(viewOfTrip(trip)).toMatchObject({ question: { code, named: true, recall: false }, frame: ['AA', code], start: 'AA' });
    expect(viewOfTrip(flyTo(trip, code).trip).frame).toEqual(['AA', code]);
    expect(viewOfTrip(right(trip)).frame).toEqual(['AA', code]);
    expect(viewOfTrip(flownThrough(trip).end).frame).toContain('AA');
  });

  it('goes further from home with every trip finished, one stop at least where the last could not go', () => {
    const order = WORLD.filter(({ tier }) => tier === 1).map(({ code }) => code);
    const furthest = (trips: number, seed: number) => {
      const { asks } = flownThrough(begin('easy', { trips, random: seeded(seed) }));
      return Math.max(...asks.map(({ code }) => order.indexOf(code)));
    };
    for (let seed = 0; seed < 30; seed++) {
      expect(furthest(0, seed)).toBeLessThan(14);
      expect(furthest(3, seed)).toBeGreaterThan(11);
      // All the world by now: any of it will do.
      expect(furthest(40, seed)).toBeLessThan(order.length);
    }
  });

  it('asks about the best known alone', () => {
    const tiers = new Map(WORLD.map(({ code, tier }) => [code, tier]));
    for (let seed = 0; seed < 20; seed++) for (const { code } of flownThrough(begin('easy', { random: seeded(seed) })).asks) expect(tiers.get(code)).toBe(1);
  });
});

describe('where a trip starts', () => {
  it('is the player’s own country, where the device tells one of their home region', () => {
    expect(begin('easy', { own: 'AB' }).start).toBe('AB');
  });

  it('is one of the home region’s best known otherwise', () => {
    const home = [{ ...WORLD[0]!, tier: 3 as Tier }, { ...WORLD[1]!, tier: 2 as Tier }, WORLD[2]!];
    for (const own of [null, 'AZ', 'XX']) for (let seed = 0; seed < 10; seed++) expect(begin('easy', { own, home, random: seeded(seed) }).start).toBe('AC');
  });

  it('is one of the best known there, in a part of the world that isn’t the player’s', () => {
    const countries = WORLD.slice(10);
    const { start } = begin('medium', { countries });
    expect(countries.find(({ code }) => code === start)!.tier).toBe(1);
    expect(() => begin('medium', { countries: [] })).toThrow(RangeError);
  });

  it('is over at once where there is nowhere to go', () => {
    expect(viewOfTrip(begin('medium', { countries: [WORLD[0]!] }))).toMatchObject({ stage: 'over', stops: [], total: 0 });
  });
});

describe('a medium trip', () => {
  it('goes to ten countries, each once and among four to six lit up, never where the traveler stands', () => {
    for (let seed = 0; seed < 50; seed++) {
      const { asks } = flownThrough(begin('medium', { random: seeded(seed) }));
      expect(asks).toHaveLength(10);
      expect(new Set(['AA', ...asks.map(({ code }) => code)]).size).toBe(11);
      let at = 'AA';
      for (const { code, choices, recall } of asks) {
        expect(recall).toBe(false);
        expect(choices).toContain(code);
        expect(choices).not.toContain(at);
        expect(choices.length).toBeGreaterThanOrEqual(4);
        expect(choices.length).toBeLessThanOrEqual(6);
        at = code;
      }
    }
  });

  it('lights up countries it has been to, without their flags, where no others are left', () => {
    let trip = begin('medium', { countries: WORLD.slice(0, 12) });
    while (trip.ahead.length > 0) trip = goOnFrom(right(trip));
    const been = ['AA', ...trip.stops.map(({ code }) => code)];
    const again = viewOfTrip(trip).places.filter(({ code, isOpen }) => isOpen && been.includes(code));
    expect(again.length).toBeGreaterThan(0);
    expect(again.every(({ showsFlag }) => !showsFlag)).toBe(true);
  });

  it('never lights up a country whose flag looks the same as the one asked for', () => {
    const twin = WORLD.map((country, index) => ({ ...country, twin: WORLD[index % 2 === 0 ? index + 1 : index - 1]?.code ?? null }));
    const twinOf = new Map(twin.map((country) => [country.code, country.twin]));
    for (let seed = 0; seed < 30; seed++)
      for (const { code, choices } of flownThrough(begin('medium', { countries: twin, random: seeded(seed) })).asks)
        expect(choices).not.toContain(twinOf.get(code));
  });

  it('tells neither the name nor a flag of those to choose from before the landing', () => {
    const trip = begin('medium');
    const away = flyTo(trip, trip.leg!.code).trip;
    for (const now of [trip, away]) {
      const view = viewOfTrip(now);
      expect(view.question).toMatchObject({ named: false, hint: false });
      expect(view.places.filter(({ isOpen }) => isOpen).some(({ showsFlag }) => showsFlag)).toBe(false);
      expect(view.frame).toBeNull();
    }
    expect(viewOfTrip(right(trip)).question!.named).toBe(true);
  });

  it('asks again about countries missed in earlier games', () => {
    const { asks } = flownThrough(begin('medium', { again: ['AK', 'AM'] }));
    expect(asks.map(({ code }) => code)).toEqual(expect.arrayContaining(['AK', 'AM']));
  });
});

describe('countries that lie closer than a finger is wide', () => {
  const point = (code: string) => CROWD.find((country) => country.code === code)!.center;
  const apart = (one: string, other: string) => Math.hypot(point(one)[0] - point(other)[0], point(one)[1] - point(other)[1]);
  /** The made-up world in a thirtieth of its size, on a map just as large. */
  const CROWD = WORLD.map((country) => ({ ...country, center: [country.center[0] / 30, country.center[1] / 30] as const }));
  const crowded = { countries: CROWD, home: CROWD.slice(0, 1) };

  it('are four to choose from on medium, as far apart as they come', () => {
    const { code, choices } = begin('medium', crowded).leg!;
    expect(choices).toHaveLength(4);
    const nearest = Math.min(...choices.filter((other) => other !== code).map((other) => apart(code, other)));
    expect(nearest).toBeGreaterThan(0.5);
  });

  it('are two to choose from when an easy trip asks back', () => {
    const near = WORLD.map((country) => ({ ...country, center: [country.center[0] / 100, country.center[1] / 100] as const }));
    const { asks } = flownThrough(begin('easy', { countries: near, home: near.slice(0, 1) }));
    for (const { code, choices, recall } of asks) if (recall) expect([choices.length, choices.includes(code)]).toEqual([2, true]);
  });
});

describe('a detour', () => {
  it('flies there, says where it is, and goes on with the same ask from there', () => {
    const trip = begin('medium');
    const [wrong] = wrongOf(trip);
    const left = flyTo(trip, wrong!);
    expect(left.outcome).toEqual({ kind: 'left' });
    expect(viewOfTrip(left.trip)).toMatchObject({ stage: 'flying', traveler: { from: 'AA', at: wrong, flying: true } });
    const { trip: there, outcome } = land(left.trip);
    expect(outcome).toEqual({ kind: 'detour', code: wrong });
    expect(viewOfTrip(there)).toMatchObject({
      stage: 'asking',
      question: { code: trip.leg!.code },
      traveler: { from: 'AA', at: wrong, flying: false },
      stops: [],
    });
    expect(open(there)).not.toContain(wrong);
    expect(viewOfTrip(there).places).toContainEqual({ code: wrong, isOpen: false, showsFlag: true });
    expect(flyTo(there, wrong!).outcome).toEqual({ kind: 'ignored' });
    // Found in the end, and not at the first try; the detour's flag goes with the next ask.
    const found = right(there);
    expect(viewOfTrip(found)).toMatchObject({ stops: [trip.leg!.code], firstTry: 0 });
    expect(viewOfTrip(goOnFrom(found)).places).not.toContainEqual({ code: wrong, isOpen: false, showsFlag: true });
  });

  it('points the right one out after two', () => {
    let trip = begin('medium');
    for (const [index, code] of wrongOf(trip).slice(0, 2).entries()) {
      expect(viewOfTrip(trip).question!.hint).toBe(false);
      trip = fly(trip, code).trip;
      expect(viewOfTrip(trip).question!.hint).toBe(index === 1);
    }
    expect(viewOfTrip(right(trip)).question!.hint).toBe(false);
  });
});

describe('a step that isn’t there to take', () => {
  it('changes nothing', () => {
    const trip = begin('easy');
    expect(flyTo(trip, 'AA')).toEqual({ trip, outcome: { kind: 'ignored' } });
    expect(land(trip)).toEqual({ trip, outcome: { kind: 'ignored' } });
    expect(goOnFrom(trip)).toBe(trip);
    const away = flyTo(trip, trip.leg!.code).trip;
    expect(flyTo(away, trip.leg!.code)).toEqual({ trip: away, outcome: { kind: 'ignored' } });
    expect(goOnFrom(away)).toBe(away);
  });

  it('is a trip at a level that has none', () => {
    expect(() => begin('hard')).toThrow('travel has no trip at hard');
  });
});

describe('what is kept of a trip', () => {
  it('is where it came to, and what took a detour, to ask about again', () => {
    let trip = begin('medium');
    const first = trip.leg!.code;
    trip = goOnFrom(right(fly(trip, wrongOf(trip)[0]!).trip));
    const second = trip.leg!.code;
    const progress = withTrip(NO_PROGRESS, right(trip));
    expect(progress).toEqual({ rounds: 1, options: {}, trips: 0, countries: { [first]: { found: 1, missed: 1 }, [second]: { found: 1, missed: null } } });
    expect(toAskAgain(progress)).toEqual([first]);
  });

  it('counts an easy trip flown home, once, and no other', () => {
    const home = (level: Level) => land(flownThrough(begin(level)).end).trip;
    expect(withTrip(NO_PROGRESS, home('easy')).trips).toBe(1);
    expect(withTrip(NO_PROGRESS, flownThrough(begin('easy')).end).trips).toBe(0);
    expect(withTrip(NO_PROGRESS, home('medium')).trips).toBe(0);
    expect(withTrip(NO_PROGRESS, begin('easy'))).toBe(NO_PROGRESS);
  });
});

import { growthFrom, grown, type Growth } from './growth';
import { isPointedOut } from './hint';
import { definitionOf, type CountryFacts, type Level, type MapMotion, type ModeId, type StopKind, type TravelDefinition } from './modes';
import { apart, boxOf, fitOn, fitTrip, nearestTwo, toPlane, type MapBox, type MapPoint, type MapSize } from './plane';
import { areTwins, askable, asked, awaited, NO_GAMES_YET, type EarlierGames } from './pool';
import { shuffled, type Random } from './random';
import { FINGER_TARGET_PX } from './touch';

/** What the rules of a trip need to know about a country: what every game does, and where its middle is, `[longitude, latitude]`. */
export interface TravelPlace extends CountryFacts {
  readonly center: readonly [number, number];
}

/** One ask of a trip: a country to fly to. */
interface Ask {
  readonly code: string;
  readonly kind: StopKind;
  /** The countries lit up with it; while it is ahead, as many as there may be, the first ones taken. Null where every country can be pressed. */
  readonly others: readonly string[] | null;
  /** The country whose flag looks the same, where the flag is all there is to go by. */
  readonly twin: string | null;
  /** The ticket it is the first stop of: the stops in order. */
  readonly ticket: readonly string[] | null;
}

/** A part of the world that fits the map, as a trip around it needs it. */
interface Region {
  /** The new countries the trip will come to, in order. */
  readonly news: readonly TravelPlace[];
  /** What its map shows. */
  readonly box: MapBox;
}

/** A trip being flown. Plain data: every step answers a new one. Show `viewOfTrip` it, not its fields. */
export interface Trip extends Growth {
  readonly definition: TravelDefinition;
  /** Every country of the part of the world it is flown in. */
  readonly places: readonly TravelPlace[];
  /** The longitude in the middle of its map, and the size of the map it is flown on (`onMap`). */
  readonly middle: number;
  readonly map: MapSize;
  readonly region: Region | null;
  /** Where the trip starts. */
  readonly start: string;
  /** Where the traveler is, or flies from. */
  readonly at: string;
  /** Where the traveler flies to, while it does. */
  readonly to: string | null;
  /** Where it came from, while it has just landed. */
  readonly from: string | null;
  readonly ask: Ask | null;
  /** What is asked after it: settled as the trip starts, or only whether it is new or back, where that hangs on how the trip goes. */
  readonly ahead: readonly (Ask | StopKind)[];
  readonly ticket: { readonly stops: readonly string[]; readonly reached: number } | null;
  /** The countries pressed for this ask that weren't the one asked for. */
  readonly wrong: readonly string[];
  /** The ticket was turned up again for this ask. */
  readonly looked: boolean;
  readonly stops: readonly {
    readonly code: string;
    readonly kind: StopKind;
    readonly firstTry: boolean;
    /** There was another country to press: only then does coming there say something of what the child knows. */
    readonly hadChoice: boolean;
  }[];
  /** Countries another was pressed for. */
  readonly missed: readonly string[];
  readonly total: number;
  readonly stage: TripStage;
}

/**
 * `ticket`: the ticket is up, to be looked at. `asking`: a country is asked for. `flying`: on the way there. `landed`: there.
 * `over`: it has been to them all.
 */
export type TripStage = 'ticket' | 'asking' | 'flying' | 'landed' | 'over';

export interface TripStart {
  readonly level: Level;
  /** The countries of the part of the world it is flown in, as well known as they are to the player (`atHome`). */
  readonly countries: readonly TravelPlace[];
  /** What the map shows of that part: `[west, south, east, north]`; east may pass 180. */
  readonly bounds: readonly [number, number, number, number];
  /** The player's home region's countries, as well known as the world has them. */
  readonly home: readonly TravelPlace[];
  /** The player's own country, where the device tells it. */
  readonly own: string | null;
  /** How many trips were finished before: each goes further from its start (`TravelDefinition.goesFurther`). */
  readonly trips?: number | undefined;
  /** How many countries to choose from, where they grow: the count an earlier trip came to. */
  readonly options?: number | undefined;
  /** The size of the map it is flown on: the countries lit up together lie a finger apart there. */
  readonly map: MapSize;
  readonly random: Random;
  /** What was missed and met before: the new stops are drawn by it. A first game's without it. */
  readonly earlier?: EarlierGames | undefined;
}

/** What a country pressed came to. `ignored`: nothing there to press, or not now. */
export type PressOutcome =
  | { readonly kind: 'left' }
  | { readonly kind: 'wrong'; readonly code: string }
  /** The country whose flag looks the same: the player wasn't wrong about the flag. */
  | { readonly kind: 'twin'; readonly code: string }
  | { readonly kind: 'ignored' };

/** What a landing came to. */
export type LandingOutcome = { readonly kind: 'arrived'; readonly code: string } | { readonly kind: 'ignored' };

/** A country asked for, as a screen may tell of it. */
interface Question {
  readonly code: string;
  readonly kind: StopKind;
  /** The name may be said and written, and the flag shown: a clue, or the traveler is there. Elsewhere it is part of the answer. */
  readonly named: boolean;
  readonly showsFlag: boolean;
  /** The right one is being pointed out, until the traveler is there. */
  readonly hint: boolean;
}

/** What a screen shows of a trip. The whole of it is derived from the trip: a screen decides nothing. */
export interface TripView {
  readonly mode: ModeId;
  readonly level: Level;
  readonly stage: TripStage;
  readonly map: MapMotion;
  /** Where the trip starts, in the middle of a map of the whole world. */
  readonly start: string;
  /** What is asked, until the traveler has landed there and goes on. Null once it is over. */
  readonly question: Question | null;
  /** The ticket, where there is one: its places in order, each with the flag it shows, or null while that is turned over. */
  readonly ticket: {
    readonly places: readonly { readonly flag: string | null; readonly state: 'reached' | 'next' | 'ahead' }[];
    readonly isUp: boolean;
  } | null;
  /**
   * The countries that are more than land. `open` can be pressed, and shows no flag: its flag may be the question. `wrong` was pressed for
   * this ask; `found` is where the traveler has landed. These two show their flag. `start` is where it stands until its first landing: it
   * was never asked for, so it is to look like the land round it, and a press on it does nothing.
   */
  readonly places: readonly { readonly code: string; readonly state: 'open' | 'wrong' | 'found' | 'start' }[];
  /** The countries to press are few, and lit up. Else every country can be pressed, and nothing tells them from each other. */
  readonly lights: boolean;
  /** The red dot: where it is or is going, and where it came from while it flies and until the next ask. */
  readonly traveler: { readonly at: string; readonly from: string | null; readonly flying: boolean };
  /** The countries the map must show now, or null for all of its part of the world. */
  readonly frame: readonly string[] | null;
  /** Every stop reached, in order, and how many there are. */
  readonly stops: readonly string[];
  readonly total: number;
  /** The countries it came to, each once. */
  readonly found: readonly string[];
  /** How many stops were right at the first try, where the level is scored; else null. */
  readonly firstTry: number | null;
}

/** The fewest countries to choose from around a region, where it has them: closer together then than a finger is wide, if they must be. */
const LEAST_CHOICES = 4;
/** How many of the countries nearest the start a first trip may go to, and how many more each finished one adds. */
const NEAREST = { first: 8, more: 4 } as const;
/** How many times something is drawn by chance to find one whose choices a finger can tell apart. */
const DRAWS = 120;

export function startTrip(asks: TripStart): Trip {
  const { level, countries, map, options, random } = asks;
  const definition = definitionOf('travel', level);
  if (definition?.play !== 'travel') throw new RangeError(`travel has no trip at ${level}`);
  const start = startOfTrip(asks);
  const others = countries.filter(({ code }) => code !== start.code);
  const { ahead, region, middle } = COURSES[definition.course](definition, start, others, asks);
  const trip: Trip = {
    definition,
    places: countries,
    middle,
    map,
    region,
    start: start.code,
    at: start.code,
    to: null,
    from: null,
    ask: null,
    ahead,
    ticket: null,
    wrong: [],
    looked: false,
    stops: [],
    missed: [],
    total: ahead.length,
    stage: 'over',
    ...growthFrom(definition.choices ?? NO_CHOICES, options),
  };
  return ahead.length > 0 ? withNextAsk(trip, random) : trip;
}

const NO_CHOICES = { start: 0, max: 0 } as const;

/** The player's own country; else one of the home region's best known; else, where the trip is flown elsewhere, one of the best known there. */
function startOfTrip({ countries, home, own, random }: TripStart): TravelPlace {
  const here = home.filter(({ code }) => countries.some((country) => country.code === code));
  const mine = here.find(({ code }) => code === own);
  if (mine) return mine;
  const from = here.length > 0 ? here : countries;
  const best = Math.min(...from.map(({ tier }) => tier));
  const start = shuffled(
    from.filter(({ tier }) => tier === best),
    random,
  )[0];
  if (!start) throw new RangeError('a trip needs a country to start from');
  return start;
}

type Course = (definition: TravelDefinition, start: TravelPlace, others: readonly TravelPlace[], asks: TripStart) => Pick<Trip, 'ahead' | 'region' | 'middle'>;

/** How each kind of trip draws its stops (`TravelDefinition.course`). */
const COURSES: Readonly<Record<TravelDefinition['course'], Course>> = {
  outward: (definition, start, others, asks) => ({ ahead: asksOutward(definition, start, others, asks), region: null, middle: start.center[0] }),
  around: (definition, _start, others, asks) => {
    const region = regionOfTrip(definition, others, asks);
    return { ahead: kindsFor(definition.asks, region.news.length), region, middle: middleOf(asks) };
  },
  tickets: (definition, _start, others, asks) => ({ ahead: asksByTicket(definition, others, asks), region: null, middle: middleOf(asks) }),
};

/** The longitude in the middle of a part of the world. */
const middleOf = ({ bounds: [west, , east] }: TripStart): number => (west + east) / 2;

/**
 * The stops a trip can have with `news` new countries: no more new ones, and back only to one at least two stops ago, so that the trip has
 * been elsewhere since, and to each of them once.
 */
function kindsFor(asks: readonly StopKind[], news: number): StopKind[] {
  const kinds: StopKind[] = [];
  for (const kind of asks) {
    const count = (of: StopKind, among: readonly StopKind[]): number => among.filter((other) => other === of).length;
    const fits = kind === 'new' ? count('new', kinds) < news : count('new', kinds.slice(0, -1)) > count('back', kinds);
    if (fits) kinds.push(kind);
  }
  return kinds;
}

/** A country's middle on a map turned until the longitude `middle` is in its own middle. */
function pointOn(middle: number, { center: [longitude, latitude] }: TravelPlace): MapPoint {
  const { x, y } = toPlane(longitude - middle, latitude);
  return { x: x - Math.floor(x), y };
}

/** How far apart the nearest two of some countries are, `middle` in the map's middle and the world 1 wide. */
const nearest = (middle: number, countries: readonly TravelPlace[]): number => nearestTwo(countries.map((country) => pointOn(middle, country)));

// Outward: a child's trip, drawn whole as it starts.

/** A trip whose every ask has another country a finger can tell from the right one; else the best of those drawn. */
function asksOutward(definition: TravelDefinition, start: TravelPlace, others: readonly TravelPlace[], asks: TripStart): Ask[] {
  const reach = reachOf(definition, start, others, asks);
  let best: { readonly asks: Ask[]; readonly room: number } | null = null;
  for (let draw = 0; draw < DRAWS && (best === null || best.room < FINGER_TARGET_PX); draw++) {
    const drawn = drawnOutward(definition, start, reach, asks);
    if (best === null || drawn.room > best.room) best = drawn;
  }
  return best!.asks;
}

/** One such trip, and how many pixels apart the nearest two are that its asks can't do without. */
function drawnOutward(definition: TravelDefinition, start: TravelPlace, reach: Reach, asks: TripStart): { asks: Ask[]; room: number } {
  const { random } = asks;
  const route = routeIn(reach, definition, start, asks);
  const unseen = reach.countries.filter((country) => !route.includes(country));
  const drawn: Ask[] = [];
  const been = [start];
  const again: TravelPlace[] = [];
  let room = Infinity;
  const add = (kind: StopKind, answer: TravelPlace, others: readonly TravelPlace[]) => {
    const at = been.find(({ code }) => code === (drawn.at(-1)?.code ?? start.code))!;
    const chosen = clearOnTheWay({ map: asks.map, middle: start.center[0] }, at, answer, others, definition.choices!.max - 1);
    room = Math.min(room, chosen.room);
    drawn.push({ code: answer.code, kind, others: chosen.others.map(({ code }) => code), twin: null, ticket: null });
  };
  for (const kind of kindsFor(definition.asks, route.length)) {
    const at = drawn.at(-1)?.code ?? start.code;
    const elsewhere = been.filter(({ code }) => code !== at);
    if (kind === 'new') {
      // The others are all countries it has been to, so that the new one can be told by remembering them.
      const answer = route[been.length - 1]!;
      add(kind, answer, shuffled(elsewhere, random));
      been.push(answer);
    } else {
      const answer = shuffled(
        elsewhere.filter((country) => country !== start && !again.includes(country)),
        random,
      )[0]!;
      // One it hasn't been to at the most, or there is too much that is new; and the start last, which was never asked for.
      const other = shuffled(unseen, random).find((country) => !areTwins(country, answer));
      const strangers = [...elsewhere.filter((country) => country !== answer && country !== start), ...(other ? [other] : [])];
      add(kind, answer, [...shuffled(strangers, random), ...elsewhere.filter((country) => country === start)]);
      again.push(answer);
    }
  }
  return { asks: drawn, room };
}

/**
 * The others to light up beside the answer, in order, on a map that shows them and the traveler: each a finger's target from the rest,
 * however many of them are taken. Where none is, the one that comes nearest to it.
 */
function clearOnTheWay(
  { map, middle }: Pick<Trip, 'map' | 'middle'>,
  at: TravelPlace,
  answer: TravelPlace,
  others: readonly TravelPlace[],
  most: number,
): { readonly others: readonly TravelPlace[]; readonly room: number } {
  const roomOf = (countries: readonly TravelPlace[]): number => {
    const [point, ...points] = [at, ...countries].map((country) => pointOn(middle, country));
    return nearestTwo(points) * fitTrip(map, [point!, ...points], points).world;
  };
  const chosen: TravelPlace[] = [];
  for (const other of others) if (chosen.length < most && roomOf([answer, ...chosen, other]) >= FINGER_TARGET_PX) chosen.push(other);
  if (chosen.length === 0 && others.length > 0) chosen.push(others.reduce((best, other) => (roomOf([answer, other]) > roomOf([answer, best]) ? other : best)));
  return { others: chosen, room: chosen.length > 0 ? roomOf([answer, ...chosen]) : Infinity };
}

/** Where an easy trip may go (`reachOf`). */
interface Reach {
  readonly countries: readonly TravelPlace[];
  /** Those of them that others wait for to join (`awaited`). */
  readonly awaited: readonly TravelPlace[];
}

const newStopsOf = ({ asks }: TravelDefinition): number => asks.filter((kind) => kind === 'new').length;

/** Countries by how near they are to one, as the map is turned for a trip that starts at `start`. */
const byNearness = (start: TravelPlace, from: TravelPlace, countries: readonly TravelPlace[]): TravelPlace[] => {
  const point = (country: TravelPlace): MapPoint => pointOn(start.center[0], country);
  return countries.toSorted((one, other) => apart(point(one), point(from)) - apart(point(other), point(from)));
};

/**
 * Of the countries easy asks about, which grow as the child finds them, the nearest to the start: more for every trip finished, and always as
 * far as the nearest one that others wait for to join. So neither rule holds the other up: a trip has one of those to go to until all the
 * world's are found.
 */
function reachOf(definition: TravelDefinition, start: TravelPlace, others: readonly TravelPlace[], asks: TripStart): Reach {
  const { trips = 0, earlier = NO_GAMES_YET, random } = asks;
  const stops = newStopsOf(definition);
  const waitedFor = awaited(others, definition, stops, earlier);
  const known = byNearness(start, start, askable(others, definition, stops, earlier, random));
  const nearestWaitedFor = known.findIndex((country) => waitedFor.includes(country));
  const countries = known.slice(0, Math.max(stops, NEAREST.first + (definition.goesFurther ? NEAREST.more * trips : 0), nearestWaitedFor + 1));
  return { countries, awaited: countries.filter((country) => waitedFor.includes(country)) };
}

/**
 * The new stops of an easy trip, drawn as any game's (`asked`), one that others wait for among them; each the nearest to the one before. The
 * first is pressed without a choice, which counts for nothing: so it is one that no others wait for and that wasn't missed, where there is one.
 */
function routeIn({ countries, awaited: waitedFor }: Reach, definition: TravelDefinition, start: TravelPlace, asks: TripStart): readonly TravelPlace[] {
  const { earlier = NO_GAMES_YET, random } = asks;
  // Mixed: among those equally due, `asked` takes the first.
  const sure = asked(shuffled(waitedFor, random), 1, { ...earlier, missed: [] }, random);
  const rest = shuffled(
    countries.filter((country) => sure.every((one) => one !== country && !areTwins(one, country))),
    random,
  );
  const chosen = [...sure, ...asked(rest, newStopsOf(definition) - sure.length, earlier, random)];
  const isFree = (country: TravelPlace): boolean => !waitedFor.includes(country);
  const first = [chosen.filter((country) => isFree(country) && !earlier.missed.includes(country.code)), chosen.filter(isFree), chosen].find(
    (countries) => countries.length > 0,
  );
  const route = byNearness(start, start, first ?? []).slice(0, 1);
  while (route.length < chosen.length)
    route.push(
      byNearness(
        start,
        route.at(-1)!,
        chosen.filter((country) => !route.includes(country)),
      )[0]!,
    );
  return route;
}

// Around a region: each ask is drawn as it comes, since it hangs on what was missed.

function regionOfTrip(definition: TravelDefinition, others: readonly TravelPlace[], asks: TripStart): Region {
  const { bounds, random, earlier = NO_GAMES_YET } = asks;
  const wanted = Math.min(newStopsOf(definition), others.length);
  return {
    news: asked(askable(others, definition, wanted, earlier, random), wanted, earlier, random),
    box: boxOf(bounds),
  };
}

/**
 * A new country or one to go back to, one that was missed first. Those lit up with it are as many it has been to as it hasn't, as far as
 * there are, so that neither being lit up nor being new to the trip tells which is right.
 */
function askAround(trip: Trip, kind: StopKind, random: Random): Ask {
  const { definition, region, places, middle, map, stops, missed, at, start } = trip;
  const { news, box } = region!;
  const { world } = fitOn(
    map,
    box,
    places.map((place) => pointOn(middle, place)),
  );
  const placeOf = (code: string): TravelPlace => places.find((place) => place.code === code)!;
  const seen = new Set([start, ...stops.map(({ code }) => code)]);
  const answer = kind === 'new' ? news.find(({ code }) => !seen.has(code))! : placeOf(codeToGoBackTo(stops, missed, random));
  // Where the traveler stands isn't a choice, and a flag's twin never is: whose flag is whose can't be seen.
  const rest = places.filter((place) => place !== answer && place.code !== at && !areTwins(place, answer));
  const been = rest.filter(({ code }) => seen.has(code));
  const fresh = rest.filter(({ code }) => !seen.has(code));
  const known = (place: TravelPlace): boolean => definition.tiers.includes(place.tier);
  const most = definition.choices!.max - 1;
  let chosen: readonly TravelPlace[] = [];
  let best = -1;
  for (let draw = 0; draw < DRAWS; draw++) {
    const unseen = shuffled(fresh, random);
    const [unlike, like] = [shuffled(been, random), [...unseen.filter(known), ...unseen.filter((place) => !known(place))]];
    const drawn = clearInRegion({ middle, world }, answer, kind === 'new' ? taken(unlike, like) : taken(like, unlike), most);
    // As many as fit, and as even as they come.
    const old = [answer, ...drawn].filter(({ code }) => seen.has(code)).length;
    const score = drawn.length + 2 * Math.min(old, drawn.length + 1 - old);
    if (score > best) [chosen, best] = [drawn, score];
  }
  return { code: answer.code, kind, others: withLeast(middle, answer, chosen, rest).map(({ code }) => code), twin: null, ticket: null };
}

/** A new stop at least two stops ago that it hasn't gone back to: one that was missed, if there is one. */
function codeToGoBackTo(stops: Trip['stops'], missed: readonly string[], random: Random): string {
  const left = stops.slice(0, -1).filter(({ code }) => stops.every((stop) => stop.code !== code || stop.kind === 'new'));
  const codes = shuffled(left, random).map(({ code }) => code);
  return codes.find((code) => missed.includes(code)) ?? codes[0]!;
}

/** One from the first, one from the second, and so on, then what is left of the longer. */
function taken<T>(first: readonly T[], second: readonly T[]): T[] {
  return Array.from({ length: Math.max(first.length, second.length) }, (_, index) => [first[index], second[index]]).flatMap((pair) =>
    pair.filter((item) => item !== undefined),
  );
}

/** The first others that are each a finger's target from the answer and from each other, `most` of them. */
function clearInRegion(
  { middle, world }: { readonly middle: number; readonly world: number },
  answer: TravelPlace,
  others: readonly TravelPlace[],
  most: number,
): readonly TravelPlace[] {
  const chosen: TravelPlace[] = [];
  const isClear = (country: TravelPlace): boolean =>
    [answer, ...chosen].every((other) => apart(pointOn(middle, country), pointOn(middle, other)) * world >= FINGER_TARGET_PX);
  for (const country of others) if (chosen.length < most && isClear(country)) chosen.push(country);
  return chosen;
}

/**
 * As many as `LEAST_CHOICES` with the answer, where too few are clear of each other: those found, or none of them, and then the furthest from
 * the rest one by one, whichever leaves the nearest two further apart.
 */
function withLeast(middle: number, answer: TravelPlace, chosen: readonly TravelPlace[], rest: readonly TravelPlace[]): readonly TravelPlace[] {
  const most = Math.min(LEAST_CHOICES - 1, rest.length);
  if (chosen.length >= most) return chosen;
  const filled = (from: readonly TravelPlace[]): TravelPlace[] => {
    const all = [...from];
    const room = (country: TravelPlace): number => Math.min(...[answer, ...all].map((other) => apart(pointOn(middle, country), pointOn(middle, other))));
    while (all.length < most)
      all.push(rest.filter((country) => !all.includes(country)).reduce((best, country) => (room(country) > room(best) ? country : best)));
    return all;
  };
  const [kept, anew] = [filled(chosen), filled([])];
  return nearest(middle, [answer, ...anew]) > nearest(middle, [answer, ...kept]) ? anew : kept;
}

// By ticket: every country can be pressed, so there is nothing to draw but the stops.

function asksByTicket(definition: TravelDefinition, others: readonly TravelPlace[], { random, earlier = NO_GAMES_YET }: TripStart): Ask[] {
  const wanted = Math.min(newStopsOf(definition), others.length);
  let left = asked(askable(others, definition, wanted, earlier, random), wanted, earlier, random);
  const drawn: Ask[] = [];
  for (const size of definition.tickets!) {
    const stops: TravelPlace[] = [];
    // A small region runs out of countries: those of earlier tickets come again, never two stops in a row.
    const onEarlierTickets = shuffled(
      others.filter((country) => !left.includes(country)),
      random,
    );
    for (const country of [...left, ...onEarlierTickets])
      if (
        stops.length < size &&
        !(stops.length === 0 && country.code === drawn.at(-1)?.code) &&
        !stops.some((other) => other === country || areTwins(other, country))
      )
        stops.push(country);
    left = left.filter((country) => !stops.includes(country));
    const codes = stops.map(({ code }) => code);
    for (const [index, { code, twin }] of stops.entries())
      drawn.push({
        code,
        kind: 'new',
        others: null,
        twin: twin ?? null,
        ticket: index === 0 ? codes : null,
      });
  }
  return drawn;
}

// Flying it.

/** Those to light up beside an answer now: no more than the child has come to, and a finger apart on the map as it is, which may have turned. */
function othersNow(trip: Trip, answer: string, others: readonly string[]): readonly string[] {
  const most = trip.optionCount - 1;
  if (trip.region !== null) return others.slice(0, most);
  const placeOf = (code: string): TravelPlace => trip.places.find((place) => place.code === code)!;
  return clearOnTheWay(trip, placeOf(trip.at), placeOf(answer), others.map(placeOf), most).others.map(({ code }) => code);
}

/** The next ask, or the end. */
function withNextAsk(trip: Trip, random: Random): Trip {
  const [planned, ...ahead] = trip.ahead;
  const on: Trip = { ...trip, from: null, wrong: [], looked: false, ahead };
  if (planned === undefined) return { ...on, ask: null, stage: 'over' };
  const drawn = typeof planned === 'string' ? askAround(trip, planned, random) : planned;
  const ask = { ...drawn, others: drawn.others && othersNow(trip, drawn.code, drawn.others) };
  return ask.ticket === null ? { ...on, ask, stage: 'asking' } : { ...on, ask, ticket: { stops: ask.ticket, reached: 0 }, stage: 'ticket' };
}

/** The map has another size: a phone was turned. The countries lit up now stay; the next are chosen for it. */
export const onMap = (trip: Trip, map: MapSize): Trip => ({ ...trip, map });

/** The map's size once it is laid out, as the trip starts: the countries of a first ask round a region are chosen again for it. */
export function laidOut(trip: Trip, map: MapSize, random: Random): Trip {
  const { ask, stage, wrong, stops } = trip;
  const on = onMap(trip, map);
  const isSame = map.width === trip.map.width && map.height === trip.map.height;
  if (isSame || trip.region === null || ask === null || stage !== 'asking' || stops.length + wrong.length > 0) return on;
  const { others } = askAround(on, ask.kind, random);
  return { ...on, ask: { ...ask, others: others && othersNow(on, ask.code, others) } };
}

/** The ticket is turned over, to fly from memory; or up again, for another look. */
export function turnTicket(trip: Trip): Trip {
  if (trip.ticket === null || (trip.stage !== 'ticket' && trip.stage !== 'asking')) return trip;
  return trip.stage === 'ticket' ? { ...trip, stage: 'asking' } : { ...trip, stage: 'ticket', looked: true };
}

/** A country pressed: the traveler leaves for it, if it is the one asked for. Any other can't be pressed again for this ask. */
export function flyTo(trip: Trip, code: string): { trip: Trip; outcome: PressOutcome } {
  const { ask, stage, wrong, missed } = trip;
  if (ask === null || stage !== 'asking' || !openIn(trip).includes(code)) return { trip, outcome: { kind: 'ignored' } };
  if (code === ask.code) return { trip: { ...trip, stage: 'flying', to: code, from: null }, outcome: { kind: 'left' } };
  if (code === ask.twin) return { trip, outcome: { kind: 'twin', code } };
  return {
    trip: { ...trip, wrong: [...wrong, code], missed: missed.includes(ask.code) ? missed : [...missed, ask.code] },
    outcome: { kind: 'wrong', code },
  };
}

/** The flight is over: the traveler is where it was asked to go. */
export function land(trip: Trip): { trip: Trip; outcome: LandingOutcome } {
  const { ask, to, at, wrong, looked, stops, ticket, definition } = trip;
  if (trip.stage !== 'flying' || to === null || ask === null) return { trip, outcome: { kind: 'ignored' } };
  const firstTry = wrong.length === 0 && !looked;
  const hadChoice = ask.others?.length !== 0;
  const growth = hadChoice ? grown(trip, firstTry, definition.choices ?? NO_CHOICES) : trip;
  return {
    trip: {
      ...trip,
      at: to,
      from: at,
      to: null,
      optionCount: growth.optionCount,
      inARow: growth.inARow,
      stage: 'landed',
      stops: [...stops, { code: to, kind: ask.kind, firstTry, hadChoice }],
      ticket: ticket && { ...ticket, reached: ticket.reached + 1 },
    },
    outcome: { kind: 'arrived', code: to },
  };
}

/** The next ask, or the end. Only after a landing. */
export function goOnFrom(trip: Trip, random: Random): Trip {
  return trip.stage === 'landed' ? withNextAsk(trip, random) : trip;
}

/** The countries of this ask, the right one among them: those lit up, or every one but where the traveler stands. */
function choicesIn({ ask, places, at }: Trip): readonly string[] {
  if (ask === null) return [];
  return (ask.others === null ? places.map(({ code }) => code).filter((code) => code !== at) : [ask.code, ...ask.others]).toSorted();
}

const openIn = (trip: Trip): readonly string[] => choicesIn(trip).filter((code) => !trip.wrong.includes(code));

/** The answer is given: the right country is pointed out on the map, and its flag on a ticket, from enough wrong ones until the traveler is there. */
const isGiven = (trip: Trip): boolean => trip.stage !== 'landed' && isPointedOut(trip.wrong.length, openIn(trip).length);

/** What is asked, as a screen may tell of it. */
function questionOf({ definition, ticket }: Trip, { code, kind }: Pick<Ask, 'code' | 'kind'>, isThere: boolean, hint: boolean): Question {
  const clues = definition.clues[kind];
  return { code, kind, named: isThere || clues.includes('name'), showsFlag: isThere || (ticket === null && clues.includes('flag')), hint };
}

/**
 * Every question the trip may come to show from here on, open, pointed out and landed: what a screen needs room for. They are the answers
 * ahead, so none may be told of before its time. Where the stops to come hang on how it goes, more than it will show.
 */
export function questionsAhead(trip: Trip): readonly (Pick<TripView, 'stage' | 'ticket'> & { readonly question: Question })[] {
  const planned = [trip.ask, ...trip.ahead].filter((ask) => ask !== null);
  const drawn = planned.filter((ask) => typeof ask !== 'string');
  const kinds = new Set(planned.filter((ask) => typeof ask === 'string'));
  const asks = [...drawn, ...[...kinds].flatMap((kind) => (trip.region?.news ?? []).map(({ code }) => ({ code, kind })))];
  const ticket = ticketOf(trip);
  return asks.flatMap((ask) => [
    ...(ticket === null ? [] : [{ stage: 'ticket' as const, ticket, question: questionOf(trip, ask, false, false) }]),
    ...[false, true].map((hint) => ({ stage: 'asking' as const, ticket, question: questionOf(trip, ask, false, hint) })),
    { stage: 'landed' as const, ticket, question: questionOf(trip, ask, true, false) },
  ]);
}

export function viewOfTrip(trip: Trip): TripView {
  const { definition, ask, stage, at, to, from, start, stops, total } = trip;
  const isThere = stage === 'landed';
  const codes = stops.map(({ code }) => code);
  return {
    mode: definition.mode,
    level: definition.level,
    stage,
    map: definition.map,
    start,
    question: ask && questionOf(trip, ask, isThere, isGiven(trip)),
    ticket: ticketOf(trip),
    places: placesOf(trip),
    lights: definition.choices !== null,
    traveler: { at: to ?? at, from: to === null ? from : at, flying: stage === 'flying' },
    frame: frameFor(trip),
    stops: codes,
    total,
    found: [...new Set(codes)],
    firstTry: definition.scored ? stops.filter(({ firstTry }) => firstTry).length : null,
  };
}

/** A place fills with its flag as it is reached. The one wanted shows it only where its country is pointed out, and all do while it is up. */
function ticketOf(trip: Trip): TripView['ticket'] {
  const { ticket, stage } = trip;
  if (ticket === null) return null;
  const isUp = stage === 'ticket';
  const given = isGiven(trip);
  return {
    isUp,
    places: ticket.stops.map((code, index) => {
      const state = index < ticket.reached ? 'reached' : index === ticket.reached ? 'next' : 'ahead';
      return { flag: isUp || state === 'reached' || (state === 'next' && given) ? code : null, state };
    }),
  };
}

/**
 * The countries the map draws as more than land. While one is asked for, no flag tells of those to press, nor which of them the trip has
 * been to: only where the traveler has landed, and what was pressed and wasn't it, show theirs.
 */
function placesOf(trip: Trip): TripView['places'] {
  const { at, wrong, stage, stops } = trip;
  const open = stage === 'landed' ? [] : openIn(trip);
  return [
    ...open.map((code) => ({ code, state: 'open' as const })),
    ...wrong.map((code) => ({ code, state: 'wrong' as const })),
    { code: at, state: stops.length > 0 ? ('found' as const) : ('start' as const) },
  ];
}

/** On a trip outward the map follows: the traveler and where it may go. A part of the world that fits the map is shown whole. */
function frameFor(trip: Trip): readonly string[] | null {
  const { definition, at, from } = trip;
  if (definition.course !== 'outward') return null;
  // The same countries through an ask, so that the map stands still from the ask to the landing.
  return [...new Set([from ?? at, at, ...choicesIn(trip)])];
}

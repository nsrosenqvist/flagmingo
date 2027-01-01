import { definitionOf, type CountryFacts, type Level, type ModeId, type TravelDefinition } from './modes';
import { frameOf, smallestWorld, toPlane, type MapPoint } from './plane';
import { askable, asked, areTwins } from './pool';
import { shuffled, type Random } from './random';
import { FINGER_TARGET_PX } from './touch';

/** What the rules of a trip need to know about a country: what every game does, and where its middle is, `[longitude, latitude]`. */
export interface TravelPlace extends CountryFacts {
  readonly center: readonly [number, number];
}

/** One ask of a trip, drawn when it starts: a country to fly to, and those lit up to choose from, itself among them. */
interface Leg {
  readonly code: string;
  readonly choices: readonly string[];
  /** Back to a country the trip has been to. */
  readonly recall: boolean;
}

/** A trip being flown. Plain data: every step answers a new one. Show `viewOfTrip` it, not its fields. */
export interface Trip {
  readonly definition: TravelDefinition;
  /** Where the trip starts and ends. */
  readonly start: string;
  /** Where the traveler is, or flies from. */
  readonly at: string;
  /** Where the traveler flies to, while it does. */
  readonly to: string | null;
  /** Where it came from, while it has just landed. */
  readonly from: string | null;
  readonly leg: Leg | null;
  readonly ahead: readonly Leg[];
  /** The countries flown to for this ask that weren't the one asked for. */
  readonly detours: readonly string[];
  readonly stops: readonly { readonly code: string; readonly firstTry: boolean }[];
  /** Countries that took a detour. */
  readonly missed: readonly string[];
  readonly total: number;
  readonly stage: TripStage;
}

/** `asking`: a country is asked for. `flying`: on the way, to a country or home. `landed`: where it was asked to go. `over`: home again. */
export type TripStage = 'asking' | 'flying' | 'landed' | 'over';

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
  /** How many trips were finished before: each goes further from home (`TravelDefinition.goesFurther`). */
  readonly trips?: number | undefined;
  readonly random: Random;
  /** Countries missed in earlier games, the latest first. */
  readonly again?: readonly string[] | undefined;
}

/** What a step came to. `ignored`: nothing there to press, or already on the way. */
export type TripOutcome =
  | { readonly kind: 'left' }
  | { readonly kind: 'arrived'; readonly code: string }
  | { readonly kind: 'detour'; readonly code: string }
  | { readonly kind: 'home' }
  | { readonly kind: 'ignored' };

/** What a screen shows of a trip. The whole of it is derived from the trip: a screen decides nothing. */
export interface TripView {
  readonly mode: ModeId;
  readonly level: Level;
  readonly stage: TripStage;
  /** Where the trip starts, in the middle of a map of the whole world. */
  readonly start: string;
  /** What is asked, until the traveler has landed there and goes on. Null on the way home, and once it is over. */
  readonly question: {
    readonly code: string;
    readonly recall: boolean;
    /** The flag is always shown; the name is said and written only where this says so: elsewhere it is the answer, until the landing. */
    readonly named: boolean;
    /** The right one is being pointed out: after two detours, until the traveler lands there. */
    readonly hint: boolean;
  } | null;
  /** The countries that are more than land: those to press, and those that show their flag. */
  readonly places: readonly { readonly code: string; readonly isOpen: boolean; readonly showsFlag: boolean }[];
  /** The red dot: where it is or is going, and where it came from while it flies and until the next ask. */
  readonly traveler: { readonly at: string; readonly from: string | null; readonly flying: boolean };
  /** The countries the map must show now, or null for all of its part of the world. */
  readonly frame: readonly string[] | null;
  /** The countries the trip came to, in order: the passport's stamps. Not the detours. */
  readonly stops: readonly string[];
  readonly total: number;
  /** How many stops were right at the first try, where the level is scored; else null. */
  readonly firstTry: number | null;
}

const DETOURS_BEFORE_HINT = 2;
/** The fewest countries to choose from, where the region has them: closer together then than a finger is wide, if they must be. */
const LEAST_CHOICES = 4;
/** The most countries to choose from when a child who can't read is asked back to one. */
const MOST_RECALLED = 4;
/** How many of the countries nearest home a first trip may go to, and how many more each finished one adds. */
const NEAREST = { first: 8, more: 4 } as const;
/** How many times a trip is drawn to find one whose every recall has choices a finger can tell apart. */
const DRAWS = 40;

export function startTrip(asks: TripStart): Trip {
  const { level, countries, random } = asks;
  const definition = definitionOf('travel', level);
  if (definition?.play !== 'travel') throw new RangeError(`travel has no trip at ${level}`);
  const start = startOfTrip(asks);
  const others = countries.filter(({ code }) => code !== start.code);
  const legs = definition.recallAfter === null ? legsInRegion(definition, start, others, asks) : legsFromHome(definition, start, others, asks, random);
  const [leg, ...ahead] = legs;
  return {
    definition,
    start: start.code,
    at: start.code,
    to: null,
    from: null,
    leg: leg ?? null,
    ahead,
    detours: [],
    stops: [],
    missed: [],
    total: legs.filter(({ recall }) => !recall).length,
    stage: leg ? 'asking' : 'over',
  };
}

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

/** A country's middle on a map turned until the longitude `middle` is in its own middle. */
function pointOn(middle: number, { center: [longitude, latitude] }: TravelPlace): MapPoint {
  const { x, y } = toPlane(longitude - middle, latitude);
  return { x: x - Math.floor(x), y };
}

const apart = (one: MapPoint, other: MapPoint): number => Math.hypot(one.x - other.x, one.y - other.y);

/** A trip in a part of the world that stays on the map: each stop is asked for among others lit up all over it. */
function legsInRegion(
  { stops, choices, tiers }: TravelDefinition,
  start: TravelPlace,
  others: readonly TravelPlace[],
  { bounds, random, again = [] }: TripStart,
): Leg[] {
  const [west, south, east, north] = bounds;
  const middle = (west + east) / 2;
  const [topLeft, bottomRight] = [toPlane(west - middle, north), toPlane(east - middle, south)];
  const world = smallestWorld({ minX: topLeft.x, minY: topLeft.y, maxX: bottomRight.x, maxY: bottomRight.y });
  const pixels = (one: TravelPlace, other: TravelPlace): number => apart(pointOn(middle, one), pointOn(middle, other)) * world;
  const wanted = Math.min(stops, others.length);
  const pool = askable(others, tiers, wanted, random);
  const asks = asked(pool, wanted, again, random);
  return asks.map((answer, index) => {
    const before = [start, ...asks.slice(0, index)];
    // Where the traveler stands isn't a choice, and a flag's twin never is: whose flag is whose can't be seen.
    const rest = others.filter((country) => country !== answer && country !== before.at(-1) && !areTwins(country, answer));
    const fresh = [...shuffled(pool, random), ...askable(others, [], others.length, random).filter((country) => !pool.includes(country))].filter(
      (country) => rest.includes(country) && !before.includes(country),
    );
    // Where too few are left, as in South America's last stops, those already seen are choices again, without their flags.
    const inOrder = [...fresh, ...rest.filter((country) => before.includes(country))];
    return { code: answer.code, choices: shuffled(spread(answer, inOrder, choices, pixels), random).map(({ code }) => code), recall: false };
  });
}

/** The answer and up to `most - 1` others, each a finger's target from the rest; where too few are, those furthest from the rest. */
function spread(
  answer: TravelPlace,
  others: readonly TravelPlace[],
  most: number,
  pixels: (one: TravelPlace, other: TravelPlace) => number,
): readonly TravelPlace[] {
  const chosen = [answer];
  const room = (country: TravelPlace): number => Math.min(...chosen.map((other) => pixels(country, other)));
  for (const country of others) if (chosen.length < most && room(country) >= FINGER_TARGET_PX) chosen.push(country);
  while (chosen.length < Math.min(LEAST_CHOICES, others.length + 1)) {
    const left = others.filter((country) => !chosen.includes(country));
    chosen.push(left.reduce((best, country) => (room(country) > room(best) ? country : best)));
  }
  return chosen;
}

/** A trip for a child who can't read: one country at a time, the next near the last, and now and then back to one of those. */
function legsFromHome(definition: TravelDefinition, start: TravelPlace, others: readonly TravelPlace[], { trips = 0 }: TripStart, random: Random): Leg[] {
  let best: { readonly legs: Leg[]; readonly room: number } | null = null;
  for (let draw = 0; draw < DRAWS && (best === null || best.room < FINGER_TARGET_PX); draw++) {
    const drawn = withRecalls(definition, start, inReach(definition, start, others, trips, random), random);
    if (best === null || drawn.room > best.room) best = drawn;
  }
  return best!.legs;
}

/**
 * The stops of a trip from home, each the nearest to the one before: from the countries nearest home, more of them for every trip
 * finished, one at least from among those the last trip didn't reach.
 */
function inReach(
  { stops, tiers, goesFurther }: TravelDefinition,
  start: TravelPlace,
  others: readonly TravelPlace[],
  trips: number,
  random: Random,
): readonly TravelPlace[] {
  const point = (country: TravelPlace): MapPoint => pointOn(start.center[0], country);
  const nearest = (from: TravelPlace, countries: readonly TravelPlace[]): TravelPlace[] =>
    countries.toSorted((one, other) => apart(point(one), point(from)) - apart(point(other), point(from)));
  const known = nearest(start, askable(others, tiers, stops, random));
  const reach = Math.max(stops, NEAREST.first + (goesFurther ? NEAREST.more * trips : 0));
  const further = trips > 0 ? known.slice(reach - NEAREST.more, reach) : [];
  const chosen: TravelPlace[] = [];
  for (const country of [...shuffled(further, random).slice(0, 1), ...shuffled(known.slice(0, reach), random)])
    if (chosen.length < stops && !chosen.some((other) => other === country || areTwins(other, country))) chosen.push(country);
  const route: TravelPlace[] = [];
  while (route.length < chosen.length)
    route.push(
      nearest(
        route.at(-1) ?? start,
        chosen.filter((country) => !route.includes(country)),
      )[0]!,
    );
  return route;
}

/** The stops' asks, each alone on the map, and after every `recallAfter` of them, and at the end, one back to an earlier stop. */
function withRecalls(
  { recallAfter }: TravelDefinition,
  start: TravelPlace,
  route: readonly TravelPlace[],
  random: Random,
): { readonly legs: Leg[]; readonly room: number } {
  const legs: Leg[] = [];
  const recalled: TravelPlace[] = [];
  let least = Infinity;
  route.forEach((stop, index) => {
    legs.push({ code: stop.code, choices: [stop.code], recall: false });
    const been = route.slice(0, index + 1);
    if ((index + 1) % recallAfter! !== 0 && index !== route.length - 1) return;
    const targets = shuffled(
      been.filter((country) => country !== stop && !recalled.includes(country)),
      random,
    );
    const recall = bestRecall(start, stop, targets, [start, ...been], random);
    if (recall === null) return;
    recalled.push(recall.target);
    least = Math.min(least, recall.room);
    legs.push({ code: recall.target.code, choices: shuffled(recall.choices, random).map(({ code }) => code), recall: true });
  });
  return { legs, room: least };
}

interface Recall {
  readonly target: TravelPlace;
  readonly choices: readonly TravelPlace[];
  /** The nearest two of its choices, in pixels, on the smallest map that shows them and the traveler. */
  readonly room: number;
}

/** The first target with another country to choose that a finger can tell from it; else the one whose choices lie furthest apart. */
function bestRecall(start: TravelPlace, at: TravelPlace, targets: readonly TravelPlace[], been: readonly TravelPlace[], random: Random): Recall | null {
  const point = (country: TravelPlace): MapPoint => pointOn(start.center[0], country);
  const roomOf = (choices: readonly TravelPlace[]): number => {
    const points = choices.map(point);
    const world = smallestWorld(frameOf([point(at), ...points]));
    return Math.min(...points.flatMap((one, index) => points.slice(index + 1).map((other) => apart(one, other) * world)));
  };
  let best: Recall | null = null;
  for (const target of targets) {
    let choices: readonly TravelPlace[] = [target];
    const others = shuffled(
      been.filter((country) => country !== target && country !== at),
      random,
    );
    for (const other of others) if (choices.length < MOST_RECALLED && roomOf([...choices, other]) >= FINGER_TARGET_PX) choices = [...choices, other];
    if (choices.length > 1) return { target, choices, room: roomOf(choices) };
    for (const other of others) {
      const room = roomOf([target, other]);
      if (best === null || room > best.room) best = { target, choices: [target, other], room };
    }
  }
  return best;
}

/** A country pressed: the traveler leaves for it, whether it is the one asked for or not. */
export function flyTo(trip: Trip, code: string): { trip: Trip; outcome: TripOutcome } {
  const isOpen = trip.stage === 'asking' && openIn(trip).includes(code);
  if (!isOpen) return { trip, outcome: { kind: 'ignored' } };
  return { trip: { ...trip, stage: 'flying', to: code, from: null }, outcome: { kind: 'left' } };
}

/** The flight is over: where it was asked to go, at a detour, which the same ask goes on from, or home. */
export function land(trip: Trip): { trip: Trip; outcome: TripOutcome } {
  const { leg, to, at, detours, missed, stops } = trip;
  if (trip.stage !== 'flying' || to === null) return { trip, outcome: { kind: 'ignored' } };
  const landed = { ...trip, at: to, from: at, to: null };
  if (leg === null) return { trip: { ...landed, stage: 'over' }, outcome: { kind: 'home' } };
  if (to !== leg.code) {
    return {
      trip: { ...landed, stage: 'asking', detours: [...detours, to], missed: missed.includes(leg.code) ? missed : [...missed, leg.code] },
      outcome: { kind: 'detour', code: to },
    };
  }
  const firstTry = detours.length === 0;
  return { trip: { ...landed, stage: 'landed', stops: leg.recall ? stops : [...stops, { code: to, firstTry }] }, outcome: { kind: 'arrived', code: to } };
}

/** The next ask, or the flight home. Only after a landing where it was asked to go. */
export function goOnFrom(trip: Trip): Trip {
  if (trip.stage !== 'landed') return trip;
  const [leg, ...ahead] = trip.ahead;
  const on = { ...trip, from: null, detours: [], ahead };
  return leg ? { ...on, leg, stage: 'asking' } : { ...on, leg: null, stage: 'flying', to: trip.start };
}

const openIn = ({ leg, detours }: Trip): readonly string[] => leg?.choices.filter((code) => !detours.includes(code)) ?? [];

export function viewOfTrip(trip: Trip): TripView {
  const { definition, leg, stage, at, to, from, start, detours, stops, total } = trip;
  const isAnswered = stage === 'landed';
  return {
    mode: definition.mode,
    level: definition.level,
    stage,
    start,
    question: leg && {
      code: leg.code,
      recall: leg.recall,
      named: definition.clues.includes('name') || isAnswered,
      hint: detours.length >= DETOURS_BEFORE_HINT && !isAnswered,
    },
    places: placesOf(trip),
    traveler: { at: to ?? at, from: to === null ? from : at, flying: stage === 'flying' },
    frame: frameFor(trip),
    stops: stops.map(({ code }) => code),
    total,
    firstTry: definition.scored ? stops.filter(({ firstTry }) => firstTry).length : null,
  };
}

/**
 * The countries the map draws as more than land. Those to press; one asked back to shows its flag, to be matched with the one asked for.
 * Every other the trip has been to keeps its flag, but while it asks back to one: then only those to choose from have one, and the
 * country the traveler stands on, so that what has a flag can be pressed.
 */
function placesOf(trip: Trip): TripView['places'] {
  const { leg, stage, at, start, stops, detours } = trip;
  const isChoosing = leg !== null && stage !== 'landed';
  const open = isChoosing ? openIn(trip) : [];
  const isRecall = isChoosing && leg.recall;
  const been = isRecall ? [at, ...detours] : [start, ...stops.map(({ code }) => code), at, ...detours];
  return [
    ...open.map((code) => ({ code, isOpen: true, showsFlag: isRecall })),
    ...[...new Set(been)].filter((code) => !open.includes(code)).map((code) => ({ code, isOpen: false, showsFlag: true })),
  ];
}

/** On a trip from home the map follows: the traveler and where it may go. In a part of the world that fits the map, it is all of it. */
function frameFor({ definition, leg, at, to, start, from }: Trip): readonly string[] | null {
  if (definition.recallAfter === null) return null;
  // The same countries through an ask, so that the map stands still from the ask to the landing.
  return leg ? [...new Set([from ?? at, at, ...leg.choices])] : [...new Set([from ?? at, to ?? at, start])];
}

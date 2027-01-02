import type { Region } from '@flags/countries';
import {
  definitionOf,
  placeOf,
  type AnswerKind,
  type ColorName,
  type LayoutKind,
  type Level,
  type ModeId,
  type Outcome,
  type PaintOutcome,
  type PaintView,
  type PairsOutcome,
  type PairsView,
  type RoundView,
  type LandingOutcome,
  type PressOutcome,
  type TripView,
} from '@flags/domain';

/** What there is to say, as codes: the client words it in the player's language, and the voice and the screen say the same. */
export type Line =
  /** What is being opened: a game by its name, or the place it is about. */
  | { readonly kind: 'game'; readonly mode: ModeId }
  /** The word on the card that starts a game where there is no place to choose. */
  | { readonly kind: 'play' }
  /** How a game is played on a level, in a short sentence or two, for a child who asks before picking it. */
  | { readonly kind: 'how-to-play'; readonly mode: ModeId; readonly level: Level }
  | { readonly kind: 'place'; readonly region: string }
  | { readonly kind: 'find'; readonly code: string }
  | { readonly kind: 'which-country' }
  /** The country is named and lit up on the map: its flag is what is asked for. */
  | { readonly kind: 'flag-of'; readonly code: string }
  /** The flag is shown, and its country is to be found on the map. */
  | { readonly kind: 'where' }
  | { readonly kind: 'right'; readonly code: string }
  /** A right answer said where no sound tells it (`heardOf`): the name first, or a bare "yes" where the name was just heard. */
  | { readonly kind: 'name-yes'; readonly code: string }
  | { readonly kind: 'yes' }
  | { readonly kind: 'thats'; readonly code: string }
  /** That country's flag looks the same as the one asked about: a near miss that isn't one. */
  | { readonly kind: 'twin'; readonly code: string }
  | { readonly kind: 'not-a-country' }
  | { readonly kind: 'here'; readonly code: string }
  | { readonly kind: 'name'; readonly code: string }
  | { readonly kind: 'round-over' }
  | { readonly kind: 'play-again' }
  /** Coloring in: the flag to color, and before it, on hard, what it looks like. */
  | { readonly kind: 'paint'; readonly code: string }
  | { readonly kind: 'which-layout'; readonly code: string }
  /** The layout tapped isn't the flag's: what it is. */
  | { readonly kind: 'other-layout'; readonly layout: LayoutKind }
  /** A color picked, by name. */
  | { readonly kind: 'color'; readonly color: ColorName }
  /** A part tapped with another color than its own: which is its own. */
  | { readonly kind: 'part-is'; readonly color: ColorName }
  | { readonly kind: 'pick-color' }
  | { readonly kind: 'painted'; readonly code: string }
  /** A trip: a new country to fly to, and one it has been to. */
  | { readonly kind: 'fly-to'; readonly code: string }
  | { readonly kind: 'fly-back'; readonly code: string }
  /** And one to fly to by the flag beside the words, whose name is kept. */
  | { readonly kind: 'fly-to-flag' }
  /** A ticket that is up, to be remembered; and turned over, its next stop to be flown to. */
  | { readonly kind: 'ticket' }
  | { readonly kind: 'next-stop' };

/**
 * Whether each kind of line answers a tap (what was tapped, or what to do first), and so is written for a moment in the top bar as it is
 * said. Every kind is here: a new one doesn't typecheck until it is placed.
 */
const IS_REPLY = {
  game: false,
  play: false,
  'how-to-play': false,
  place: false,
  find: false,
  'which-country': false,
  'flag-of': false,
  where: false,
  right: false,
  'name-yes': false,
  yes: false,
  thats: true,
  twin: true,
  'not-a-country': true,
  here: false,
  name: false,
  'round-over': false,
  'play-again': false,
  paint: false,
  'which-layout': false,
  'other-layout': true,
  color: true,
  'part-is': true,
  'pick-color': true,
  painted: false,
  'fly-to': false,
  'fly-back': false,
  'fly-to-flag': false,
  ticket: false,
  'next-stop': false,
} as const satisfies Record<Line['kind'], boolean>;
const isReply = (line: Line): boolean => IS_REPLY[line.kind];

/**
 * What new words do to the reply in the top bar: words that answer a tap become it (`shown`, their replies alone: "That’s Norway.", not
 * the "Here is Sweden." the question bar writes); other words, a question, a right answer or the end, take it away (`cleared`); no words,
 * as when a part goes blank again or a sound says "yes", leave it to go by itself (`kept`).
 */
export type ReplyChange = { readonly kind: 'shown'; readonly lines: readonly Line[] } | { readonly kind: 'cleared' } | { readonly kind: 'kept' };

export function replyChange(shown: readonly Line[]): ReplyChange {
  if (shown.length === 0) return { kind: 'kept' };
  const lines = shown.filter(isReply);
  return lines.length > 0 ? { kind: 'shown', lines } : { kind: 'cleared' };
}

/** Whether the game starts with no choice of place (`placeOf`). */
function startsWithoutChoice(mode: ModeId, level: Level): boolean {
  const definition = definitionOf(mode, level);
  return definition !== null && placeOf(definition) !== null;
}

/** As a game is picked, before its level is: its name, whatever level it was last played at, for a player who may not read it. */
export function linesForChoosing(mode: ModeId): readonly Line[] {
  return [{ kind: 'game', mode }];
}

/** What a game's tile says when it is asked to read itself aloud: the game's name, then how it is played on the level it is at. */
export function linesForTile(level: Level, mode: ModeId): readonly Line[] {
  return [
    { kind: 'game', mode },
    { kind: 'how-to-play', mode, level },
  ];
}

/** What the card that starts a game says when it is asked to read itself aloud: the word on it, then how the game is played on the level picked. */
export function linesForStart(level: Level, mode: ModeId): readonly Line[] {
  return [{ kind: 'play' }, { kind: 'how-to-play', mode, level }];
}

/**
 * As a game opens, before its first question: on easy, the place the player picked, who may not read it. Said with the question, which would
 * cut it off if it came by itself. Nothing where there was no place to pick: the game was named as it was picked (`linesForChoosing`).
 */
export function linesForOpening(level: Level, mode: ModeId, region: Pick<Region, 'id'>): readonly Line[] {
  return level === 'easy' && !startsWithoutChoice(mode, level) ? [{ kind: 'place', region: region.id }] : [];
}

/** What is asked where the name is the answer, by what the answer is: a place on the map, or the country's name. A flag is always asked for by name. */
const ASKED_WITHOUT_A_NAME: Readonly<Record<AnswerKind, readonly Line[]>> = {
  map: [{ kind: 'where' }],
  names: [{ kind: 'which-country' }],
  typed: [{ kind: 'which-country' }],
  flags: [],
};

/** A named country, by what the answer is: its flag where the map already shows where it is, else to be found. */
const askedByName = ({ clues, answer }: NonNullable<RoundView['question']>): 'flag-of' | 'find' =>
  answer === 'flags' && clues.includes('place') ? 'flag-of' : 'find';

/**
 * When a question opens, and at a press on it. The country is named only where the question says it is `named`: elsewhere it is the
 * answer, so it stays unsaid until the question is answered, also when the answer is being pointed out. Nothing once the round is over:
 * the session says the end (`cueForEnd`).
 */
export function linesForQuestion({ question, answered }: Pick<RoundView, 'question' | 'answered'>): readonly Line[] {
  if (!question) return [];
  if (answered) return [{ kind: 'name', code: answered.code }];
  if (!question.named) return ASKED_WITHOUT_A_NAME[question.answer];
  if (question.hint) return [{ kind: 'here', code: question.code }];
  return [{ kind: askedByName(question), code: question.code }];
}

/** At the end, as the screen shows it. On easy the player is asked to go again, who may not read the button. */
export function linesForEnd(level: Level): readonly Line[] {
  return level === 'easy' ? [{ kind: 'round-over' }, { kind: 'play-again' }] : [{ kind: 'round-over' }];
}

/** A short, soft sound the game plays. `wrong` tells that a try wasn't it, in one level pitch: never a tune of failure. The client picks the file. */
export type Sound = 'right' | 'wrong' | 'turn' | 'end';

/** The lines each sound says by itself, so that the voice leaves them out: a right answer's or a colored flag's "yes", the end's "well done". */
const SOUND_SAYS: Record<Sound, ReadonlySet<Line['kind']>> = {
  right: new Set(['right', 'painted']),
  wrong: new Set(),
  turn: new Set(),
  end: new Set(['round-over']),
};

/**
 * What follows something that happened in a game: the words the screen shows, and what is heard, a sound and then words. Where the sound
 * already tells it ("yes", "well done"), the voice leaves that word out: it says only what teaches, a country's name.
 */
export interface Cue {
  readonly shown: readonly Line[];
  readonly sound: Sound | null;
  /** Said on the sound's tail, or at once without one. */
  readonly spoken: readonly Line[];
}

/** Words said as they are shown, with no sound. */
export function cueOf(lines: readonly Line[]): Cue {
  return { shown: lines, sound: null, spoken: lines };
}

/**
 * The lines shown, heard after a sound: the voice leaves out what the sound says. Of a right answer or a colored flag it keeps the
 * country's name, unless the player has just heard it.
 */
function withSound(sound: Sound, shown: readonly Line[], { nameSaid = false }: { nameSaid?: boolean } = {}): Cue {
  const spoken = shown.flatMap((line): Line[] => {
    if (!SOUND_SAYS[sound].has(line.kind)) return [line];
    // Of the lines a sound says, those about a country (a right answer, a colored flag) keep its name; "well done" has none.
    return 'code' in line && !nameSaid ? [{ kind: 'name', code: line.code }] : [];
  });
  return { shown, sound, spoken };
}

/**
 * What is heard of a cue. With the sounds off nothing else says "yes" or "well done", which a child who can't read would miss, so the
 * voice says it. The country is named only where its sound would have the name after it (`withSound`), and before the "yes": the game goes
 * on after `PAUSE_MS`, which may cut off what comes last, and the name is what teaches. A part colored right, or the right layout, shows no words, and is seen only.
 */
export function heardOf(cue: Cue, { playsSounds }: { readonly playsSounds: boolean }): Pick<Cue, 'sound' | 'spoken'> {
  const { sound, shown, spoken } = cue;
  if (sound === null || playsSounds) return { sound, spoken };
  const isNamed = spoken.some(({ kind }) => kind === 'name');
  const said = shown.map((line): Line => {
    if (line.kind !== 'right' && line.kind !== 'painted') return line;
    return isNamed ? { kind: 'name-yes', code: line.code } : { kind: 'yes' };
  });
  return { sound: null, spoken: said };
}

/** The game's opening said before its first question, in one breath: on its own it would be cut off. */
export function opened(opening: readonly Line[], cue: Cue): Cue {
  return { ...cue, shown: [...opening, ...cue.shown], spoken: [...opening, ...cue.spoken] };
}

/** When a question opens, and at a press on it. */
export function cueForQuestion(view: Pick<RoundView, 'question' | 'answered'>): Cue {
  return cueOf(linesForQuestion(view));
}

/** At the end of every game, whatever the score: a few notes and applause say "well done". On easy the voice asks to go again. */
export function cueForEnd(level: Level): Cue {
  return withSound('end', linesForEnd(level));
}

/**
 * Something done right, in any game: the sound for it, and the country's name, unless the player has just heard it. `nameSaid`: the
 * question named the country.
 */
export function cueForRight(code: string, { nameSaid }: { nameSaid: boolean }): Cue {
  return withSound('right', [{ kind: 'right', code }], { nameSaid });
}

/**
 * After an answer, with the round as it is then. A right one gets the sound, and its country's name where the question didn't say it: a
 * flag or a shape that was asked about. A wrong one gets its own, and names what was tapped, in words that can't be heard as a
 * "yes". Nothing for a tap that was ignored, as every tap is once the round is over.
 */
export function cueForAnswer({ question }: RoundView, outcome: Outcome): Cue {
  if (!question || outcome.kind === 'ignored') return cueOf([]);
  if (outcome.kind === 'right') return cueForRight(outcome.code, { nameSaid: question.asksByName });
  if (outcome.kind === 'twin') return cueOf([{ kind: 'twin', code: outcome.code }]);
  return cueForWrong(outcome.code, question);
}

/** A wrong answer, in any game: its sound, what was tapped or written, and the right one where it is pointed out and may be named. */
function cueForWrong(code: string | null, { hint, named, code: right }: { readonly hint: boolean; readonly named: boolean; readonly code: string }): Cue {
  const tried: Line = code === null ? { kind: 'not-a-country' } : { kind: 'thats', code };
  return withSound('wrong', hint && named ? [tried, { kind: 'here', code: right }] : [tried]);
}

/**
 * When a card turns: a soft flip, and the card's name. Where a flag's pair is its name, the flag is turned with no name: it would tell
 * which card to look for. A pair found is a right answer, with its name.
 */
export function cueForCard({ cards }: PairsView, outcome: PairsOutcome): Cue {
  if (outcome.kind === 'ignored') return cueOf([]);
  if (outcome.kind === 'matched') return cueForRight(outcome.code, { nameSaid: false });
  const nameIsThePair = outcome.face === 'flag' && cards.some((card) => card.face === 'name');
  return withSound('turn', nameIsThePair ? [] : [{ kind: 'name', code: outcome.code }]);
}

/** A flag tapped where nothing is asked: in explore, and among the collected ones. */
export function linesForFlag(code: string): readonly Line[] {
  return [{ kind: 'name', code }];
}

/**
 * What coloring in asks now, and at a press on it: the flag to color, its layout first on hard. Nothing once the round is over: the
 * session says the end (`cueForEnd`).
 */
export function linesForPaint({ over, code, stage }: Pick<PaintView, 'over' | 'code' | 'stage'>): readonly Line[] {
  if (over || code === null) return [];
  if (stage === 'done') return [{ kind: 'painted', code }];
  return [{ kind: stage === 'layout' ? 'which-layout' : 'paint', code }];
}

/** A flag colored in full: the sound says "yes", and the screen its name, which the question already said. */
function cueForPainted(code: string): Cue {
  return withSound('right', [{ kind: 'painted', code }], { nameSaid: true });
}

/** What coloring in asks now, and at a press on it, as `cueForQuestion` for questions: a flag colored in full is the sound again. */
export function cueForPaint(view: Pick<PaintView, 'over' | 'code' | 'stage'>): Cue {
  return view.stage === 'done' && view.code !== null ? cueForPainted(view.code) : cueOf(linesForPaint(view));
}

/**
 * After a step in coloring in. A part colored right and the right layout get the sound and no words (the layout's flag is asked for
 * after the pause); a colored flag gets the sound, and its name only on the screen: the question said it. A color picked is said by
 * name. A part that isn't the color picked, and a wrong layout, get the wrong answer's sound, then what they are. Nothing for a step that
 * was ignored.
 */
export function cueForPaintStep(outcome: PaintOutcome): Cue {
  switch (outcome.kind) {
    case 'layout-right':
    case 'painted':
      return withSound('right', []);
    case 'finished':
      return cueForPainted(outcome.code);
    case 'picked':
      return cueOf([{ kind: 'color', color: outcome.name }]);
    case 'layout-wrong':
      return withSound('wrong', [{ kind: 'other-layout', layout: outcome.layout }]);
    case 'no-color':
      return cueOf([{ kind: 'pick-color' }]);
    case 'slip':
      return withSound('wrong', [{ kind: 'part-is', color: outcome.name }]);
    case 'ignored':
      return cueOf([]);
  }
}

/**
 * What a trip asks now, and at a press on it: to remember its ticket, or where its next stop is; the country by its name where the trip
 * says it is `named`, else to fly to the flag's; where the traveler is once it has landed there.
 * Nothing once it is over: the session says the end.
 */
export function linesForTrip({ question, stage, ticket }: Pick<TripView, 'question' | 'stage' | 'ticket'>): readonly Line[] {
  if (stage === 'over' || question === null) return [];
  const { code, named, hint, kind } = question;
  if (stage === 'landed') return [{ kind: 'name', code }];
  if (ticket !== null) return [{ kind: stage === 'ticket' ? 'ticket' : 'next-stop' }];
  if (!named) return [{ kind: 'fly-to-flag' }];
  if (hint) return [{ kind: 'here', code }];
  return [{ kind: kind === 'back' ? 'fly-back' : 'fly-to', code }];
}

/** What a trip asks now, and at a press on it. */
export function cueForTrip(view: Pick<TripView, 'question' | 'stage' | 'ticket'>): Cue {
  return cueOf(linesForTrip(view));
}

/** As a ticket is turned, over or up again: a card's soft flip, then what to do. */
export function cueForTicket(view: Pick<TripView, 'question' | 'stage' | 'ticket'>): Cue {
  return withSound('turn', linesForTrip(view));
}

/** After a press on a country that the traveler doesn't leave for, as after an answer in a round. Nothing where it leaves: it lands with a cue. */
export function cueForPress({ question }: Pick<TripView, 'question'>, outcome: PressOutcome): Cue {
  if (question !== null && outcome.kind === 'wrong') return cueForWrong(outcome.code, question);
  return cueOf(outcome.kind === 'twin' ? [{ kind: 'twin', code: outcome.code }] : []);
}

/** As the traveler lands: the right answer's sound and the country's name, also where the ask said it, for now the child is there. */
export function cueForLanding(outcome: LandingOutcome): Cue {
  return outcome.kind === 'arrived' ? cueForRight(outcome.code, { nameSaid: false }) : cueOf([]);
}

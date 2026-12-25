import {
  definitionOf,
  type AnswerKind,
  type Clue,
  type CountryFacts,
  type Level,
  type MapMotion,
  type ModeId,
  type OptionRule,
  type QuestionsDefinition,
} from './modes';
import { areTwins, askable, clashingLast, lookAlike } from './pool';
import { shuffled, type Random } from './random';
import { countriesNamed, foldName, type AcceptedNames } from './typed';

/** What a screen shows of a round of questions. The whole of it is derived from the round: a screen decides nothing. */
export interface RoundView {
  readonly mode: ModeId;
  readonly level: Level;
  /** The region's id, as the round was started with. */
  readonly region: string;
  /** Stays after the right answer, for the screen to celebrate, until `next`. */
  readonly question: {
    readonly code: string;
    readonly clues: readonly Clue[];
    readonly answer: AnswerKind;
    /** How the map behind the question moves, as the mode says (`MapMotion`). Null where it has none. */
    readonly map: MapMotion | null;
    /** What can be tapped, in the order shown. Empty when the answer is typed, until the hint: then the answer's name alone. */
    readonly options: readonly OptionView[];
    /** The right one is being pointed out: after two wrong tries, until it is answered. */
    readonly hint: boolean;
    /**
     * The question says the country's name: it is a clue, not the answer. Answering doesn't change it. Whether a right answer's sound needs
     * the name said after it, or the player has just heard it.
     */
    readonly asksByName: boolean;
    /**
     * The country's name may be said and shown now: it is a clue, or the question is answered. False while the name is the answer and the
     * question is open, also while the answer is pointed out. The one rule for every surface that names the country: the voice, the words
     * on screen, the map's name for a screen reader.
     */
    readonly named: boolean;
    /** The last name written that was wrong and no country's, as it was written, to show back: the player sees the slip. Null after any other answer. */
    readonly missedText: string | null;
  } | null;
  /** Set from the right answer until `next`: the question is answered, and its country may be named. */
  readonly answered: { readonly code: string; readonly firstTry: boolean } | null;
  /** Questions answered, missed first or not, and how many the round asks: a country is asked about once. */
  readonly done: number;
  readonly total: number;
  /** In the order found: the flags shown at the end, and kept on the map in `map-find`. */
  readonly found: readonly FoundCountry[];
  /** Whether the end says how many were right at the first try (medium and hard). */
  readonly scored: boolean;
  /** How many of those found were right at the first try, where the round is `scored`; else null. */
  readonly firstTry: number | null;
  readonly over: boolean;
}

export interface FoundCountry {
  readonly code: string;
  readonly firstTry: boolean;
}

export interface OptionView {
  readonly code: string;
  /**
   * `open` can be tapped; `wrong` was tapped for this question; `right` is the answer just given; `found` was answered earlier in a round
   * that keeps it.
   */
  readonly state: 'open' | 'wrong' | 'right' | 'found';
}

/** What an answer came to. `ignored`: an inactive option, a question already answered, the same again, or a round that is over. */
export type Outcome =
  | { readonly kind: 'right'; readonly code: string; readonly firstTry: boolean }
  /** The country that was tapped or written; null when no country has the name written. */
  | { readonly kind: 'wrong'; readonly code: string | null }
  /** The country whose flag looks the same, where the flag is all there is to go by. No try is spent: the player wasn't wrong about the flag. */
  | { readonly kind: 'twin'; readonly code: string }
  | { readonly kind: 'ignored' };

/** A question drawn when the round starts, so that playing it needs no chance: which country, and what stands beside it. */
interface Planned {
  readonly code: string;
  /** The wrong options, as many as the question can have. */
  readonly others: readonly string[];
  /** The country the clues fit as well: the flag's twin, where only the flag is shown. */
  readonly twin: string | null;
  /** Where the answer goes among them, from 0 up to 1. */
  readonly spot: number;
}

interface Question extends Planned {
  readonly options: readonly string[];
  /** What was tried and wrong: options' codes, or what was written. */
  readonly wrong: readonly string[];
  readonly answered: boolean;
  /** See `RoundView`'s. What is ignored leaves it. */
  readonly missedText: string | null;
}

/** A round being played. Plain data: every step answers a new one. Show `viewOf` it, not its fields. */
export interface Round {
  readonly definition: QuestionsDefinition;
  readonly region: string;
  readonly question: Question | null;
  readonly ahead: readonly Planned[];
  readonly total: number;
  readonly found: readonly FoundCountry[];
  /** Countries that weren't right at the first try. */
  readonly missed: readonly string[];
  /** How many options the next question gets, and the questions in a row that went well or didn't since it last changed. */
  readonly optionCount: number;
  readonly inARow: { readonly right: number; readonly missed: number };
}

export interface RoundStart {
  readonly mode: ModeId;
  readonly level: Level;
  /** The region's countries. */
  readonly countries: readonly CountryFacts[];
  /** The region's id, for the view. */
  readonly region: string;
  readonly random: Random;
  /** How many options to start with, where they grow: the count an earlier round came to. */
  readonly options?: number | undefined;
  /** Countries missed in earlier rounds, the latest first: they get up to a third of the questions. */
  readonly again?: readonly string[] | undefined;
}

const WRONG_TRIES_BEFORE_HINT = 2;
const RIGHT_IN_A_ROW_TO_GROW = 3;
const MISSED_IN_A_ROW_TO_SHRINK = 2;

const only = (value: number, least: number, most: number) => Math.min(Math.max(Math.trunc(value), least), most);

export function startRound({ mode, level, countries, region, random, options, again = [] }: RoundStart): Round {
  const definition = definitionOf(mode, level);
  if (definition?.play !== 'questions') throw new RangeError(`${mode} has no round of questions at ${level}`);
  const wanted = definition.questions === 'all' ? countries.length : Math.min(definition.questions, countries.length);
  const pool = askable(countries, definition.tiers, wanted, random);
  const ahead = asked(pool, wanted, again, random).map((country) => ({
    code: country.code,
    others: wrongOptions(country, definition, pool, countries, random),
    twin: definition.clues.every((clue) => clue === 'flag') ? (country.twin ?? null) : null,
    spot: random(),
  }));
  const { start, max } = definition.options ?? { start: 0, max: 0 };
  return next({
    definition,
    region,
    question: null,
    ahead,
    total: ahead.length,
    found: [],
    missed: [],
    optionCount: only(options ?? start, start, max),
    inARow: { right: 0, missed: 0 },
  });
}

/**
 * The round's countries, each of them once: up to a third that were missed before, the rest by chance, in any order. Two whose flags
 * can't be told apart would read as the same one twice: they share a round only where there are too few others, or it asks about all.
 */
function asked(pool: readonly CountryFacts[], wanted: number, again: readonly string[], random: Random): CountryFacts[] {
  const missedBefore = [...new Set(again)].flatMap((code) => pool.find((country) => country.code === code) ?? []);
  const missed = clashingLast(missedBefore, areTwins).slice(0, Math.max(1, Math.floor(wanted / 3)));
  const others = pool.filter((country) => !missed.includes(country));
  return shuffled(clashingLast([...missed, ...others], areTwins).slice(0, wanted), random);
}

/** The answer's lookalikes among the others, in its own order: the likest first. */
const alikeOf = (others: readonly CountryFacts[], answer: CountryFacts): CountryFacts[] =>
  answer.lookalikes.flatMap((code) => others.find((country) => country.code === code) ?? []);

/** The wrong options to choose from, the first ones taken, by the rule's `flags`. */
const IN_ORDER: Readonly<Record<OptionRule['flags'], (others: readonly CountryFacts[], answer: CountryFacts) => readonly CountryFacts[]>> = {
  any: (others) => others,
  apart: (others, answer) => others.filter((country) => !lookAlike(country, answer)),
  alike: (others, answer) => {
    const alike = alikeOf(others, answer);
    return [...alike, ...others.filter((country) => !alike.includes(country))];
  },
  // Not alike, then alike in the other's eyes only, then the answer's lookalikes, the least like it first.
  leastAlike: (others, answer) => {
    const alike = alikeOf(others, answer);
    return [
      ...others.filter((country) => !lookAlike(country, answer)),
      ...others.filter((country) => lookAlike(country, answer) && !alike.includes(country)),
      ...alike.toReversed(),
    ];
  },
};

/** Every country of the region on the map; else as many as there can be options, from the countries the level asks about first. */
function wrongOptions(
  answer: CountryFacts,
  { options, answer: kind }: QuestionsDefinition,
  pool: readonly CountryFacts[],
  countries: readonly CountryFacts[],
  random: Random,
): string[] {
  if (kind === 'map') return countries.filter((country) => country !== answer).map((country) => country.code);
  if (!options) return [];
  // A twin is never set against the answer: whose flag is whose can't be seen.
  const others = [...shuffled(pool, random), ...askable(countries, [], countries.length, random).filter((country) => !pool.includes(country))].filter(
    (country) => country !== answer && !areTwins(country, answer),
  );
  const inOrder = IN_ORDER[options.flags](others, answer);
  return shuffled(inOrder.slice(0, options.max - 1), random).map((country) => country.code);
}

/** The next question, or the end. Only after a right answer: an open question stays. */
export function next(round: Round): Round {
  if (round.question && !round.question.answered) return round;
  const [planned, ...ahead] = round.ahead;
  if (!planned) return { ...round, question: null };
  const others = round.definition.options ? planned.others.slice(0, round.optionCount - 1) : planned.others;
  const spot = Math.floor(planned.spot * (others.length + 1));
  const options = round.definition.answer === 'typed' ? [] : [...others.slice(0, spot), planned.code, ...others.slice(spot)];
  return { ...round, ahead, question: { ...planned, options, wrong: [], answered: false, missedText: null } };
}

/** An option tapped, or a country on the map. */
export function answer(round: Round, code: string): { round: Round; outcome: Outcome } {
  const open = viewOf(round).question?.options.some((option) => option.code === code && option.state === 'open');
  if (!round.question || round.question.answered || !open) return { round, outcome: { kind: 'ignored' } };
  if (code === round.question.twin) return { round, outcome: { kind: 'twin', code } };
  return code === round.question.code ? right(round, round.question) : wrong(round, round.question, code, code);
}

/** A name written. `acceptedNames` are all countries', so that another country's name, or one as near to it, is never taken for this one's. */
export function answerTyped(round: Round, text: string, acceptedNames: AcceptedNames): { round: Round; outcome: Outcome } {
  const { question } = round;
  const written = foldName(text, acceptedNames.articles);
  if (round.definition.answer !== 'typed' || !question || question.answered || !written || question.wrong.includes(written)) {
    return { round, outcome: { kind: 'ignored' } };
  }
  const named = countriesNamed(text, acceptedNames);
  const judged = { ...question, missedText: named[0] === undefined ? text : null };
  if (named.includes(question.code)) return right(round, judged);
  if (question.twin !== null && named.includes(question.twin)) return { round: { ...round, question: judged }, outcome: { kind: 'twin', code: question.twin } };
  return wrong(round, judged, written, named[0] ?? null);
}

/** Nothing wrong was tried for it. */
const isFirstTry = (question: Question): boolean => question.wrong.length === 0;

function right(round: Round, question: Question): { round: Round; outcome: Outcome } {
  const { code } = question;
  const { definition, optionCount } = round;
  const firstTry = isFirstTry(question);
  const inARow = firstTry ? { right: round.inARow.right + 1, missed: 0 } : { right: 0, missed: round.inARow.missed + 1 };
  const step = inARow.right === RIGHT_IN_A_ROW_TO_GROW ? 1 : inARow.missed === MISSED_IN_A_ROW_TO_SHRINK ? -1 : 0;
  const { start, max } = definition.options ?? { start: 0, max: 0 };
  return {
    round: {
      ...round,
      question: { ...question, answered: true },
      found: [...round.found, { code, firstTry }],
      optionCount: only(optionCount + step, start, max),
      inARow: step ? { right: 0, missed: 0 } : inARow,
    },
    outcome: { kind: 'right', code, firstTry },
  };
}

function wrong(round: Round, question: Question, tried: string, code: string | null): { round: Round; outcome: Outcome } {
  const missed = isFirstTry(question) ? [...round.missed, question.code] : round.missed;
  return { round: { ...round, missed, question: { ...question, wrong: [...question.wrong, tried] } }, outcome: { kind: 'wrong', code } };
}

export function viewOf(round: Round): RoundView {
  const { definition, question, found } = round;
  const hint = question !== null && question.wrong.length >= WRONG_TRIES_BEFORE_HINT;
  const asksByName = definition.clues.includes('name');
  const stateOf = (code: string): OptionView['state'] => {
    if (code === question?.code) return question.answered ? 'right' : 'open';
    if (question?.wrong.includes(code)) return 'wrong';
    return definition.keepsFound && found.some((country) => country.code === code) ? 'found' : 'open';
  };
  return {
    mode: definition.mode,
    level: definition.level,
    region: round.region,
    question: question && {
      code: question.code,
      clues: definition.clues,
      answer: definition.answer,
      map: definition.map,
      options: (definition.answer === 'typed' && hint ? [question.code] : question.options).map((code) => ({ code, state: stateOf(code) })),
      hint: hint && !question.answered,
      asksByName,
      named: asksByName || question.answered,
      missedText: question.missedText,
    },
    answered: question?.answered ? found.at(-1)! : null,
    done: found.length,
    total: round.total,
    found,
    scored: definition.scored,
    firstTry: definition.scored ? found.filter((country) => country.firstTry).length : null,
    over: question === null,
  };
}

import type { AnswerKind, MapMotion, RoundView } from '@flags/domain';
import type { CountryState } from '../../map/looks';

/**
 * How the board is laid out. `options`: the options alone. `picture-over-flags`: the picture over flags, which take the room they get.
 * `picture-beside-words`: the map over names or a field, which take what they need. `flag-over-words`: the same with the flag, which
 * on an upright tablet keeps to its own shape rather than the room's.
 */
export type BoardLayout = 'options' | 'picture-over-flags' | 'picture-beside-words' | 'flag-over-words';

/**
 * Where the question is answered: on the map, which is then the whole board; in a field the name is written in; or among options, names
 * or flags.
 */
export type AnswerSurface = 'map' | 'field' | 'names' | 'flags';

/** What a kind of answer means on the board. */
type AnswerOnBoard =
  | {
      /** The map is the whole board: the options are countries on it, and a tap on it goes on once answered. */
      readonly surface: 'map';
    }
  | {
      readonly surface: Exclude<AnswerSurface, 'map'>;
      /** The layout where a picture is shown with the answer, by the picture. */
      readonly withPicture: Readonly<Record<Picture['kind'], Exclude<BoardLayout, 'options'>>>;
      /** The answer waits for a map beside it, which shows what it asks about. A field doesn't: it has the focus from the start. */
      readonly waitsForMap: boolean;
      /** A tap anywhere on the board goes on once answered. A field doesn't: it goes on with its own button. */
      readonly tapGoesOn: boolean;
    };

/** The one owner of what each kind of answer means on the board: a new kind doesn't typecheck until each of its facts is given. */
export const ANSWERS: Readonly<Record<AnswerKind, AnswerOnBoard>> = {
  map: { surface: 'map' },
  typed: { surface: 'field', withPicture: { place: 'picture-beside-words', flag: 'flag-over-words' }, waitsForMap: false, tapGoesOn: false },
  names: { surface: 'names', withPicture: { place: 'picture-beside-words', flag: 'flag-over-words' }, waitsForMap: true, tapGoesOn: true },
  flags: { surface: 'flags', withPicture: { place: 'picture-over-flags', flag: 'picture-over-flags' }, waitsForMap: true, tapGoesOn: true },
};

/** A question's board where the map is the answer: the map is all of it. */
export interface MapBoard {
  readonly surface: 'map';
  /** The flag beside the question's words, where it is a clue. */
  readonly beside: string | null;
  /** How the map moves. */
  readonly map: MapMotion;
  /** Nothing waits for the map: it is the options. */
  readonly waitsForMap: false;
}

/**
 * What is shown large with the options: the country lit up on the map, which moves as `map` says, or the flag where it is all there is
 * to go by.
 */
type Picture = { readonly kind: 'place'; readonly map: MapMotion } | { readonly kind: 'flag' };

/** A question's board where it is answered among options or in a field. */
export interface OptionsBoard {
  readonly surface: Exclude<AnswerSurface, 'map'>;
  /** The flag beside the question's words, where it is one clue of more. */
  readonly beside: string | null;
  /** What is shown large with the options, if anything. */
  readonly picture: Picture | null;
  readonly layout: BoardLayout;
  /** The options wait for the map beside them: what they ask about is on it. */
  readonly waitsForMap: boolean;
  readonly tapGoesOn: boolean;
}

/** What a question's board shows besides the words, and where it is answered. */
export type QuestionBoard = MapBoard | OptionsBoard;

type Question = Pick<NonNullable<RoundView['question']>, 'code' | 'clues' | 'answer' | 'map'>;

/** The one place a question's clues and answer become a board: the screen draws what this says, and never asks which mode it is. */
export function boardOf(question: Question): QuestionBoard {
  const { code, clues } = question;
  const answer = ANSWERS[question.answer];
  if (answer.surface === 'map') return { surface: 'map', beside: clues.includes('flag') ? code : null, map: motionOf(question), waitsForMap: false };
  const picture = pictureOf(question);
  return {
    surface: answer.surface,
    beside: clues.includes('flag') && picture?.kind !== 'flag' ? code : null,
    picture,
    layout: picture === null ? 'options' : answer.withPicture[picture.kind],
    waitsForMap: picture?.kind === 'place' && answer.waitsForMap,
    tapGoesOn: answer.tapGoesOn,
  };
}

/** The place where it is a clue; else the flag where it is the only one. */
function pictureOf(question: Question): OptionsBoard['picture'] {
  const { clues } = question;
  if (clues.includes('place')) return { kind: 'place', map: motionOf(question) };
  return clues.length === 1 && clues[0] === 'flag' ? { kind: 'flag' } : null;
}

/** A board draws a map only where the mode says how it moves. */
function motionOf({ map, clues, answer }: Question): MapMotion {
  if (map === null) throw new Error(`A question with ${clues.join(' and ')} and answered by ${answer} draws a map, but its mode has none.`);
  return map;
}

/**
 * How each country on the map stands in a round. Where the map is the answer: every option, and the one pointed out. Beside options of
 * flags or names, or a field: the ones answered wrong, and the country just answered, which is the question's.
 */
export function mapStatesOf({ question, answered }: Pick<RoundView, 'question' | 'answered'>): Record<string, CountryState> {
  if (question === null) return {};
  if (ANSWERS[question.answer].surface === 'map') {
    const states: Record<string, CountryState> = Object.fromEntries(question.options.map(({ code, state }) => [code, state]));
    if (question.hint) states[question.code] = 'hint';
    return states;
  }
  const states: Record<string, CountryState> = Object.fromEntries(question.options.filter(({ state }) => state === 'wrong').map(({ code }) => [code, 'wrong']));
  if (answered !== null) states[answered.code] = 'right';
  return states;
}

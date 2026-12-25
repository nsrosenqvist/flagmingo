import type { OptionView } from '@flags/domain';

/** How an option looks: its state in the round, or that it is being pointed out. */
export type AnswerState = OptionView['state'] | 'hinted';

export interface Answerable {
  readonly code: string;
  readonly state: AnswerState;
  /** Whether a tap on it does anything. Nothing does once the question has been answered. */
  readonly active: boolean;
}

export function answerables(options: readonly OptionView[], hinted: string | null): readonly Answerable[] {
  const answered = options.some((option) => option.state === 'right');
  return options.map(({ code, state }) => ({
    code,
    state: state === 'open' && !answered && code === hinted ? 'hinted' : state,
    active: state === 'open' && !answered,
  }));
}

/**
 * An option's frame in each state, and the fading of what is in it (its first child). Its badge, never faded, says the same by shape. A
 * wrong or found one goes pale (`.done`): it can't be pressed again.
 */
export const ANSWER_LOOK: Readonly<Record<AnswerState, string>> = {
  open: '',
  wrong: 'done *:first:opacity-45',
  found: 'done *:first:opacity-60',
  right: 'border-right ring-4 ring-right animate-pop',
  hinted: 'border-hint ring-4 ring-hint animate-nudge',
};

/** A name's frame: as an option's, but a wrong name fades less than a picture does, for it is still read (4.5:1 on the pale blue). */
export const NAME_LOOK: Readonly<Record<AnswerState, string>> = { ...ANSWER_LOOK, wrong: 'done *:first:opacity-70' };

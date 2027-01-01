/** How many options a player gets, where a mode's grow with them: one rule for every such mode (ADR 0002, "Easy grows with the child"). */
export interface Growth {
  /** How many options the next question gets, and the questions in a row that went well or didn't since it last changed. */
  readonly optionCount: number;
  readonly inARow: { readonly right: number; readonly missed: number };
}

export interface GrowthRange {
  readonly start: number;
  /** Larger than `start` where the options grow. */
  readonly max: number;
}

const RIGHT_IN_A_ROW_TO_GROW = 3;
const MISSED_IN_A_ROW_TO_SHRINK = 2;

const within = ({ start, max }: GrowthRange, count: number) => Math.min(Math.max(Math.trunc(count), start), max);

/** Where a game begins: at the count an earlier one came to, if any. */
export function growthFrom(range: GrowthRange, before: number | undefined): Growth {
  return { optionCount: within(range, before ?? range.start), inARow: { right: 0, missed: 0 } };
}

/** After a question: one option more after three in a row right at the first try, one fewer after two in a row that weren't. */
export function grown({ optionCount, inARow }: Growth, firstTry: boolean, range: GrowthRange): Growth {
  const now = firstTry ? { right: inARow.right + 1, missed: 0 } : { right: 0, missed: inARow.missed + 1 };
  const step = now.right === RIGHT_IN_A_ROW_TO_GROW ? 1 : now.missed === MISSED_IN_A_ROW_TO_SHRINK ? -1 : 0;
  return { optionCount: within(range, optionCount + step), inARow: step ? { right: 0, missed: 0 } : now };
}

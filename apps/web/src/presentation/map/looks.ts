import type { OptionView } from '@flags/domain';

/** How a country stands in the question, as the round says, or that it is being pointed out. Without a state it is land that doesn't respond. */
export type CountryState = OptionView['state'] | 'hint';

/** How the map draws it: lit up where it is lit or an open option. The one just answered gets its flag at once. */
export type CountryLook = Exclude<CountryState, 'right'> | 'lit';

/** The look of each country that has one: lit up unless it has been answered or is being pointed out. */
export function looksOf(states: Readonly<Record<string, CountryState>>, lit: readonly string[]): ReadonlyMap<string, CountryLook> {
  const looks = new Map<string, CountryLook>();
  for (const [code, state] of Object.entries(states)) looks.set(code, state === 'right' ? 'found' : state);
  for (const code of lit) if ((looks.get(code) ?? 'open') === 'open') looks.set(code, 'lit');
  return looks;
}

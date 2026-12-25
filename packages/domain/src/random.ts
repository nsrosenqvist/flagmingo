/** A number from 0 up to 1, as `Math.random` gives: a port, so a test can play a round in a fixed order. */
export type Random = () => number;

/** The same things in a random order. */
export function shuffled<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last--) {
    const pick = Math.floor(random() * (last + 1));
    [result[last], result[pick]] = [result[pick]!, result[last]!];
  }
  return result;
}

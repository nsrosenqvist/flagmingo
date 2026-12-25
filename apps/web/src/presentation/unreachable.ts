/**
 * The branch after every case of a union: its argument is `never`, so a new case doesn't typecheck until it has its own branch. A
 * template ends a `v-if` chain over a union with it.
 */
export function unreachable(value: never): never {
  throw new Error(`No branch for ${String(value)}`);
}

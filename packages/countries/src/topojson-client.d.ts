/** The part of `topojson-client` we use, which ships no types: `#topojson-client` in package.json pairs the two. */
export function feature(topology: unknown, object: unknown): unknown;
export function mergeArcs(topology: unknown, objects: readonly unknown[]): unknown;
export function neighbors(objects: readonly unknown[]): number[][];

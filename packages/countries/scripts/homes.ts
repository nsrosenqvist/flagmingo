/** Where on the world a country is: its continent and the point its flag sits at, `[longitude, latitude]`. */
export interface Placed {
  readonly code: string;
  readonly continent: string;
  readonly center: readonly [number, number];
}

/** How far apart two points are along the ground, in radians. */
function distance([x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number]): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((y2 - y1) * rad) / 2) ** 2 + Math.cos(y1 * rad) * Math.cos(y2 * rad) * Math.sin(((x2 - x1) * rad) / 2) ** 2;
  return 2 * Math.asin(Math.sqrt(a));
}

/**
 * The small region each country calls home (ADR 0003): the one it is in; the curated one (`chosen`) where it is in several; where it is
 * in none, the home of the nearest country on its continent that is in one, or the curated one where that would mislead. Throws where
 * a country in several has none chosen, a choice isn't one of its own regions, or one in a single region has a choice.
 */
export function homesOf(
  countries: readonly Placed[],
  smallRegions: Readonly<Record<string, readonly string[]>>,
  chosen: Readonly<Record<string, string>>,
): Map<string, string> {
  const regionsOf = (code: string) => Object.keys(smallRegions).filter((id) => smallRegions[id]!.includes(code));
  const homes = new Map<string, string>();
  for (const { code } of countries) {
    const own = regionsOf(code);
    if (own.length === 0) continue;
    if (own.length === 1 && chosen[code] !== undefined) throw new Error(`${code} is in ${own[0]} only: it needs no choice`);
    const home = own.length === 1 ? own[0]! : chosen[code];
    if (home === undefined || !own.includes(home)) throw new Error(`${code} is in ${own.join(', ')}: choose one of them as its home`);
    homes.set(code, home);
  }
  const inOne = countries.filter(({ code }) => homes.has(code));
  for (const country of countries) {
    if (homes.has(country.code)) continue;
    const nearest = inOne
      .filter((other) => other.continent === country.continent)
      .reduce<Placed | undefined>(
        (best, other) => (best && distance(country.center, best.center) <= distance(country.center, other.center) ? best : other),
        undefined,
      );
    const home = chosen[country.code] ?? (nearest && homes.get(nearest.code));
    if (home === undefined || smallRegions[home] === undefined) throw new Error(`${country.code} has no home`);
    homes.set(country.code, home);
  }
  return homes;
}

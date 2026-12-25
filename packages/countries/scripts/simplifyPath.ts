/** Fewer points in an SVG path: its curves as straight pieces that stay within a tolerance too small to see. */

type Point = [number, number];
interface Subpath {
  points: Point[];
  closed: boolean;
}

/** How many numbers each command takes. */
const ARITY: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/**
 * The path with points left out where that moves no edge by more than `tolerance` (in the path's own units). Closed pieces
 * smaller than `smallest` go altogether; give 0 for a path with a stroke, which can be seen however small it is.
 */
export function simplifyPath(d: string, tolerance: number, smallest = 0): string {
  const digits = Math.max(0, Math.ceil(-Math.log10(tolerance)));
  const unit = 10 ** digits;
  let out = '';
  let [penX, penY] = [0, 0];
  for (const { points, closed } of flatten(d, tolerance / 2)) {
    const xs = points.map((point) => point[0]);
    const ys = points.map((point) => point[1]);
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    if (size < smallest) continue;
    // A bead or a letter keeps its roundness: on it, the whole tolerance would show.
    const grid = thin(points, Math.min(tolerance, Math.max(size / 30, tolerance / 4))).map(([x, y]): Point => [Math.round(x * unit), Math.round(y * unit)]);
    const [startX, startY] = grid[0]!;
    let last = '';
    const write = (x: number, y: number) => {
      const pair = numbers([(x - penX) / unit, (y - penY) / unit], digits);
      out += last !== '' && !pair.startsWith('-') && !/[a-z]$/.test(out) ? ` ${pair}` : pair;
      last = pair;
      [penX, penY] = [x, y];
    };
    out += 'm';
    write(startX, startY);
    const before = out.length;
    for (const [x, y] of grid.slice(1)) if (x !== penX || y !== penY) write(x, y);
    // A dot drawn by a stroke's round ends still needs a line to be drawn at all.
    if (out.length === before) out += 'h0';
    if (closed) {
      out += 'z';
      [penX, penY] = [startX, startY];
    }
  }
  return out;
}

function numbers(values: readonly number[], digits: number): string {
  let out = '';
  for (const value of values) {
    const text = String(Number(value.toFixed(digits))).replace(/^(-?)0\./, '$1.');
    out += out !== '' && !text.startsWith('-') ? ` ${text}` : text;
  }
  return out;
}

/** Douglas-Peucker. */
function thin(points: readonly Point[], tolerance: number): Point[] {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const spans: [number, number][] = [[0, points.length - 1]];
  for (let span = spans.pop(); span !== undefined; span = spans.pop()) {
    const [from, to] = span;
    let farthest = 0;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const distance = distanceToSegment(points[i]!, points[from]!, points[to]!);
      if (distance > farthest) [farthest, at] = [distance, i];
    }
    if (farthest <= tolerance) continue;
    keep[at] = 1;
    spans.push([from, at], [at, to]);
  }
  return points.filter((_, i) => keep[i] === 1);
}

function distanceToSegment([x, y]: Point, [x1, y1]: Point, [x2, y2]: Point): number {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / length));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}

/** Each subpath as points close enough together that the straight lines between them stay within `tolerance` of the curve. */
function flatten(d: string, tolerance: number): Subpath[] {
  const subpaths: Subpath[] = [];
  let current: Subpath | undefined;
  let [x, y] = [0, 0];
  let start: Point = [0, 0];
  /** The last control point, for `S` and `T`, and the kind of curve it belonged to. */
  let control: Point = [0, 0];
  let curve = '';

  const to = (px: number, py: number) => {
    if (current === undefined) subpaths.push((current = { points: [[x, y]], closed: false }));
    current.points.push([px, py]);
    [x, y] = [px, py];
  };
  const bezier = (p1: Point, p2: Point, p3: Point) => {
    const p0: Point = [x, y];
    const bend = Math.max(Math.hypot(p0[0] - 2 * p1[0] + p2[0], p0[1] - 2 * p1[1] + p2[1]), Math.hypot(p1[0] - 2 * p2[0] + p3[0], p1[1] - 2 * p2[1] + p3[1]));
    const steps = Math.max(1, Math.ceil(Math.sqrt((0.75 * bend) / tolerance)));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const s = 1 - t;
      const at = (axis: 0 | 1) => s * s * s * p0[axis] + 3 * s * s * t * p1[axis] + 3 * s * t * t * p2[axis] + t * t * t * p3[axis];
      to(at(0), at(1));
    }
  };

  for (const [command, v] of commands(d)) {
    const kind = command.toUpperCase();
    const [ox, oy] = command === kind ? [0, 0] : [x, y];
    const point = (i: number): Point => [v[i]! + ox, v[i + 1]! + oy];
    const mirrored = (kinds: string): Point => (kinds.includes(curve) && curve !== '' ? [2 * x - control[0], 2 * y - control[1]] : [x, y]);
    if (kind === 'M') {
      [x, y] = start = point(0);
      current = undefined;
    } else if (kind === 'L') to(...point(0));
    else if (kind === 'H') to(v[0]! + ox, y);
    else if (kind === 'V') to(x, v[0]! + oy);
    else if (kind === 'C' || kind === 'S') {
      const first = kind === 'C' ? point(0) : mirrored('CS');
      const rest = kind === 'C' ? 2 : 0;
      const [second, end] = [point(rest), point(rest + 2)];
      bezier(first, second, end);
      control = second;
    } else if (kind === 'Q' || kind === 'T') {
      const middle = kind === 'Q' ? point(0) : mirrored('QT');
      const end = point(kind === 'Q' ? 2 : 0);
      const third = (from: Point): Point => [from[0] + (2 / 3) * (middle[0] - from[0]), from[1] + (2 / 3) * (middle[1] - from[1])];
      bezier(third([x, y]), third(end), end);
      control = middle;
    } else if (kind === 'A') {
      for (const along of arc([x, y], v, point(5), tolerance)) to(...along);
    } else if (current !== undefined) {
      current.closed = true;
      current = undefined;
      [x, y] = start;
    }
    curve = kind;
  }
  return subpaths;
}

/** The path's commands one by one: repeated arguments are the same command again (after a move, a line). */
function* commands(d: string): Generator<[string, number[]]> {
  for (const [, letter, rest] of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
    const arity = ARITY[letter!.toUpperCase()]!;
    if (arity === 0) {
      yield [letter!, []];
      continue;
    }
    const values = arity === 7 ? arcNumbers(rest!) : (rest!.match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    for (let i = 0; i + arity <= values.length; i += arity) {
      const name = i > 0 && letter === 'M' ? 'L' : i > 0 && letter === 'm' ? 'l' : letter!;
      yield [name, values.slice(i, i + arity)];
    }
  }
}

/** An arc's two flags may be written without anything between them: "a5 5 0 013 4". */
function arcNumbers(text: string): number[] {
  const number = String.raw`[\s,]*([-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?)`;
  const flag = String.raw`[\s,]*([01])`;
  return [...text.matchAll(new RegExp(number.repeat(3) + flag.repeat(2) + number.repeat(2), 'gi'))].flatMap((match) => match.slice(1).map(Number));
}

/** Points along an elliptical arc (SVG 2, appendix B.2.4). */
function arc([x1, y1]: Point, v: readonly number[], [x2, y2]: Point, tolerance: number): Point[] {
  let [rx, ry] = [Math.abs(v[0]!), Math.abs(v[1]!)];
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) return [[x2, y2]];
  const turn = (v[2]! * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [hx, hy] = [(x1 - x2) / 2, (y1 - y2) / 2];
  const [px, py] = [cos * hx + sin * hy, cos * hy - sin * hx];
  const grow = Math.sqrt(Math.max(1, (px / rx) ** 2 + (py / ry) ** 2));
  [rx, ry] = [rx * grow, ry * grow];
  const below = (rx * py) ** 2 + (ry * px) ** 2;
  const k = (v[3] === v[4] ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 / below - 1));
  const [qx, qy] = [(k * rx * py) / ry, (-k * ry * px) / rx];
  const [cx, cy] = [cos * qx - sin * qy + (x1 + x2) / 2, sin * qx + cos * qy + (y1 + y2) / 2];
  const from = Math.atan2((py - qy) / ry, (px - qx) / rx);
  let sweep = Math.atan2((-py - qy) / ry, (-px - qx) / rx) - from;
  if (v[4] === 1 && sweep < 0) sweep += 2 * Math.PI;
  if (v[4] === 0 && sweep > 0) sweep -= 2 * Math.PI;
  const steps = Math.max(1, Math.ceil(Math.abs(sweep) / (2 * Math.acos(1 - Math.min(1, tolerance / Math.max(rx, ry))))));
  const points: Point[] = [];
  for (let i = 1; i < steps; i++) {
    const angle = from + (sweep * i) / steps;
    const [ex, ey] = [rx * Math.cos(angle), ry * Math.sin(angle)];
    points.push([cx + cos * ex - sin * ey, cy + sin * ex + cos * ey]);
  }
  return [...points, [x2, y2]];
}

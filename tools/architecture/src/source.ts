/**
 * Reads a source file the way the guards need it: its code without comments and with every string's contents blanked (so a
 * word in a comment or a string is never read as code), and the module specifiers it names.
 */

export interface Lexed {
  /** The text with comments and the contents of strings, templates and regular expressions turned to spaces. Newlines stay. */
  readonly code: string;
  /** Each string literal (and template without `${}`) by the index of its opening quote: its contents as written. */
  readonly strings: ReadonlyMap<number, string>;
  /** Each template with `${}` by the index of its opening backtick: its text, with `*` for each value (`./${name}.ts` is `./*.ts`). */
  readonly templates: ReadonlyMap<number, string>;
}

/** What a module names: an import, an export from, a dynamic import, a glob, a mock or a file next to it. */
export interface Specifier {
  readonly specifier: string;
  /** 1-based. */
  readonly line: number;
  /** Whether it names only types: `import type …`, `export type …`, or `type` before every name in its braces. Anything else may bring a value. */
  readonly typeOnly: boolean;
}

/** Words after which a `/` starts a regular expression rather than a division: they don't end an operand. */
const BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof', 'yield', 'await']);
const WORD = /[\w$]/;

export function lex(text: string): Lexed {
  const out = [...text];
  const strings = new Map<number, string>();
  const templates = new Map<number, string>();
  const n = text.length;
  // The brace depth at which each open `${` of a template closes, and that template's start and text so far.
  const substitutions: number[] = [];
  const open: { at: number; text: string }[] = [];
  let depth = 0;
  // Whether the last token ended an operand (a name, a number, a value, `)` or `]`): a `/` after one is a division, and a
  // `/` anywhere else starts a regular expression. A postfix `!`, `++` or `--` leaves it ended.
  let operand = false;

  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' ';
  };
  /** Scans a template's text from `from`; returns where code goes on (after the closing backtick, or inside a `${`). */
  const template = (from: number, so: { at: number; text: string | null }): number => {
    let j = from;
    while (j < n && text[j] !== '`') {
      if (text[j] === '\\') j += 2;
      else if (text[j] === '$' && text[j + 1] === '{') {
        blank(from, j);
        substitutions.push(++depth);
        open.push({ at: so.at, text: `${so.text ?? ''}${text.slice(from, j)}*` });
        operand = false;
        return j + 2;
      } else j++;
    }
    if (so.text === null) strings.set(so.at, text.slice(from, j));
    else templates.set(so.at, so.text + text.slice(from, j));
    blank(from, j);
    operand = true;
    return j + 1;
  };

  let i = 0;
  while (i < n) {
    const c = text[i]!;
    const next = text[i + 1];
    if (c === '/' && next === '/') {
      const end = text.indexOf('\n', i);
      blank(i, end < 0 ? n : end);
      i = end < 0 ? n : end;
    } else if (c === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      blank(i, end < 0 ? n : end + 2);
      i = end < 0 ? n : end + 2;
    } else if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      strings.set(i, text.slice(i + 1, j));
      blank(i + 1, j);
      operand = true;
      i = j + 1;
    } else if (c === '`') {
      i = template(i + 1, { at: i, text: null });
    } else if (c === '}' && substitutions.at(-1) === depth) {
      substitutions.pop();
      depth--;
      i = template(i + 1, open.pop()!);
    } else if (c === '/' && !operand) {
      let j = i + 1;
      let inClass = false;
      while (j < n && text[j] !== '\n' && (inClass || text[j] !== '/')) {
        if (text[j] === '\\') j++;
        else if (text[j] === '[') inClass = true;
        else if (text[j] === ']') inClass = false;
        j++;
      }
      blank(i + 1, j);
      j++;
      while (j < n && /[a-z]/.test(text[j]!)) j++;
      operand = true;
      i = j;
    } else if (WORD.test(c)) {
      let j = i + 1;
      while (j < n && WORD.test(text[j]!)) j++;
      operand = !BEFORE_REGEX.has(text.slice(i, j));
      i = j;
    } else if (operand && (c === '!' || ((c === '+' || c === '-') && next === c))) {
      // A postfix `!` (not null), `++` or `--`: the operand goes on.
      i += c === '!' ? 1 : 2;
    } else {
      if (c === '{') depth++;
      else if (c === '}') depth--;
      if (!/\s/.test(c)) operand = c === ')' || c === ']';
      i++;
    }
  }
  return { code: out.join(''), strings, templates };
}

/** A `.vue` file's script blocks in place, the rest (template, styles) turned to spaces, so lines keep their numbers. */
export function scriptOf(path: string, text: string): string {
  if (!path.endsWith('.vue')) return text;
  const kept = text.replace(/[^\n]/g, ' ').split('');
  for (const block of text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
    const start = block.index + block[0].indexOf('>') + 1;
    for (let k = 0; k < block[1]!.length; k++) kept[start + k] = text[start + k]!;
  }
  return kept.join('');
}

// Where a specifier's string starts: after the word that names a module (`from`, a side-effect `import`, `import(`…).
const SINGLE = [
  /\bfrom\s*(?=['"])/g,
  /\bimport\s*(?=['"])/g,
  /\bimport\s*\(\s*(?=['"`])/g,
  /\brequire\s*\(\s*(?=['"`])/g,
  /\bvi\s*\.\s*(?:mock|doMock|unmock|doUnmock|importActual|importMock)\s*(?:<[^(]*>)?\s*\(\s*(?=['"`])/g,
];
// Vite's glob takes a pattern or a list of them; a leading `!` leaves files out.
const GLOB = /\bimport\s*\.\s*meta\s*\.\s*glob\s*(?:<[^(]*>)?\s*\(\s*/g;
// A file next to the module, read at run time; a template names a pattern, as an import's does.
const NEAR = /\bnew\s+URL\s*\(\s*(?=['"`])/g;

/**
 * Whether the `from` clause that ends at `end` (where its specifier's string starts) takes only types. A default import, a namespace, a
 * name without its own `type`, and empty braces (the module still runs) are values; so is a value that is itself named `type`.
 */
function takesOnlyTypes(code: string, end: number): boolean {
  const before = code.slice(0, end);
  const start = [...before.matchAll(/\b(?:import|export)\b/g)].at(-1);
  const clause = start && /^(.*)\bfrom\s*$/s.exec(before.slice(start.index + start[0].length))?.[1]?.trim();
  if (!clause) return false;
  // `import type X`, `import type { X }`, `export type * as x`; not `import type, { x }` or `import type from`.
  if (/^type(?:\s+[\w$*]|\s*[{*])/.test(clause)) return true;
  const names =
    /^\{(.*)\}$/s
      .exec(clause)?.[1]
      ?.split(',')
      .map((name) => name.trim())
      .filter(Boolean) ?? [];
  // `type X`, `type X as Y`; not `type as x`, which takes a value named `type`.
  return names.length > 0 && names.every((name) => /^type\s+['"\w$]/.test(name) && !/^type\s+as\s+[\w$]+$/.test(name));
}

/** The specifiers of a text, or of one already lexed. A template with values names a pattern: `import(`./${name}.ts`)` is `./*.ts`. */
export function specifiersOf(source: string | Lexed): Specifier[] {
  const { code, strings, templates } = typeof source === 'string' ? lex(source) : source;
  const lineAt = (index: number) => code.slice(0, index).split('\n').length;
  const found: { at: number; specifier: string; typeOnly: boolean }[] = [];
  const stringAt = (index: number) => strings.get(index);

  for (const pattern of SINGLE) {
    for (const match of code.matchAll(pattern)) {
      const at = match.index + match[0].length;
      const specifier = stringAt(at) ?? templates.get(at);
      if (specifier !== undefined) found.push({ at, specifier, typeOnly: takesOnlyTypes(code, at) });
    }
  }
  for (const match of code.matchAll(GLOB)) {
    let at = match.index + match[0].length;
    const list = code[at] === '[';
    const end = list ? code.indexOf(']', at) : at + 1;
    for (; at < end; at++) {
      const pattern = stringAt(at);
      if (pattern !== undefined) found.push({ at, specifier: pattern.replace(/^!/, ''), typeOnly: false });
    }
  }
  for (const match of code.matchAll(NEAR)) {
    const at = match.index + match[0].length;
    const specifier = stringAt(at) ?? templates.get(at);
    const close = code.indexOf(code[at]!, at + 1);
    if (specifier !== undefined && /^\s*,\s*import\s*\.\s*meta\s*\.\s*url\b/.test(code.slice(close + 1))) found.push({ at, specifier, typeOnly: false });
  }
  return found.sort((a, b) => a.at - b.at).map(({ at, ...named }) => ({ ...named, line: lineAt(at) }));
}

/** Where a pattern matches in the code, outside comments and strings: 1-based lines. Takes a text, or one already lexed. */
export function linesMatching(source: string | Lexed, pattern: RegExp): number[] {
  const { code } = typeof source === 'string' ? lex(source) : source;
  const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
  return [...code.matchAll(global)].map((match) => code.slice(0, match.index).split('\n').length);
}

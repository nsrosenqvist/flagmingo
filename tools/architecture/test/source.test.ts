import { describe, expect, it } from 'vitest';
import { lex, linesMatching, scriptOf, specifiersOf } from '../src/source.ts';

/** The specifiers alone. */
const names = (text: string) => specifiersOf(text).map(({ specifier }) => specifier);

describe('specifiersOf', () => {
  it('reads every way a module names another, with its line', () => {
    const code = [
      "import a from './a';",
      "import type { B } from './b';",
      "import './c.css';",
      "export * from './d';",
      "export { e } from './e';",
      "const f = await import('./f');",
      "const g = import.meta.glob<string>('./g/*.svg', { eager: true });",
      "const h = import.meta.glob(['./h/*.ts', '!./h/skip.ts']);",
      "vi.mock('./i', () => ({}));",
      "const j = new URL('./j.json', import.meta.url);",
      "const k = require('./k');",
      'const l = await import(`./l`);',
      'const m = await import(`./m/${name}.json`);',
      'const n = await import(`../${a}/${`${b}`}.ts`);',
      'const o = new URL(`./o/${name}.json`, import.meta.url);',
      '',
    ].join('\n');
    const lines = {
      './a': 1,
      './b': 2,
      './c.css': 3,
      './d': 4,
      './e': 5,
      './f': 6,
      './g/*.svg': 7,
      './h/*.ts': 8,
      './h/skip.ts': 8,
      './i': 9,
      './j.json': 10,
      './k': 11,
      './l': 12,
      './m/*.json': 13,
      '../*/*.ts': 14,
      './o/*.json': 15,
    };
    expect(specifiersOf(code)).toEqual(Object.entries(lines).map(([specifier, line]) => ({ specifier, line, typeOnly: specifier === './b' })));
  });

  it('reads a statement over several lines at the line of its specifier', () => {
    expect(specifiersOf("import {\n  a,\n  b,\n} from './ab';\n")).toEqual([{ specifier: './ab', line: 4, typeOnly: false }]);
  });

  it('tells what takes only types from what may bring a value', () => {
    const typeOnly = (code: string) => specifiersOf(`const before = 1\nimport { value } from './before'\n${code}\n`).at(-1)!.typeOnly;
    for (const code of [
      "import type A from './a';",
      "import type { A, B as C } from './a';",
      "import type * as a from './a';",
      "import type{A} from './a';",
      "export type { A } from './a';",
      "export type * from './a';",
      "import { type A } from './a';",
      "import {\n  type A, // a comment\n  type B as C,\n} from './a';",
      "export { type A } from './a';",
      "import { type imported } from './a';",
    ])
      expect(typeOnly(code), code).toBe(true);
    for (const code of [
      "import { a, type A } from './a';",
      "import { type A, a } from './a';",
      "import a, { type A } from './a';",
      "import * as a from './a';",
      "import './a';",
      "import {} from './a';",
      "export * from './a';",
      "export { a } from './a';",
      "const a = await import('./a');",
      "const all = import.meta.glob('./a/*.ts');",
      "vi.mock('./a');",
      "const a = await vi.importActual<typeof A>('./a');",
      // Values that are themselves named `type`.
      "import type from './a';",
      "import type, { a } from './a';",
      "import { type } from './a';",
      "import { type as a } from './a';",
    ])
      expect(typeOnly(code), code).toBe(false);
  });

  it('leaves out what is not a module: a comment, a string, a template not imported, a URL of another base', () => {
    const code = [
      "// import x from '../../x';",
      "/* export * from '../../y'; */",
      'const said = "taken from \'../../z\'";',
      'const built = `./${name}.ts`;',
      "const page = new URL('/a', location.href);",
      'const near = new URL(`${name}.json`, FOLDER);',
      "const words = ['from', 'import'];",
      '',
    ].join('\n');
    expect(names(code)).toEqual([]);
  });
});

describe('lex', () => {
  it('blanks comments and the contents of strings, keeping their quotes and the lines', () => {
    const { code, strings } = lex('const a = \'x // y\'; // note\n/* two\nlines */ const b = "q";\n');
    expect(code).toBe(`const a = '      ';        \n      \n         const b = " ";\n`);
    expect([...strings.values()]).toEqual(['x // y', 'q']);
  });

  it('reads a template’s values as code and its text as a string', () => {
    const { code } = lex('const a = `Math.random ${Math.random()} {${{ b: `c ${d}` }.b}}`; Intl;');
    expect(code).toContain('${Math.random()}');
    expect(code).not.toMatch(/`Math/);
    expect(code).toContain('{ b: ` ');
    expect(code.endsWith('`; Intl;')).toBe(true);
  });

  it('tells a regular expression from a division', () => {
    const regex = lex("const quote = /['\"]/g.test(a); const half = a / 2; const x = b / c; // 'end\n");
    expect(regex.code).toBe(`const quote = /    /g.test(a); const half = a / 2; const x = b / c;        \n`);
    expect(lex('return /[/]x/.test(a);').code).toBe('return /    /.test(a);');
    expect(lex("const c = (a) / 2; const d = '/';").strings.get(29)).toBe('/');
    // A postfix `!` (not null), `++` or `--` ends an operand: the `/` after it divides.
    for (const division of ['const share = done.get(code)! / total; Date.now();', 'i++ / 2; Date.now();', 'j-- / 2; Date.now();', 'a! / b; Date.now();']) {
      expect(lex(division).code, division).toBe(division);
    }
    expect(lex('if (!/x/.test(a)) a = -/y/.exec(b);').code).toBe('if (!/ /.test(a)) a = -/ /.exec(b);');
  });

  it('keeps an escaped quote inside its string and ends an unclosed one at the line', () => {
    expect([...lex("const a = 'it\\'s'; const b = 'open\nconst c = 1;").strings.values()]).toEqual(["it\\'s", 'open']);
    expect(lex('/* never closed').code).toBe('               ');
    expect(lex('const t = `a\\`b`;').strings.get(10)).toBe('a\\`b');
  });
});

describe('scriptOf', () => {
  it('keeps a component’s script blocks in place and blanks the rest', () => {
    const vue = '<template>\n  <p>it’s localStorage</p>\n</template>\n<script setup lang="ts">\nconst a = 1;\n</script>\n<style>\np {}\n</style>\n';
    const script = scriptOf('A.vue', vue);
    expect(script.split('\n')).toHaveLength(vue.split('\n').length);
    expect(script.split('\n')[4]).toBe('const a = 1;');
    expect(script).not.toMatch(/localStorage|template|style/);
  });

  it('leaves another file as it is', () => {
    expect(scriptOf('a.ts', '<script>x</script>')).toBe('<script>x</script>');
  });
});

describe('linesMatching', () => {
  it('finds a name in code, not in a comment or a string', () => {
    expect(linesMatching("// Math.random\nconst a = 'Math.random';\nMath.random();\nMath . random;\n", /\bMath\s*\.\s*random\b/)).toEqual([3, 4]);
    expect(linesMatching('Intl; Intl;', /\bIntl\b/g)).toEqual([1, 1]);
  });
});

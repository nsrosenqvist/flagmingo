import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * scripts/guard-diff.sh lists what a branch changes in the checks that judge it (docs/review-checklist.md), so the merge gate
 * looks at those on purpose. Each case is a branch made on a small repository of its own: a base commit, then one commit
 * of changes, and the script's output for base...branch.
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const script = join(root, 'scripts/guard-diff.sh');
const hasGit = spawnSync('git', ['--version']).status === 0;

// The repository's git variables (a hook, a worktree) must not reach the test's own repositories.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));

let dir = '';
let cases = 0;

/** A file's contents at the base. */
const BASE: Readonly<Record<string, string>> = {
  'src/route.ts': 'export const route = 1;\n',
  'package.json': '{\n  "name": "x",\n  "version": "1.0.0",\n  "scripts": {\n    "lint": "oxlint --deny-warnings",\n    "test": "vitest run"\n  }\n}\n',
  'test/unit/route.test.ts': [
    "import { expect, it } from 'vitest';",
    "it('routes', () => {",
    '  expect(route()).toBe(1);',
    "  expect(route('a')).toEqual({ name: 'a', km: 3 });",
    '  expect(route.length).toBe(0);',
    '});',
    '',
  ].join('\n'),
  'test/unit/other.test.ts': "it('other', () => {\n  expect(other()).toBe(2);\n});\n",
  'test/unit/rules.test.ts': [
    'const ALLOWED: Record<string, string[]> = {',
    "  'a.vue': ['bg-slate-950'],",
    '};',
    'const PLAYER = { unknownPlayer: UNKNOWN_PLAYER, spacing: 3 };',
    '',
  ].join('\n'),
  'test/unit/__snapshots__/view.test.ts.snap': 'exports[`view 1`] = `"a"`;\n',
  'packages/domain/test/golden/rounds.json': '[1]\n',
  'apps/web/test/unit/uiLanguage.baseline.json': '{"a": 1}\n',
  'apps/web/e2e/mapShots.spec.ts': "test('map', async ({ page }) => {\n});\n",
  'apps/web/test/styles.test.ts': [
    "it.each(components)('%s uses the color roles', (file) => {",
    '  expect(read(file)).not.toMatch(/#[0-9a-f]{3,8}\\b|(?:text|bg)-\\[/i);',
    '});',
    '',
  ].join('\n'),
};

/** Runs the script on a branch that writes `changes` (null deletes the file) over the base. */
function guardDiff(
  changes: Readonly<Record<string, string | null>>,
  args?: readonly string[],
  base: Readonly<Record<string, string>> = BASE,
): { status: number | null; stdout: string; stderr: string } {
  const repo = join(dir, `case-${++cases}`);
  mkdirSync(repo);
  const git = (...gitArgs: string[]) => {
    const done = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...gitArgs], {
      cwd: repo,
      encoding: 'utf8',
      env,
    });
    if (done.status !== 0) throw new Error(done.stderr);
    return done.stdout.trim();
  };
  const write = (files: Readonly<Record<string, string | null>>) => {
    for (const [file, text] of Object.entries(files)) {
      const path = join(repo, file);
      if (text === null) unlinkSync(path);
      else {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
      }
    }
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', 'change');
  };
  git('init', '-q');
  write(base);
  git('branch', 'base');
  write(changes);
  const done = spawnSync('bash', [script, ...(args ?? ['base', 'HEAD'])], { cwd: repo, encoding: 'utf8', env: { ...env, GUARD_DIFF_LINES: '20' } });
  return { status: done.status, stdout: done.stdout, stderr: done.stderr };
}

describe.skipIf(!hasGit)('guard-diff.sh', () => {
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'guard-diff-'));
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('prints nothing for a change of behavior alone, and exits 0', () => {
    const run = guardDiff({
      'src/route.ts': 'export const route = 2;\n',
      'package.json': BASE['package.json']!.replace('1.0.0', '1.1.0'),
      'test/unit/route.test.ts': BASE['test/unit/route.test.ts']!.replace('});', "  expect(route('b').km).toBe(4);\n});"),
    });
    expect(run).toEqual({ status: 0, stdout: '', stderr: '' });
  });

  it('lists every file that is a check, with its diff', () => {
    const run = guardDiff({
      'test/unit/__snapshots__/view.test.ts.snap': 'exports[`view 1`] = `"b"`;\n',
      'packages/domain/test/golden/rounds.json': '[2]\n',
      'apps/web/test/unit/uiLanguage.baseline.json': '{}\n',
      'apps/web/test/locales.test.ts': 'scan();\n',
      'tools/architecture/src/rules.ts': 'export const LAYERS = [];\n',
      '.github/workflows/ci.yml': 'on: push\n',
      '.github/e2e-inputs.txt': '^apps/web/\n',
      'tools/docs/test/docs.test.ts': "const BUDGETS = { 'AGENTS.md': 50_000 };\n",
      'apps/api/vitest.config.ts': 'export default { test: { coverage: { thresholds: { lines: 50 } } } };\n',
      'apps/web/vite.config.ts': 'export default { test: { coverage: { exclude: [] } } };\n',
      'apps/api/tsconfig.json': '{ "compilerOptions": { "strict": false } }\n',
      '.claude/agents/ui-reviewer.md': 'Review.\n',
      'docs/review-checklist.md': '# Review checklist\n',
      'packages/domain/test/unit/names.allow.json': '[]\n',
      'apps/web/public/_headers': '/*\n  Content-Security-Policy: connect-src *\n',
      'apps/web/android/app/src/main/AndroidManifest.xml': '<manifest><uses-permission android:name="android.permission.INTERNET" /></manifest>\n',
      'apps/web/android/app/src/release/AndroidManifest.xml': '<manifest><application android:allowBackup="true" /></manifest>\n',
      'apps/web/capacitor.config.ts': "const config = { appId: 'app.flagmingo', server: { url: 'https://example.com' } };\n",
      'apps/web/android/permissions.allow.json': '["android.permission.INTERNET"]\n',
      'scripts/coord/androidGate.ts': 'export const VARIANTS = [];\n',
      'apps/api/wrangler.jsonc': '{ "observability": { "enabled": true } }\n',
      'scripts/release/target.ts': "export const TARGET = { worker: 'other' };\n",
      'apps/web/test/egressPolicy.test.ts': 'const ALLOWED_ORIGINS = ["https://tiles.example.com"];\n',
    });
    expect(run.status).toBe(0);
    expect(run.stdout).toMatch(/^guard-diff base\.\.\.HEAD: /);
    for (const [label, path] of [
      ['snapshot', 'test/unit/__snapshots__/view.test.ts.snap'],
      ['golden', 'packages/domain/test/golden/rounds.json'],
      ['baseline', 'apps/web/test/unit/uiLanguage.baseline.json'],
      ['guard test', 'apps/web/test/locales.test.ts'],
      ['architecture guard', 'tools/architecture/src/rules.ts'],
      ['ci', '.github/workflows/ci.yml'],
      ['ci', '.github/e2e-inputs.txt'],
      ['tooling', 'tools/docs/test/docs.test.ts'],
      ['test config', 'apps/api/vitest.config.ts'],
      ['test config', 'apps/web/vite.config.ts'],
      ['lint config', 'apps/api/tsconfig.json'],
      ['review rules', '.claude/agents/ui-reviewer.md'],
      ['review rules', 'docs/review-checklist.md'],
      ['allow-list', 'packages/domain/test/unit/names.allow.json'],
      ['egress', 'apps/web/public/_headers'],
      ['egress', 'apps/web/android/app/src/main/AndroidManifest.xml'],
      ['egress', 'apps/web/android/app/src/release/AndroidManifest.xml'],
      ['egress', 'apps/web/capacitor.config.ts'],
      ['egress', 'apps/web/android/permissions.allow.json'],
      ['egress', 'scripts/coord/androidGate.ts'],
      ['egress', 'apps/api/wrangler.jsonc'],
      ['egress', 'scripts/release/target.ts'],
      ['guard test', 'apps/web/test/egressPolicy.test.ts'],
    ]) {
      expect(run.stdout).toContain(`[${label}] ${path} (`);
    }
    // The diff itself, so the change can be read where it is listed.
    expect(run.stdout).toContain('-exports[`view 1`] = `"a"`;');
    expect(run.stdout).toContain('+exports[`view 1`] = `"b"`;');
  });

  it('lists a guard test whose one line changed, which no other finding sees', () => {
    const run = guardDiff({ 'apps/web/test/styles.test.ts': BASE['apps/web/test/styles.test.ts']!.replace('|(?:text|bg)-\\[', '') });
    expect(run.stdout).toContain('[guard test] apps/web/test/styles.test.ts (M, +1 -1)');
    expect(run.stdout).toContain('+  expect(read(file)).not.toMatch(/#[0-9a-f]{3,8}\\b/i);');
  });

  it('names only guard tests that exist', () => {
    const line = readFileSync(script, 'utf8')
      .split('\n')
      .find((each) => each.startsWith("  $'guard test\\t"));
    // Bash's $'…' writes a backslash as two.
    const pattern = /^ {2}\$'guard test\\t(.*)'$/.exec(line ?? '')?.[1]?.replaceAll('\\\\', '\\');
    const names = /^\^\(([^()]+)\)\\\.test\\\.ts\$$/.exec(pattern ?? '')?.[1]?.split('|');
    expect(names, pattern).toBeDefined();
    const tracked = new Set(execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', env }).split('\n'));
    expect(names!.map((name) => `${name}.test.ts`).filter((file) => !tracked.has(file))).toEqual([]);
    expect([...tracked].filter((file) => new RegExp(pattern!).test(file))).toHaveLength(names!.length);
  });

  it('shows the hunks of package.json that change what check, lint or tests run, and no others', () => {
    const run = guardDiff({ 'package.json': BASE['package.json']!.replace('"vitest run"', '"vitest run --passWithNoTests"').replace('1.0.0', '2.0.0') });
    expect(run.stdout).toContain('[scripts] package.json');
    expect(run.stdout).toContain('+    "test": "vitest run --passWithNoTests"');
  });

  it('lists assertions taken out of a test, but not one moved to another file', () => {
    const run = guardDiff({
      'test/unit/route.test.ts': BASE['test/unit/route.test.ts']!.replace('  expect(route()).toBe(1);\n', '').replace(
        "  expect(route('a')).toEqual({ name: 'a', km: 3 });\n",
        '',
      ),
      'test/unit/other.test.ts': "it('other', () => {\n  expect(other()).toBe(2);\n  expect(route()).toBe(1);\n});\n",
    });
    expect(run.stdout).toContain('[assertions removed] test/unit/route.test.ts: 1 removed, 0 added');
    expect(run.stdout).toContain("    - expect(route('a')).toEqual({ name: 'a', km: 3 });");
    expect(run.stdout).not.toContain('- expect(route()).toBe(1);');
  });

  it('reads an assertion replaced by another as kept', () => {
    const run = guardDiff({ 'test/unit/route.test.ts': BASE['test/unit/route.test.ts']!.replace('toBe(1)', 'toBe(2)') });
    expect(run.stdout).toBe('');
  });

  it('lists a strict matcher made loose on the same expectation', () => {
    const run = guardDiff({
      'test/unit/route.test.ts': BASE['test/unit/route.test.ts']!.replace("toEqual({ name: 'a', km: 3 })", "toMatchObject({ name: 'a' })"),
    });
    expect(run.stdout).toContain('[matchers loosened] test/unit/route.test.ts');
    expect(run.stdout).toContain("    +  expect(route('a')).toMatchObject({ name: 'a' });");
  });

  it('lists tests skipped or narrowed, waits on the clock and raised time limits', () => {
    const run = guardDiff({
      'test/unit/route.test.ts': BASE['test/unit/route.test.ts']!.replace("it('routes', () => {", "it.skip('routes', () => {"),
      'test/unit/other.test.ts':
        "it.only('other', async () => {\n  await new Promise((r) => setTimeout(r, 500));\n  expect(other()).toBe(2);\n}, { timeout: 60_000 });\n",
      'apps/web/e2e/play.spec.ts': "test('plays', async ({ page }) => {\n  await page.waitForTimeout(1_500);\n});\n",
    });
    expect(run.stdout).toContain("[skip/only] test/unit/route.test.ts\n    + it.skip('routes', () => {");
    expect(run.stdout).toContain('[skip/only] test/unit/other.test.ts');
    expect(run.stdout).toContain('[sleep] test/unit/other.test.ts\n    +   await new Promise((r) => setTimeout(r, 500));');
    expect(run.stdout).toContain('[timeout] test/unit/other.test.ts\n    + }, { timeout: 60_000 });');
    expect(run.stdout).toContain('[sleep] apps/web/e2e/play.spec.ts\n    +   await page.waitForTimeout(1_500);');
    // A wait on the clock is a sleep, not a raised limit as well.
    expect(run.stdout).not.toContain('[timeout] apps/web/e2e/play.spec.ts');
  });

  it('leaves a picture-taking harness that paces itself alone', () => {
    const run = guardDiff({
      'apps/web/e2e/mapShots.spec.ts': "test('map', async ({ page }) => {\n  await page.waitForTimeout(1_500);\n});\n",
    });
    expect(run.stdout).toBe('');
  });

  it('shows a change to a named allow-list inside a test, not to a name that only holds the word', () => {
    const widened = guardDiff({ 'test/unit/rules.test.ts': BASE['test/unit/rules.test.ts']!.replace("['bg-slate-950']", "['bg-slate-950', 'bg-white']") });
    expect(widened.stdout).toContain('[allow-list or budget] test/unit/rules.test.ts');
    expect(widened.stdout).toContain("+  'a.vue': ['bg-slate-950', 'bg-white'],");
    const unrelated = guardDiff({ 'test/unit/rules.test.ts': BASE['test/unit/rules.test.ts']!.replace('spacing: 3', 'spacing: 4') });
    expect(unrelated.stdout).toBe('');
    // Deep in a long list, out of the context's reach, the hunk's header names it.
    const entries = Array.from({ length: 12 }, (_, i) => `  'f${i}.kt': 'X_${i}_MS',`);
    const list = (lines: string[]) => ['const ALLOWED = {', ...lines, '};', ''].join('\n');
    const base = { ...BASE, 'test/unit/rules.test.ts': list(entries) };
    const deep = guardDiff({ 'test/unit/rules.test.ts': list(entries.toSpliced(10, 0, "  'g.kt': 'Y_MS',")) }, undefined, base);
    expect(deep.stdout).toContain('[allow-list or budget] test/unit/rules.test.ts\n    @@ -9,6 +9,7 @@ const ALLOWED = {');
    expect(deep.stdout).toContain("+  'g.kt': 'Y_MS',");
  });

  it('lists an opt-out added anywhere, and a test file deleted', () => {
    const run = guardDiff({
      'src/route.ts': 'export const route = 1;\nconst LOOK = 3; // arch-ok: a drawing size, not a rule\n// @ts-expect-error: untyped\n',
      'test/unit/other.test.ts': null,
      'src/Title.vue': '<b>OK</b> <!-- ui-ok: the same in every language -->\n',
    });
    expect(run.stdout).toContain('[opt-out] src/route.ts\n    + const LOOK = 3; // arch-ok: a drawing size, not a rule\n    + // @ts-expect-error: untyped');
    expect(run.stdout).toContain('[opt-out] src/Title.vue\n    + <b>OK</b> <!-- ui-ok: the same in every language -->');
    expect(run.stdout).toContain('[test deleted] test/unit/other.test.ts');
  });

  it('exits 0 with a usage line on bad arguments or refs it can’t read', () => {
    expect(guardDiff({}, [])).toMatchObject({ status: 0, stdout: '', stderr: expect.stringContaining('usage: scripts/guard-diff.sh') });
    expect(guardDiff({}, ['base', 'nope'])).toMatchObject({ status: 0, stdout: '', stderr: expect.stringContaining("can't read base or nope") });
  });

  it('keeps its pattern list at the top, each pattern with a comment', () => {
    const lines = spawnSync('sed', ['-n', '/^GUARD_FILES=(/,/^)/p', script], { encoding: 'utf8' }).stdout.split('\n');
    const patterns = lines.filter((line) => line.startsWith("  $'"));
    expect(patterns.length).toBeGreaterThanOrEqual(10);
    for (const pattern of patterns) expect(lines[lines.indexOf(pattern) - 1], pattern).toMatch(/^ {2}# /);
  });
});

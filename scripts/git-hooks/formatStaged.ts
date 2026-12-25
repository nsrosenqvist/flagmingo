/**
 * The pre-commit hook's work: formats the staged files with oxfmt (the root's `.oxfmtrc.json`) and stages the result.
 *
 * It formats what is staged, never the working tree's version: the staged blobs are written to a scratch folder (`git
 * checkout-index`), formatted there, and put back in the index (`git hash-object -w`, `git update-index --cacheinfo`). A file
 * staged whole then gets the formatted text in the working tree too. A partly staged file (`git add -p`) keeps its unstaged
 * lines: its working-tree copy is formatted on its own, so the commit holds the formatted staged part and the working tree
 * the formatted whole, and nothing is merged or lost.
 */
import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * What oxfmt formats, of the kinds the repository holds (gitHooks.test.ts asks oxfmt); anything else is left alone without
 * being copied out. `.oxfmtrc.json`'s ignorePatterns (Markdown, GeoJSON…) then decide, as for `oxfmt .`.
 */
export const FORMATTED =
  /\.(?:[cm]?[jt]sx?|vue|json|jsonc|json5|geojson|webmanifest|css|scss|less|html|ya?ml|toml|graphql|gql|hbs|handlebars|md|mdx|markdown)$/;
/** What oxfmt reads beside the files: its config (ignorePatterns relative to it) and `.editorconfig` (which it also honors). */
const CONFIGS = ['.oxfmtrc.json', '.editorconfig'];
/** Paths per oxfmt or git call, under any command-line limit. */
const BATCH = 200;

export interface StagedEntry {
  mode: string;
  sha: string;
  path: string;
}

/** A file the hook restaged: its index entry went from blob `from` to the formatted blob `to`. */
export interface Restaged {
  mode: string;
  path: string;
  from: string;
  to: string;
}

export type FormatResult = { kind: 'ok'; formatted: Restaged[] } | { kind: 'skipped'; reason: string } | { kind: 'failed'; output: string };

/** Index entries `git ls-files -s -z` prints, regular files only (no symlinks, no submodules), stage 0 (no conflicts). */
export function parseStagedEntries(lsFiles: string): StagedEntry[] {
  return lsFiles
    .split('\0')
    .filter((line) => line !== '')
    .map((line) => {
      const [meta = '', path = ''] = line.split('\t');
      const [mode = '', sha = '', stage = ''] = meta.split(' ');
      return { mode, sha, stage, path };
    })
    .filter((entry) => entry.stage === '0' && (entry.mode === '100644' || entry.mode === '100755') && FORMATTED.test(entry.path))
    .map(({ mode, sha, path }) => ({ mode, sha, path }));
}

function batches<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += BATCH) out.push(items.slice(i, i + BATCH));
  return out;
}

function git(root: string, args: string[], input?: string): string {
  const result = spawnSync('git', args, { cwd: root, input, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (result.error !== undefined || result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr || result.error?.message}`);
  return result.stdout;
}

function run(bin: string, args: string[], options: SpawnSyncOptions): { ok: boolean; output: string } {
  const result = spawnSync(bin, args, { ...options, encoding: 'utf8', maxBuffer: 1 << 28 });
  return { ok: result.error === undefined && result.status === 0, output: `${result.stdout ?? ''}${result.stderr ?? ''}${result.error?.message ?? ''}` };
}

/** Passes oxfmt makes at most before a file reads as formatted. */
const MAX_PASSES = 3;

/**
 * Formats `paths` in `cwd` until oxfmt's check passes: oxfmt 0.81 isn't idempotent on some method chains (a chain it breaks
 * over lines one pass joins back the next), and `format:check` would fail a file formatted once.
 */
function settle(oxfmt: string, paths: string[], cwd: string): { ok: boolean; output: string } {
  let output = '';
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const written = run(oxfmt, ['--write', '--no-error-on-unmatched-pattern', ...paths], { cwd });
    if (!written.ok) return written;
    const check = run(oxfmt, ['--check', '--no-error-on-unmatched-pattern', ...paths], { cwd });
    if (check.ok) return check;
    output = check.output;
  }
  return { ok: false, output: `oxfmt didn't settle after ${MAX_PASSES} passes:\n${output}` };
}

/** Formats the files staged in `root`'s index with the oxfmt at `oxfmt`, restaging what changed. */
export function formatStaged(root: string, oxfmt: string): FormatResult {
  if (!existsSync(oxfmt)) return { kind: 'skipped', reason: `oxfmt is not installed (${oxfmt}); run pnpm install. The staged files were not formatted.` };
  const staged = git(root, ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'])
    .split('\0')
    .filter((path) => path !== '');
  if (staged.length === 0) return { kind: 'ok', formatted: [] };
  const entries = batches(staged).flatMap((paths) => parseStagedEntries(git(root, ['ls-files', '-s', '-z', '--', ...paths])));
  if (entries.length === 0) return { kind: 'ok', formatted: [] };

  const scratch = mkdtempSync(join(tmpdir(), 'oxfmt-staged-'));
  try {
    // The staged blobs, and the configs as they stand in the working tree.
    git(root, ['checkout-index', `--prefix=${scratch}/`, '-z', '--stdin'], entries.map((entry) => entry.path).join('\0'));
    for (const config of CONFIGS) if (existsSync(join(root, config))) copyFileSync(join(root, config), join(scratch, config));
    for (const paths of batches(entries.map((entry) => entry.path))) {
      const result = settle(oxfmt, paths, scratch);
      if (!result.ok) return { kind: 'failed', output: result.output.trim() };
    }

    const shas = batches(entries).flatMap((group) =>
      git(root, ['hash-object', '-w', '--no-filters', '--stdin-paths'], group.map((entry) => join(scratch, entry.path)).join('\n'))
        .trim()
        .split('\n'),
    );
    const changed = entries.flatMap((entry, i) => (shas[i] !== undefined && shas[i] !== entry.sha ? [{ ...entry, sha: shas[i], from: entry.sha }] : []));
    if (changed.length === 0) return { kind: 'ok', formatted: [] };
    // Before restaging: a file whose working tree differs from what was staged is partly staged.
    const partly = new Set(
      batches(changed.map((entry) => entry.path)).flatMap((paths) =>
        git(root, ['diff', '--name-only', '-z', '--', ...paths])
          .split('\0')
          .filter((path) => path !== ''),
      ),
    );
    git(root, ['update-index', '-z', '--index-info'], changed.map((entry) => `${entry.mode} ${entry.sha} 0\t${entry.path}\0`).join(''));
    const whole = changed.filter((entry) => !partly.has(entry.path));
    for (const entry of whole) writeFileSync(join(root, entry.path), readFileSync(join(scratch, entry.path)));
    // Whole files now read back as the index has them, so `git status` shows no change for them.
    if (whole.length > 0) git(root, ['update-index', '-q', '--refresh']);
    const kept = [...partly].filter((path) => existsSync(join(root, path)) && lstatSync(join(root, path)).isFile());
    // Best effort: a working-tree copy that doesn't parse stays as it is; the commit itself was formatted.
    for (const paths of batches(kept)) settle(oxfmt, paths, root);
    return { kind: 'ok', formatted: changed.map((entry) => ({ mode: entry.mode, path: entry.path, from: entry.from, to: entry.sha })) };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

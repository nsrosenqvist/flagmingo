/**
 * `git commit <paths>` (or `--only`) commits from a temporary index, and git has already written the real index's next state
 * (`index.lock`) before the hooks run. The pre-commit hook formats the temporary one, so the commit and the working tree are
 * formatted, while the real index would keep each path's unformatted blob: `git status` would show the file changed both ways.
 * pre-commit records what it restaged there; post-commit, with the real index in place, sets those entries to the commit's
 * blobs. `git commit -a` and a plain `git commit` use the real index (or its lock) and need none of this.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Restaged } from './formatStaged.ts';

/** The record pre-commit leaves for post-commit, in the worktree's own git folder. */
export const PENDING = 'flags-format-only-commit.json';

function git(root: string, args: string[], env: NodeJS.ProcessEnv = process.env): { ok: boolean; out: string } {
  const result = spawnSync('git', args, { cwd: root, env, encoding: 'utf8' });
  return { ok: result.error === undefined && result.status === 0, out: (result.stdout ?? '').trim() };
}

function pendingFile(root: string): string {
  return resolve(root, git(root, ['rev-parse', '--git-path', PENDING]).out);
}

/** Whether `indexFile` (the hook's `GIT_INDEX_FILE`) is a temporary index: neither the real one nor its lock. */
export function isTemporaryIndex(indexFile: string | undefined, realIndex: string): boolean {
  if (indexFile === undefined || indexFile === '') return false;
  return indexFile !== realIndex && indexFile !== `${realIndex}.lock`;
}

/** pre-commit: forgets an earlier commit's record, then records what it restaged when the commit uses a temporary index. */
export function recordForRealIndex(root: string, restaged: readonly Restaged[], env: NodeJS.ProcessEnv = process.env): void {
  const file = pendingFile(root);
  rmSync(file, { force: true });
  const { GIT_INDEX_FILE: indexFile, ...rest } = env;
  // `--git-path index` follows GIT_INDEX_FILE: asked without it, git names the real one.
  const realIndex = resolve(root, git(root, ['rev-parse', '--git-path', 'index'], rest).out);
  if (restaged.length === 0 || !isTemporaryIndex(indexFile === undefined ? undefined : resolve(root, indexFile), realIndex)) return;
  writeFileSync(file, JSON.stringify(restaged));
}

/**
 * post-commit: sets each recorded path in the real index to the blob the commit holds, only where the index still has the
 * unformatted blob and the commit the formatted one (anything else changed it since). Returns the paths it set.
 */
export function applyToRealIndex(root: string): string[] {
  const file = pendingFile(root);
  if (!existsSync(file)) return [];
  const restaged = JSON.parse(readFileSync(file, 'utf8')) as Restaged[];
  rmSync(file, { force: true });
  const set = restaged.filter((entry) => {
    const index = git(root, ['ls-files', '-s', '--', entry.path]).out.split(/\s/)[1];
    const committed = git(root, ['rev-parse', '-q', '--verify', `HEAD:${entry.path}`]).out;
    return index === entry.from && committed === entry.to;
  });
  if (set.length === 0) return [];
  spawnSync('git', ['update-index', '-z', '--index-info'], { cwd: root, input: set.map((e) => `${e.mode} ${e.to} 0\t${e.path}\0`).join('') });
  git(root, ['update-index', '-q', '--refresh']);
  return set.map((entry) => entry.path);
}

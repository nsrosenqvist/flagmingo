/**
 * The root package's `prepare` script: points git at these hooks (`core.hooksPath`). Worktrees share the setting; a relative
 * path is read from each worktree's own root. Nothing happens in CI (GitHub sets `CI`), nor where there is no git checkout (a
 * container build copying the sources).
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOOKS_PATH = 'scripts/git-hooks';

/** Whether to install the hooks: in a git checkout (`.git` a folder or a worktree's file), outside CI. */
export function shouldInstall(env: Readonly<Record<string, string | undefined>>, hasGit: boolean): boolean {
  return hasGit && (env.CI ?? '') === '';
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (shouldInstall(process.env, existsSync(join(root, '.git')))) {
    const result = spawnSync('git', ['config', 'core.hooksPath', HOOKS_PATH], { cwd: root, stdio: 'inherit' });
    if (result.error !== undefined || result.status !== 0) console.warn('git-hooks: could not set core.hooksPath.');
  }
}

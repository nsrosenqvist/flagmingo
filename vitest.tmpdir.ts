import { mkdirSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Where tests' temp files go when the machine gives them nothing better: `~/.cache/vitest-tmp` when no temp directory is
 * set (`TMPDIR`, `TMP` or `TEMP`, which Node's `os.tmpdir()` reads) and `/tmp` is a tmpfs, that is RAM (Linux only:
 * `mounts` is `/proc/mounts`). Else undefined: the run keeps the system's choice.
 *
 * One folder for every run, not one each: Vitest's coverage lock (`vitest-coverage-<hash>.lock` in the temp directory)
 * keeps two runs from writing the same report only when both look in the same place.
 */
export function diskTmpDir(env: Readonly<Record<string, string | undefined>>, platform: string, mounts: string, home: string): string | undefined {
  if (platform !== 'linux' || ['TMPDIR', 'TMP', 'TEMP'].some((name) => (env[name] ?? '') !== '')) return undefined;
  return tmpIsRam(mounts) ? join(home, '.cache', 'vitest-tmp') : undefined;
}

/** Whether `/tmp` sits on a tmpfs: the last mount of `/tmp` itself, else of `/`, decides (later mounts hide earlier ones). */
export function tmpIsRam(mounts: string): boolean {
  let tmp: string | undefined;
  let rootfs: string | undefined;
  for (const line of mounts.split('\n')) {
    const [, point, type] = line.split(' ');
    if (point === '/tmp') tmp = type;
    else if (point === '/') rootfs = type;
  }
  return (tmp ?? rootfs) === 'tmpfs';
}

/**
 * Runs when a Vitest config imports this file, before Vitest starts: Vitest takes its temp folder (the modules it
 * transforms) from `os.tmpdir()` as it starts, and workers inherit `TMPDIR`, so tests'
 * own temp folders go there too. globalSetup would be too late. A second load (globalSetup's) finds `TMPDIR` set.
 * Only under Vitest (which sets `VITEST` before it loads a config): apps/web's vite.config.ts imports this file for its
 * test block, and `vite` and `vite build` keep the system's temp directory.
 */
function moveTmpDirToDisk(): void {
  let mounts = '';
  try {
    mounts = readFileSync('/proc/mounts', 'utf8');
  } catch {
    return;
  }
  const dir = diskTmpDir(process.env, process.platform, mounts, homedir());
  if (dir === undefined) return;
  mkdirSync(dir, { recursive: true });
  process.env.TMPDIR = dir;
}

if ((process.env.VITEST ?? '') !== '') moveTmpDirToDisk();

/**
 * Global setup for every package's tests. Vitest 5 keeps the modules it transforms in a folder under the OS temp
 * directory for each run, and removes its projects' folders on exit but not the root's: every run left one behind.
 * In /tmp (RAM on the owner's machine) they reached 12 GB in five days and ran the machine out of memory. The
 * teardown removes it once the run is over (a run that is killed leaves it behind, under ~/.cache/vitest-tmp when this
 * file chose that: on disk, not in RAM). `_tmpDir` is Vitest's own; without it, nothing is removed.
 */
export default function setup(project: { readonly vitest: object }): () => Promise<void> {
  // Every package's tests run on UTC's clock, as CI's do, so a test that leans on the machine's time zone fails here
  // too and not only after a push (three did on 2026-10-12). `TEST_TZ` runs them in another zone on purpose.
  process.env.TZ = process.env.TEST_TZ ?? 'UTC';
  return async () => {
    const dir = (project.vitest as { _tmpDir?: unknown })._tmpDir;
    if (typeof dir === 'string' && dir.length > 0) await rm(dir, { recursive: true, force: true });
  };
}

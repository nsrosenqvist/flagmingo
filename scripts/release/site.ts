/**
 * What every release of https://flagmingo.app goes through, by hand (release.ts) and in GitHub's workflow (ci.ts): the target it is held to,
 * the build's checks, whose Worker it replaces, wrangler and what it is told, and the check of the live site.
 */
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildProblems, digestOf } from './build.ts';
import { smokeProblems } from './smoke.ts';
import {
  assetsFolder,
  holdsHostname,
  liveVersions,
  ORIGIN,
  ownership,
  releasedVersions,
  resolvedConfig,
  TARGET,
  targetProblems,
  TRIGGERS_QUESTION,
  type Released,
} from './target.ts';

/** Why there is no release, in words for a person. */
export class Refusal extends Error {}

/**
 * The environment a step gets: only what it needs. The build must not take a `VITE_…` variable from the shell (VITE_TEST_HOOKS puts the
 * suite's hooks in), nor see Cloudflare's token; and wrangler must not take one that changes its target (CLOUDFLARE_ENV,
 * WRANGLER_CI_OVERRIDE_NAME) or that has it answer its own questions with yes (CI).
 */
export function stepEnvironment(from: NodeJS.ProcessEnv, step: 'build' | 'wrangler'): NodeJS.ProcessEnv {
  const every =
    /^(?:PATH|HOME|USER|SHELL|LANG|LC_\w+|TERM|COLORTERM|TMPDIR|XDG_\w+|DBUS_SESSION_BUS_ADDRESS|DISPLAY|WAYLAND_DISPLAY|BROWSER|PNPM_HOME|COORD_\w+)$/;
  const credentials = /^CLOUDFLARE_(?:ACCOUNT_ID|API_TOKEN)$/;
  const kept = Object.entries(from).filter(([name]) => every.test(name) || (step === 'wrangler' && credentials.test(name)));
  return { ...Object.fromEntries(kept), WRANGLER_SEND_METRICS: 'false' };
}

/** Whether a value has the form of a Cloudflare account's id. */
export const isAccountId = (value: string | undefined): boolean => /^[0-9a-f]{32}$/.test(value ?? '');

export type Wrangler = (args: readonly string[], options: { readonly shown: boolean; readonly output?: string }) => SpawnSyncReturns<string>;

/**
 * The wrangler of `tree`, for Flagmingo's environment alone. `held` is an open file every call keeps open too (release.ts's lock). With
 * `isCi` it knows that its output is public, and leaves the account's name out. It also answers its own questions then, so ci.ts runs only
 * commands that can't take anything over.
 */
export const wranglerIn =
  (tree: string, { held, isCi = false }: { readonly held?: number | undefined; readonly isCi?: boolean } = {}): Wrangler =>
  (args, { shown, output }) =>
    spawnSync(join(tree, 'apps/api/node_modules/.bin/wrangler'), [...args, '--config', 'wrangler.jsonc', '--env', TARGET.environment], {
      cwd: join(tree, 'apps/api'),
      env: {
        ...stepEnvironment(process.env, 'wrangler'),
        ...(isCi ? { CI: 'true' } : {}),
        ...(output === undefined ? {} : { WRANGLER_OUTPUT_FILE_PATH: output }),
      },
      encoding: 'utf8',
      stdio: shown ? [isCi ? 'ignore' : 'inherit', 'inherit', 'inherit', held] : ['pipe', 'pipe', 'pipe', held],
    });

/** Runs a command that changes something, with what wrangler wrote down about it: that says what it did, its messages don't. */
export function recorded(wrangler: Wrangler, tree: string, args: readonly string[]): { readonly isDone: boolean; readonly record: string } {
  const output = join(tree, 'apps/api/.wrangler/release.ndjson');
  mkdirSync(dirname(output), { recursive: true });
  rmSync(output, { force: true });
  const run = wrangler(args, { shown: true, output });
  return { isDone: run.status === 0, record: existsSync(output) ? readFileSync(output, 'utf8') : '' };
}

/** The folder to build and upload, once the config as wrangler reads it is held to the target; wrangler throws where the environment is missing. */
export function uploadedFolder(tree: string): string {
  let problems: string[];
  try {
    const config = resolvedConfig(tree);
    problems = targetProblems(config);
    if (problems.length === 0) return assetsFolder(tree, config);
  } catch (error) {
    problems = [(error as Error).message];
  }
  throw new Refusal(`apps/api/wrangler.jsonc would not deploy Flagmingo's site alone:\n${indented(problems)}`);
}

/** The digest of a build that can be released: the same right before the upload, or something else wrote it meanwhile. */
export function checkedBuild(dist: string): string {
  const problems = buildProblems(dist);
  if (problems.length > 0) throw new Refusal(`this build can't be released:\n${indented(problems)}`);
  return digestOf(dist);
}

const indented = (problems: readonly string[]) => problems.map((problem) => `  ${problem}`).join('\n');

/** Whether the account's Worker of our name is ours, or there is none, and its last releases; a Worker that no release made is refused. */
export function ownVersions(wrangler: Wrangler, hasReleased: boolean): { readonly owner: 'ours' | 'new'; readonly released: readonly Released[] } {
  const answer = wrangler(['versions', 'list', '--name', TARGET.worker, '--json'], { shown: false });
  const owner = ownership(answer, hasReleased);
  if (owner.kind === 'refuse') throw new Refusal(owner.why);
  return { owner: owner.kind, released: owner.kind === 'ours' ? releasedVersions(answer.stdout) : [] };
}

/**
 * Whether Cloudflare says that our Worker holds the hostname. Wrangler stops before it asks where the folder to upload isn't there, and a
 * release by hand asks before it builds: so the folder is made, empty, for the build to fill.
 */
export function cloudflareSaysOurs(wrangler: Wrangler, dist: string): boolean {
  mkdirSync(dist, { recursive: true });
  return holdsHostname(wrangler(TRIGGERS_QUESTION, { shown: false }));
}

/** The versions the Worker serves now: one, or several while a person moves the site to a new one bit by bit. */
export function versionsNow(wrangler: Wrangler): readonly [string, ...string[]] {
  const status = wrangler(['deployments', 'status', '--name', TARGET.worker, '--json'], { shown: false });
  const [first, ...more] = status.status === 0 ? liveVersions(status.stdout) : [];
  if (first === undefined)
    throw new Refusal(`couldn't tell which version of ${TARGET.worker} is live, to roll back to:\n${(status.stderr || status.stdout).trim()}`);
  return [first, ...more];
}

/** A command for a person to run, with the account and the Worker named (README.md, "Rolling back"). */
export const wranglerLine = (command: string): string =>
  `CLOUDFLARE_ACCOUNT_ID=<the account's id> pnpm --filter @flags/api exec wrangler ${command} --name ${TARGET.worker} --env ${TARGET.environment}`;

/**
 * What `check` finds wrong once it had its time: asked again until it finds nothing, or `patience` ms have passed. What it found last counts.
 */
export async function lastingProblems(
  check: () => Promise<string[]>,
  { patience, pause, isStopped = () => false }: { readonly patience: number; readonly pause: number; readonly isStopped?: () => boolean },
): Promise<string[]> {
  const until = Date.now() + patience;
  for (;;) {
    const problems = await check();
    if (problems.length === 0 || Date.now() + pause > until || isStopped()) return problems;
    await new Promise((resume) => setTimeout(resume, pause));
  }
}

/**
 * What is wrong with the live site as a copy of the build in `dist`. The first release waits for its certificate, a later one to spread:
 * for some seconds one address can come from a server that has the new version and the next from one that still has the old, so one right
 * answer says nothing of the others. The whole check is made again until all of them are right.
 */
export async function liveProblems(dist: string, isStopped: () => boolean = () => false): Promise<string[]> {
  console.log(`Waiting for ${ORIGIN} to serve it, five minutes at most …`);
  return lastingProblems(() => smokeProblems(ORIGIN, dist), { patience: 5 * 60_000, pause: 5000, isStopped });
}

/**
 * The release workflow's first step (.github/workflows/release.yml): which commit is released, and whether the Android app is built too.
 *
 *   COMMIT=<a commit of main, or nothing> BUILD_APK=<true to build it anyway> node scripts/release/pick.ts
 *
 * It runs on main's newest commit, reads the repository's CI runs and what the release `tester` says about the last app, with `gh`, and
 * writes what the jobs after it need. A run that is started again as a whole picks again.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ONLINE_ONLY } from '../../apps/web/vite.site.ts';
import { gh, output, runNumber, step, summary } from './actions.ts';
import { versionProblem, type LastApp } from './apk.ts';
import { changesSince, git as gitIn, lastRelease } from './history.ts';
import { Refusal } from './site.ts';
import { repository } from './smoke.ts';
import { lastApp } from './tester.ts';

/** One of CI's runs on a push to main, as `gh run list` tells it, newest first. */
export interface CiRun {
  readonly headSha: string;
  readonly status: string;
  readonly conclusion: string;
}

/** What the workflow of a commit needs in it: the scripts of the commit release it, so an older one can't be. */
export const NEEDED_SCRIPT = 'scripts/release/ci.ts';

/** What CI says of a commit, by its newest run. */
export function ciSays(runs: readonly CiRun[], commit: string): string {
  const run = runs.find(({ headSha }) => headSha === commit);
  if (run === undefined) return 'has no CI run';
  return run.status === 'completed' ? `has CI "${run.conclusion}"` : 'has CI running';
}
const isGreen = (runs: readonly CiRun[], commit: string) => ciSays(runs, commit) === 'has CI "success"';

/** The newest of main's commits (`onMain`, newest first) whose CI passed. */
export function newestGreen(onMain: readonly string[], runs: readonly CiRun[]): string {
  const commit = onMain.find((each) => isGreen(runs, each));
  if (commit === undefined) throw new Refusal('no commit of main has passed CI');
  return commit;
}

/** The commit a person named, when it can be released. */
export function namedCommit(commit: string, isOnMain: boolean, runs: readonly CiRun[]): string {
  if (!isOnMain) throw new Refusal(`${commit} isn't a commit of main`);
  if (!isGreen(runs, commit)) throw new Refusal(`${commit} ${ciSays(runs, commit)}: only a commit whose CI passed is released`);
  return commit;
}

/**
 * Whether a file goes into the Android app, or decides how it is built. What isn't known to stay out counts, a new file at the root too
 * (.npmrc, patches/…), since a change that is missed leaves the testers without it. Of the web app's scripts, appFiles.ts counts: Capacitor
 * runs it to decide what the app holds. The site's own files in `public/` (ONLINE_ONLY: the link preview) never reach the app.
 */
export function isAppInput(path: string): boolean {
  const isOut =
    /^(?:apps\/api|docs|scripts|tools|\.github|\.claude|\.vscode)\//.test(path) ||
    /^(?:LICENSE|\.gitignore|\.editorconfig|\.oxfmtrc\.json|\.oxlintrc\.json|vitest\.tmpdir\.ts)$/.test(path) ||
    /^apps\/web\/(?:(?:e2e|test|brand|android\/app\/src\/test)\/|scripts\/(?!appFiles\.ts$))|^packages\/[^/]+\/test\//.test(path) ||
    ONLINE_ONLY.some((file) => path === `apps/web/public/${file}`) ||
    /(?:^|\/)(?:playwright|vitest)\.config\.ts$|\.md$/.test(path);
  return !isOut;
}

/** Added to the run's number: above every version code given out by hand before the workflow (11). The number restarts if release.yml is renamed. */
export const FIRST_VERSION_CODE = 100;

export interface AppDecision {
  readonly isBuilt: boolean;
  readonly why: string;
}

/**
 * Whether this release builds the app. `changed` are the paths that differ between the last app's commit and this one, undefined where they
 * can't be compared, which builds: a comparison that fails never reads as "nothing changed".
 */
export function appDecision(last: LastApp | undefined, changed: readonly string[] | undefined, isAsked: boolean): AppDecision {
  if (isAsked) return { isBuilt: true, why: 'asked for' };
  if (last === undefined) return { isBuilt: true, why: 'there is no earlier one to compare with' };
  const since = `since ${last.commit.slice(0, 7)}, the last one's commit`;
  if (changed === undefined) return { isBuilt: true, why: `what changed ${since}, can't be told` };
  const inputs = changed.filter(isAppInput);
  if (inputs.length === 0) return { isBuilt: false, why: `nothing it is built from changed ${since}` };
  return {
    isBuilt: true,
    why: `${inputs.length} of the files it is built from changed ${since}: ${inputs.slice(0, 3).join(', ')}${inputs.length > 3 ? ' …' : ''}`,
  };
}

const git = (...args: string[]) => gitIn(repository, ...args);
const works = (...args: string[]) => spawnSync('git', args, { cwd: repository }).status === 0;

function ciRuns(...of: string[]): CiRun[] {
  const fields = ['--json', 'headSha,status,conclusion'];
  const list = gh('run', 'list', '--workflow', 'ci.yml', '--branch', 'main', '--event', 'push', '--limit', '100', ...of, ...fields);
  if (list.status !== 0) throw new Refusal(`couldn't read CI's runs: ${list.stderr.trim()}`);
  return JSON.parse(list.stdout) as CiRun[];
}

/** The commit named by a person, in full. */
function resolved(name: string): string {
  if (!/^[0-9a-f]{7,40}$/.test(name)) throw new Refusal(`"${name}" isn't a commit's hash (7 to 40 of 0-9a-f)`);
  if (!works('rev-parse', '--quiet', '--verify', `${name}^{commit}`)) throw new Refusal(`there is no commit ${name}`);
  return git('rev-parse', '--verify', `${name}^{commit}`);
}

function changedSince(last: LastApp, commit: string): string[] | undefined {
  // --no-renames: a file moved out of the app's folders is a change to the app too.
  const diff = spawnSync('git', ['diff', '--no-renames', '--name-only', last.commit, commit], { cwd: repository, encoding: 'utf8', maxBuffer: 1 << 28 });
  return diff.status === 0 ? diff.stdout.split('\n').filter(Boolean) : undefined;
}

function pick(env: NodeJS.ProcessEnv): void {
  const main = git('rev-parse', 'HEAD');
  const name = env['COMMIT']?.trim() ?? '';
  const named = name === '' ? undefined : resolved(name);
  const commit =
    named === undefined
      ? newestGreen(git('rev-list', '--first-parent', '--max-count=200', main).split('\n'), ciRuns())
      : namedCommit(named, works('merge-base', '--is-ancestor', named, main), ciRuns('--commit', named));
  if (git('ls-tree', '--name-only', commit, NEEDED_SCRIPT) === '') throw new Refusal(`${commit} is from before this workflow, and has no ${NEEDED_SCRIPT}`);

  const versionCode = FIRST_VERSION_CODE + runNumber(env);
  const last = lastApp();
  const app = appDecision(last, last === undefined ? undefined : changedSince(last, commit), env['BUILD_APK'] === 'true');
  // Before the site is live, not once the app is built.
  const old = app.isBuilt ? versionProblem(last, { commit, versionCode }) : undefined;
  if (old !== undefined) throw new Refusal(`the Android app can't be released: ${old}`);

  const waiting = git('rev-list', '--count', `${commit}..${main}`);
  const lines = [
    `Releases \`${commit.slice(0, 7)}\` ${git('log', '-1', '--format=%s', commit)}`,
    ...(waiting === '0' ? [] : [`Leaves out ${waiting} newer commits of main; the newest, \`${main.slice(0, 7)}\`, ${ciSays(ciRuns(), main)}.`]),
    `Android app: ${app.isBuilt ? 'built' : 'not built'}, ${app.why}.`,
    `\`\`\`\n${changesSince(repository, lastRelease(repository), commit)}\n\`\`\``,
  ];
  summary(lines.join('\n\n'));
  output({
    commit,
    apk: app.isBuilt,
    'picked-at': new Date().toISOString(),
    'version-code': versionCode,
    'last-app': last === undefined ? '' : JSON.stringify(last),
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await step(() => pick(process.env));

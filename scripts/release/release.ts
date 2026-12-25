/**
 * Releases the web app to https://flagmingo.app. The runbook is README.md beside it.
 *
 *   node scripts/release/release.ts             a dry run: every check, a fresh build, what would be released; uploads nothing
 *   node scripts/release/release.ts --deploy    the same, then puts it live, checks the site and records the release as a git tag
 *
 * It refuses off main, with a tree that isn't clean, when `pnpm check` hasn't passed for this very commit (it runs it, once a commit),
 * when the build holds the e2e suite's hooks or passes the free plan's limits, and when wrangler would deploy to anything but
 * Flagmingo's own Worker and hostname (target.ts). It pushes nothing.
 *
 * The main checkout only says which commit is main: others merge and build there. The commit is checked, built and uploaded in a worktree
 * of the release's own, which goes afterwards; the logs stay.
 */
import { spawnSync } from 'node:child_process';
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSummary, digestOf, filesOf } from './build.ts';
import { changesSince, git, lastRelease, releaseMessage, releaseTag } from './history.ts';
import {
  checkedBuild,
  cloudflareSaysOurs,
  isAccountId,
  liveProblems,
  ownVersions,
  recorded,
  Refusal,
  stepEnvironment,
  uploadedFolder,
  versionsNow,
  wranglerIn,
  wranglerLine,
  type Wrangler,
} from './site.ts';
import { ask, repository } from './smoke.ts';
import { addressesOf, deployment, hostnameProblem, ORIGIN, TARGET, versionMessage, type Deployment } from './target.ts';

/** The logs, a mark for each commit whose checks passed, the release's worktree while it runs, and the build that was last put live. */
const WORK = join(homedir(), '.cache/flags-coord/release');
const TREE = join(WORK, 'tree');
const LIVE_BUILD = join(WORK, 'live-build');
const HOW = 'scripts/release/README.md';

const say = (line = '') => console.log(line);

/** Why this checkout can't be released from; none: it is main, with nothing uncommitted, so its scripts are the commit's too. */
export function checkoutProblems(root: string): string[] {
  const branch = git(root, 'rev-parse', '--abbrev-ref', 'HEAD');
  const changed = git(root, 'status', '--porcelain');
  return [...(branch === 'main' ? [] : [`this checkout is on ${branch}, not main`]), ...(changed === '' ? [] : [`the tree isn't clean:\n${changed}`])];
}

/** Set by Ctrl-C and the like, which would otherwise end this before the worktree and the lock are gone. */
let isStopped = false;

/** A step that takes long blocks this process: a signal that came meanwhile is heard only now. */
async function goOnUnlessStopped(): Promise<void> {
  await new Promise((resume) => setImmediate(resume));
  if (isStopped) throw new Refusal('stopped');
}

async function step(tree: string, name: string, command: string, args: readonly string[]): Promise<void> {
  const log = join(WORK, `${name}.log`);
  say(`${name} … (${log})`);
  const run = spawnSync(command, args, {
    cwd: tree,
    env: stepEnvironment(process.env, 'build'),
    stdio: ['pipe', 'pipe', 'pipe', held],
    encoding: 'utf8',
    maxBuffer: 1 << 28,
  });
  writeFileSync(log, `${run.stdout}${run.stderr}`);
  await goOnUnlessStopped();
  if (run.status !== 0) throw new Refusal(`${name} failed:\n${endOf(`${run.stdout}${run.stderr}`)}`);
}

/** The last lines of a log, without the stack frames: a long stack would push out the line that says what is wrong. */
export function endOf(log: string): string {
  const lines = log.split('\n').filter((line) => line.trim() !== '' && !/^\s+at /.test(line));
  return lines.slice(-15).join('\n');
}

/** The checks for this commit. batch.sh's own record isn't enough: a batch may be merged unchecked, and main gets commits outside one. */
async function check(tree: string, commit: string): Promise<void> {
  const passed = join(WORK, `checked-${commit}`);
  if (existsSync(passed)) return say(`pnpm check passed for this commit, ${readFileSync(passed, 'utf8').trim()}`);
  await step(tree, 'check', join(tree, 'scripts/coord/heavyq.sh'), ['timeout', '3600', 'pnpm', 'check']);
  writeFileSync(passed, `${new Date().toISOString()}\n`);
}

/** The lock's open file, which every step gets too: a step that outlives a killed release still works in the tree, and so holds the lock. */
let held: number | undefined;

/**
 * One release at a time: two would share the worktree, and each would overwrite what the other just asked Cloudflare about. The kernel holds
 * the lock on the open file, and lets go when the last process that has it open is gone, so there is no leftover lock to judge. The file
 * itself stays: deleting it would let another release lock a new one beside it.
 */
export function lock(file: string): { readonly fd: number; release(): void } {
  const fd = openSync(file, 'a');
  // flock locks the file it is handed as its descriptor 3, and the lock stays with ours when it ends.
  const run = spawnSync('flock', ['--nonblock', '3'], { stdio: ['ignore', 'ignore', 'pipe', fd], encoding: 'utf8' });
  if (run.status === 0) return { fd, release: () => closeSync(fd) };
  closeSync(fd);
  if (run.status === 1) throw new Refusal(`another release is running, or a step of one that was killed: fuser -v ${file} names it`);
  throw new Refusal(`couldn't lock ${file}: ${run.error?.message ?? run.stderr.trim()}`);
}

/** A worktree of the commit that only this release writes. One a killed release left goes first. */
export function addTree(root: string, tree: string, commit: string): void {
  removeTree(root, tree);
  git(root, 'worktree', 'add', '--quiet', '--detach', tree, commit);
}

export function removeTree(root: string, tree: string): void {
  spawnSync('git', ['worktree', 'remove', '--force', tree], { cwd: root });
  rmSync(tree, { recursive: true, force: true });
  spawnSync('git', ['worktree', 'prune'], { cwd: root });
}

/** What only a deployment needs of this shell: a person to ask, and a named account. */
function canDeployFromHere(): void {
  // Without a terminal wrangler answers its own questions with yes, "This hostname belongs to another Worker, take it?" included.
  if (!process.stdout.isTTY || !process.stdin.isTTY) throw new Refusal('--deploy needs a terminal, since wrangler asks before it takes over a hostname');
  if (!isAccountId(process.env['CLOUDFLARE_ACCOUNT_ID'])) {
    throw new Refusal(`CLOUDFLARE_ACCOUNT_ID must name the account that holds ${TARGET.hostname} (${HOW})`);
  }
}

/** What a release would replace: the version that is live now, or nothing, where the Worker and its hostname are free to take. */
type Replaces = { readonly kind: 'nothing' } | { readonly kind: 'version'; readonly version: string };

/**
 * Whose the Worker is, its versions' message says, as in the workflow (ownVersions). A tag only spares the question of whose the hostname is:
 * a clone may lack the tags, and the ones from before the repository was public are never pushed.
 */
export async function replaces(wrangler: Wrangler, dist: string, last: string | undefined, look = { addressesOf, isOurSite }): Promise<Replaces> {
  const { owner } = ownVersions(wrangler, last !== undefined);
  if (last === undefined) {
    const addresses = await look.addressesOf(TARGET.hostname).catch((error: Error) => {
      throw new Refusal(`couldn't ask DNS whether ${TARGET.hostname} is free: ${error.message}`);
    });
    const isOurs = async () => (await look.isOurSite()) || cloudflareSaysOurs(wrangler, dist);
    const taken = hostnameProblem(owner, addresses, owner === 'ours' && addresses.length > 0 && (await isOurs()));
    if (taken !== undefined) throw new Refusal(taken);
  }
  return owner === 'new' ? { kind: 'nothing' } : { kind: 'version', version: versionsNow(wrangler)[0] };
}

async function isOurSite(): Promise<boolean> {
  const answer = await ask(`${ORIGIN}/api/v1/health`, 'file').catch(() => undefined);
  return answer?.body.toString('utf8') === '{"ok":true}';
}

/**
 * Uploads the tree's build and puts it live. What wrangler did is read from the record it writes, not from its messages; one that failed may
 * have uploaded the Worker, or even reached the hostname, first.
 */
export function deploy(wrangler: Wrangler, tree: string, commit: string): Deployment {
  const { isDone, record } = recorded(wrangler, tree, ['deploy', '--strict', '--tag', commit.slice(0, 7), '--message', versionMessage(commit)]);
  return isDone ? deployment(record) : { kind: 'unknown' };
}

async function release(root: string, isDeploy: boolean): Promise<number> {
  const problems = checkoutProblems(root);
  if (problems.length > 0) throw new Refusal(problems.join('\n'));
  if (isDeploy) canDeployFromHere();
  mkdirSync(WORK, { recursive: true });
  const { fd, release: unlock } = lock(join(WORK, 'lock'));
  held = fd;
  try {
    const commit = git(root, 'rev-parse', 'HEAD');
    addTree(root, TREE, commit);
    return await releaseFrom(TREE, commit, isDeploy);
  } finally {
    removeTree(root, TREE);
    unlock();
  }
}

async function releaseFrom(tree: string, commit: string, isDeploy: boolean): Promise<number> {
  const last = lastRelease(tree);
  await step(tree, 'install', 'pnpm', ['install', '--frozen-lockfile', '--prefer-offline']);
  const dist = uploadedFolder(tree);
  const wrangler = wranglerIn(tree, { held });
  // Asked now to fail before the long part, and again below, right before the upload.
  if (isDeploy) await replaces(wrangler, dist, last);

  await check(tree, commit);
  await step(tree, 'build', 'pnpm', ['--filter', '@flags/web', 'build']);
  const checked = checkedBuild(dist);

  say();
  say(`Release   ${git(tree, 'log', '-1', '--format=%h %s')}`);
  say(`To        ${ORIGIN}, the Worker ${TARGET.worker}`);
  say(`Build     ${buildSummary(filesOf(dist))}`);
  say(changesSince(tree, last));
  say();

  if (!isDeploy) {
    const run = wrangler(['deploy', '--dry-run'], { shown: false });
    if (run.status !== 0) throw new Refusal(`wrangler's dry run failed:\n${run.stderr.trim()}`);
    say(`A dry run: wrangler takes it, nothing was uploaded. The end-to-end suite isn't part of this (skill flags-e2e).`);
    say(`To release: CLOUDFLARE_ACCOUNT_ID=<the account's id> node scripts/release/release.ts --deploy`);
    return 0;
  }

  const before = await replaces(wrangler, dist, last);
  await goOnUnlessStopped();
  if (git(tree, 'status', '--porcelain') !== '' || digestOf(dist) !== checked) throw new Refusal(`something changed ${tree} after the checks`);
  if (before.kind === 'nothing') say(`This makes the Worker ${TARGET.worker}.`);
  const done = deploy(wrangler, tree, commit);
  if (done.kind === 'declined') throw new Refusal('wrangler stopped, as it does when it is told no: nothing went live, and nothing is recorded');
  const rollback =
    before.kind === 'nothing'
      ? 'There is no earlier version to roll back to.'
      : `To roll back to the version before it:\n  ${wranglerLine(`rollback ${before.version}`)}`;
  if (done.kind === 'unknown') {
    say(`✗ Whether this went live is unknown, so it isn't recorded: wrangler failed, or left no record this script can read.`);
    say(`Look at ${ORIGIN}, and at what the Worker serves:\n  ${wranglerLine('deployments status')}`);
    say(rollback);
    return 1;
  }
  if (done.kind === 'elsewhere' || digestOf(dist) !== checked) {
    say(`✗ This went live, but not as it should, so it isn't recorded: ${done.kind === 'elsewhere' ? done.why : 'the build changed during the upload'}.`);
    say(rollback);
    return 1;
  }
  const tag = releaseTag(new Date(), commit);
  const message = releaseMessage(done.version);
  const tagged = spawnSync('git', ['tag', '--annotate', tag, '--message', message, commit], { cwd: tree, encoding: 'utf8' });
  say(tagged.status === 0 ? `Recorded as the tag ${tag}, which is not pushed.` : `✗ It is live, but not recorded as the tag ${tag}: ${tagged.stderr.trim()}`);
  say(rollback);

  // Kept for a check later: the tree goes, and only this build says whether the site is whole.
  rmSync(LIVE_BUILD, { recursive: true, force: true });
  cpSync(dist, LIVE_BUILD, { recursive: true });
  const live = await liveProblems(dist, () => isStopped);
  for (const problem of live) say(`✗ ${problem}`);
  if (live.length === 0) {
    say(`${ORIGIN} serves this build, with its headers and nothing added.`);
    return 0;
  }
  say(`It is live with ${live.length} problems: ${HOW}, "When the check fails". To check again:`);
  say(`  node scripts/release/smoke.ts ${ORIGIN} --dist ${LIVE_BUILD}`);
  return 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--deploy')) {
    console.error('usage: node scripts/release/release.ts [--deploy]     without --deploy it is a dry run');
    process.exitCode = 2;
  } else {
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => (isStopped = true));
    try {
      process.exitCode = await release(repository, args.includes('--deploy'));
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      console.error(`Not released: ${error.message}\nThe logs are in ${WORK}.`);
      process.exitCode = 1;
    }
  }
}

/**
 * The site's release in GitHub's workflow (.github/workflows/release.yml), a step a call. It checks and uploads what release.ts does, but
 * with nobody there to ask:
 *
 *   node scripts/release/ci.ts build     builds the checked-out commit without a secret in reach, and holds it to what release.ts refuses
 *   node scripts/release/ci.ts deploy    puts that very build live (DIGEST); the one step that has Cloudflare's token
 *   node scripts/release/ci.ts smoke     the check of the live site
 *
 * It replaces the version that Flagmingo's Worker serves, and does nothing else. The first release makes the Worker and takes the hostname, by
 * hand: `wrangler deploy` takes a hostname over without asking where there is no terminal. The commands used here never touch a hostname,
 * and what they leave out (routes, addresses, the log of requests) target.ts holds to one value. So the token needs no more than the right
 * to edit this one Worker (README.md, "The owner's checklist for the workflow").
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { output, runNumber, step, summary } from './actions.ts';
import { buildSummary, digestOf, filesOf } from './build.ts';
import { git, releaseMessage, releaseTag, tagPattern } from './history.ts';
import {
  checkedBuild,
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
import { repository } from './smoke.ts';
import { liveVersions, ORIGIN, overtaken, TARGET, uploadedVersion, versionBefore, versionMessage } from './target.ts';

type Environment = Readonly<Record<string, string | undefined>>;

/** Why this isn't the release workflow's run on main, started by a person; the workflow's own conditions say the same. */
export function runProblems(env: Environment): string[] {
  const problems: string[] = [];
  if (env['GITHUB_ACTIONS'] !== 'true') problems.push("this isn't GitHub Actions: release by hand with scripts/release/release.ts");
  if (env['GITHUB_EVENT_NAME'] !== 'workflow_dispatch') problems.push(`the run was started by ${env['GITHUB_EVENT_NAME'] ?? 'nothing'}, not by hand`);
  if (env['GITHUB_REF'] !== 'refs/heads/main') problems.push(`the run is on ${env['GITHUB_REF'] ?? 'no branch'}, not main`);
  if (env['DEPLOY_ENABLED'] !== 'true') problems.push('the repository variable DEPLOY_ENABLED is not "true"');
  return problems;
}

/** Why this tree isn't the commit the release is of. */
export function treeProblems(head: string, commit: string | undefined, changed: string): string[] {
  return [
    ...(head === commit ? [] : [`the checkout is at ${head}, not the release's commit ${commit ?? '(none named)'}`]),
    ...(changed === '' ? [] : [`the tree isn't clean:\n${changed}`]),
  ];
}

/** What only the upload needs. Neither value is ever said. */
export function credentialProblems(env: Environment): string[] {
  return [
    ...(isAccountId(env['CLOUDFLARE_ACCOUNT_ID'])
      ? []
      : ['the secret CLOUDFLARE_ACCOUNT_ID of the environment "production" is missing, or isn\'t an account\'s id']),
    ...((env['CLOUDFLARE_API_TOKEN'] ?? '') === '' ? ['the secret CLOUDFLARE_API_TOKEN is missing in the environment "production"'] : []),
  ];
}

export interface Run {
  readonly commit: string;
  readonly run: number;
  /** When the run picked its commit, in milliseconds. */
  readonly pickedAt: number;
}

export interface Before {
  /** The version that is live. */
  readonly live: string;
  /** It is of this very commit: an earlier attempt of this run put it live, or another release did. */
  readonly isThis: boolean;
  /** What to roll back to once this commit is live. */
  readonly rollback: string | undefined;
}

/** What is live before this release. No Worker yet, something newer, or two versions live at once is for a person. */
export function before(wrangler: Wrangler, run: Run): Before {
  const { owner, released } = ownVersions(wrangler, false);
  if (owner === 'new') {
    throw new Refusal(
      `the account has no Worker ${TARGET.worker} yet. The first release makes it, by hand: scripts/release/README.md. If there was one, CLOUDFLARE_ACCOUNT_ID is another account's`,
    );
  }
  const why = overtaken(released, run);
  if (why !== undefined) throw new Refusal(why);
  const [live, ...more] = versionsNow(wrangler);
  if (more.length > 0) throw new Refusal(`${TARGET.worker} serves ${more.length + 1} versions at once, as somebody set it to: finish that first`);
  const release = released.find(({ version }) => version === live);
  const isThis = release?.commit === run.commit;
  return { live, isThis, rollback: isThis ? versionBefore(released, release) : live };
}

export type Outcome =
  | { readonly kind: 'live'; readonly version: string }
  /** The version may be uploaded, but the site is what it was. */
  | { readonly kind: 'not live'; readonly why: string }
  | { readonly kind: 'unknown'; readonly why: string };

/** Uploads the tree's build as a new version, then has the Worker serve it alone. Cloudflare's own answer says whether it does. */
export function replaceVersion(wrangler: Wrangler, tree: string, { commit, run }: Pick<Run, 'commit' | 'run'>): Outcome {
  const message = ['--message', versionMessage(commit, run)];
  const uploaded = recorded(wrangler, tree, ['versions', 'upload', '--strict', '--tag', commit.slice(0, 7), ...message]);
  const version = uploaded.isDone ? uploadedVersion(uploaded.record) : undefined;
  if (version === undefined) return { kind: 'not live', why: 'wrangler uploaded no version (its messages are above)' };
  const isDone = wrangler(['versions', 'deploy', `${version}@100%`, '--yes', '--name', TARGET.worker, ...message], { shown: true }).status === 0;
  const status = wrangler(['deployments', 'status', '--name', TARGET.worker, '--json'], { shown: false });
  const live = status.status === 0 ? liveVersions(status.stdout) : [];
  if (live.length === 1 && live[0] === version) return { kind: 'live', version };
  if (live.length === 0) return { kind: 'unknown', why: `Cloudflare didn't say what is live after wrangler ${isDone ? 'said it was done' : 'failed'}` };
  return { kind: 'not live', why: `the version ${version} is uploaded, but ${live.join(' and ')} is what the Worker serves` };
}

const refuse = (problems: readonly string[]) => {
  if (problems.length > 0) throw new Refusal(problems.join('\n'));
};

function build(): void {
  const dist = uploadedFolder(repository);
  const run = spawnSync('pnpm', ['--filter', '@flags/web', 'build'], { cwd: repository, env: stepEnvironment(process.env, 'build'), stdio: 'inherit' });
  if (run.status !== 0) throw new Refusal('the build failed');
  const digest = checkedBuild(dist);
  const dry = wranglerIn(repository, { isCi: true })(['versions', 'upload', '--dry-run'], { shown: false });
  if (dry.status !== 0) throw new Refusal(`wrangler's dry run failed:\n${dry.stderr.trim()}`);
  summary(`Build: ${buildSummary(filesOf(dist))}.`);
  output({ digest });
}

/** Outputs what is live, for the record: also when it was live already, since the attempt that put it there may not have come that far. */
const live = (version: string, commit: string, isNew: boolean) =>
  output({ version, 'is-new': isNew, tag: releaseTag(new Date(), commit), 'tag-pattern': tagPattern(commit), message: releaseMessage(version) });

function deploy(commit: string): void {
  refuse(credentialProblems(process.env));
  const run: Run = { commit, run: runNumber(process.env), pickedAt: Date.parse(process.env['PICKED_AT'] ?? '') };
  if (Number.isNaN(run.pickedAt)) throw new Refusal('PICKED_AT must say when the run picked its commit');
  const dist = uploadedFolder(repository);
  // Nothing may come between the build that was checked and the upload.
  if (digestOf(dist) !== process.env['DIGEST']) throw new Refusal('this is not the build the step before checked');
  const wrangler = wranglerIn(repository, { isCi: true });
  const now = before(wrangler, run);
  const rollback =
    now.rollback === undefined
      ? 'There is no version of another commit among the last ten to roll back to.'
      : `To roll back to the version before it:\n\n    ${wranglerLine(`rollback ${now.rollback}`)}`;
  if (now.isThis) {
    live(now.live, commit, false);
    summary(`\`${commit.slice(0, 7)}\` is live already at ${ORIGIN}, as version \`${now.live}\`: nothing was uploaded.`);
    return summary(rollback);
  }
  const done = replaceVersion(wrangler, repository, run);
  if (done.kind === 'not live') throw new Refusal(`${done.why}. The site is what it was`);
  if (done.kind === 'unknown') {
    summary(`Whether this went live is unknown, so it isn't recorded: ${done.why}. Look at ${ORIGIN}, and at \`${wranglerLine('deployments status')}\`.`);
    summary(rollback);
    throw new Refusal('it is unknown whether this went live');
  }
  live(done.version, commit, true);
  summary(`Live at ${ORIGIN}: \`${commit.slice(0, 7)}\`, as version \`${done.version}\` of the Worker ${TARGET.worker}.`);
  summary(rollback);
}

async function smoke(): Promise<void> {
  const problems = await liveProblems(uploadedFolder(repository));
  if (problems.length === 0) return summary(`${ORIGIN} serves this build, with its headers and nothing added.`);
  for (const problem of problems) summary(`✗ ${problem}`);
  throw new Refusal(`it is live with ${problems.length} problems: scripts/release/README.md, "When the check fails"`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await step(async () => {
    const [command, ...more] = process.argv.slice(2);
    const commit = process.env['COMMIT'] ?? '';
    if (more.length > 0 || !['build', 'deploy', 'smoke'].includes(command ?? '')) throw new Refusal('usage: node scripts/release/ci.ts build | deploy | smoke');
    refuse(runProblems(process.env));
    refuse(treeProblems(git(repository, 'rev-parse', 'HEAD'), commit, git(repository, 'status', '--porcelain')));
    if (command === 'build') build();
    else if (command === 'deploy') deploy(commit);
    else await smoke();
  });
}

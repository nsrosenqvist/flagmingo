/**
 * The pre-push hook's decision (AGENTS.md, "Never push while CI runs: a push cancels it"): a push to `main` on `origin`
 * waits while a run of a guarded workflow is queued or in progress, since a push to main cancels CI's run. Without `gh`, or
 * signed out of it, the push goes ahead with a warning. `ALLOW_PUSH_DURING_CI=1` lets it through anyway.
 *
 * A push takes a commit's whole history along, the repository is public, and it began anew: older clones hold a history that stays private.
 * So a tag is pushed only when its commit is on origin's main, and anything else only when its history begins where main's does. Nothing
 * overrides that.
 */
import { spawnSync } from 'node:child_process';

/** The guarded workflows, whose run a push to main cancels (release.yml isn't one: a push neither starts nor cancels a release): their files in .github/workflows, and their `name:`s, which `gh run list` reports (gitHooks.test.ts reads them). */
export const GUARDED_WORKFLOW_FILES: Readonly<Record<string, string>> = {
  'ci.yml': 'CI',
};
export const GUARDED_WORKFLOWS: readonly string[] = Object.values(GUARDED_WORKFLOW_FILES);

/** A run as `gh run list --json workflowName,status,url,displayTitle` gives it. */
export interface Run {
  readonly workflowName: string;
  readonly status: string;
  readonly url: string;
  readonly displayTitle?: string;
}

/** A ref being pushed, from a line git writes to the hook's stdin: `<local ref> <local sha> <remote ref> <remote sha>`. */
export interface PushedRef {
  readonly sha: string;
  readonly remoteRef: string;
}

export const pushedRefs = (stdin: string): PushedRef[] =>
  stdin.split('\n').flatMap((line) => {
    const [, sha, remoteRef] = line.split(' ');
    return sha === undefined || remoteRef === undefined || remoteRef === '' ? [] : [{ sha, remoteRef }];
  });

/** Origin's main, as this clone last saw it. */
const ORIGIN_MAIN = 'refs/remotes/origin/main';
const isTag = ({ remoteRef }: PushedRef) => remoteRef.startsWith('refs/tags/');
/** Whether something is sent: git writes a deletion as a sha of zeros. */
const isSent = ({ sha }: PushedRef) => !/^0+$/.test(sha);

/** The tags among `pushed` whose commit isn't on origin's main; every one while origin has no main. */
export function tagsOffMain(root: string, pushed: readonly PushedRef[]): string[] {
  const isOnMain = ({ sha }: PushedRef) =>
    spawnSync('git', ['merge-base', '--is-ancestor', `${sha}^{commit}`, ORIGIN_MAIN], { cwd: root, stdio: 'ignore' }).status === 0;
  return pushed.filter((ref) => isTag(ref) && isSent(ref) && !isOnMain(ref)).map(({ remoteRef }) => remoteRef.slice('refs/tags/'.length));
}

/**
 * The other refs among `pushed` that would send a history which doesn't begin in origin's main: one apart from it, and one that merges such a
 * history in. None while origin has no main: the first push makes it.
 */
export function refsOfOtherHistory(root: string, pushed: readonly PushedRef[]): string[] {
  const git = (...args: string[]) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (git('rev-parse', '--quiet', '--verify', ORIGIN_MAIN).status !== 0) return [];
  const beginsInMain = ({ sha }: PushedRef) => {
    const beginnings = git('rev-list', '--max-parents=0', `${sha}^{commit}`, `^${ORIGIN_MAIN}`);
    return beginnings.status === 0 && beginnings.stdout === '';
  };
  return pushed.filter((ref) => !isTag(ref) && isSent(ref) && !beginsInMain(ref)).map(({ remoteRef }) => remoteRef);
}

export interface PushContext {
  /** The remote's name, the hook's first argument. */
  readonly remote: string;
  /** The remote refs being pushed (the third word of each line git writes to the hook's stdin). */
  readonly remoteRefs: readonly string[];
  /** tagsOffMain's. */
  readonly strayTags: readonly string[];
  /** refsOfOtherHistory's. */
  readonly strayRefs: readonly string[];
  readonly override: boolean;
  /** `undefined`: gh is missing or signed out. */
  readonly runs: readonly Run[] | undefined;
}

export type PushVerdict = { readonly kind: 'allow' } | { readonly kind: 'warn' | 'refuse'; readonly message: string };

/** Whether the push lands on origin's main, the branch CI and releases run from. */
export function pushesToMain(remote: string, remoteRefs: readonly string[]): boolean {
  return remote === 'origin' && remoteRefs.some((ref) => ref === 'refs/heads/main');
}

/** Runs of the guarded workflows that haven't finished (queued, waiting, pending, requested or in progress). */
export function activeRuns(runs: readonly Run[]): Run[] {
  return runs.filter((run) => GUARDED_WORKFLOWS.includes(run.workflowName) && run.status !== 'completed');
}

export function pushVerdict(context: PushContext): PushVerdict {
  if (context.strayTags.length > 0)
    return {
      kind: 'refuse',
      message: [
        "pre-push: refusing to push these tags, whose commits aren't on origin's main:",
        ...context.strayTags.map((tag) => `  ${tag}`),
        'A tag would publish its commit with all the history behind it. For a commit that is on main there: push main first, or `git fetch origin`.',
      ].join('\n'),
    };
  if (context.strayRefs.length > 0)
    return {
      kind: 'refuse',
      message: [
        "pre-push: refusing to push to these refs, since the history doesn't begin where origin's main does:",
        ...context.strayRefs.map((ref) => `  ${ref}`),
        "It would publish commits that aren't of the public repository. Put your change on a branch of origin's main, and push that.",
      ].join('\n'),
    };
  if (!pushesToMain(context.remote, context.remoteRefs)) return { kind: 'allow' };
  if (context.override) return { kind: 'allow' };
  if (context.runs === undefined)
    return { kind: 'warn', message: 'pre-push: gh is missing or signed out, so running CI and releases were not checked. Make sure none is running.' };
  const active = activeRuns(context.runs);
  if (active.length === 0) return { kind: 'allow' };
  const list = active.map((run) => `  ${run.workflowName} (${run.status}): ${run.url}`).join('\n');
  return {
    kind: 'refuse',
    message: [
      'pre-push: refusing to push to origin main while these runs are going (a push cancels CI):',
      list,
      'Push once they finish. ALLOW_PUSH_DURING_CI=1 overrides this.',
    ].join('\n'),
  };
}

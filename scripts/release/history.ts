/** Which releases there were, and what one changes: git's tags and log. */
import { spawnSync } from 'node:child_process';
import { Refusal } from './site.ts';
import { ORIGIN } from './target.ts';

const TAGS = 'web-';

export const git = (root: string, ...args: string[]): string => {
  const run = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (run.status !== 0) throw new Refusal(`git ${args.join(' ')}: ${run.stderr.trim()}`);
  return run.stdout.trim();
};

/** The newest release's tag, or undefined where this clone has none: before the first, or without the tags of the ones there were. */
export const lastRelease = (root: string): string | undefined =>
  git(root, 'for-each-ref', '--sort=-creatordate', '--count=1', '--format=%(refname:short)', `refs/tags/${TAGS}*`) || undefined;

/** `web-20261225-1430-28341cb`: when, in UTC, and what. */
export const releaseTag = (at: Date, commit: string): string =>
  `${TAGS}${at.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}-${commit.slice(0, 7)}`;

/** Those of a commit's releases among the names of tags, the newest first. */
export const tagsOf = (names: readonly string[], commit: string): string[] =>
  names
    .filter((name) => name.startsWith(TAGS) && name.endsWith(`-${commit.slice(0, 7)}`))
    .toSorted()
    .toReversed();

/** The day in a release's tag, `2026-12-25`. */
export function dayOf(tag: string): string {
  const [, year, month, day] = /^(\d{4})(\d\d)(\d\d)-/.exec(tag.slice(TAGS.length)) ?? [];
  if (!tag.startsWith(TAGS) || day === undefined) throw new Refusal(`${tag} isn't the tag of a release`);
  return `${year}-${month}-${day}`;
}

/** What the tag of a release says: Cloudflare's version, and the workflow's run, which a release by hand has none of. */
export const releaseMessage = (version: string, run?: number): string =>
  `Released to ${ORIGIN}\n\nVersion ${version}${run === undefined ? '' : `\nRun ${run}`}`;

/** The run that a tag's message names. */
export function runOf(message: string): number | undefined {
  const [, run] = /^Run (\d+)$/m.exec(message) ?? [];
  return run === undefined ? undefined : Number(run);
}

/** The subjects of the commits that `commit` has and the release `last` hasn't, newest first. */
export const subjectsSince = (root: string, last: string, commit: string): string[] =>
  git(root, 'log', '--no-merges', '--format=%s', `refs/tags/${last}..${commit}`).split('\n').filter(Boolean);

/** What this release changes, for a person to read. */
export function changesSince(root: string, last: string | undefined, commit = 'HEAD'): string {
  if (last === undefined)
    return `No earlier release is tagged here, so what changes can't be told. Commits up to this one: ${git(root, 'rev-list', '--count', commit)}.`;
  const commits = git(root, 'log', '--no-merges', '--format=%h %s', `${last}..${commit}`)
    .split('\n')
    .filter(Boolean)
    .map((line) => `  ${line}`);
  const without = git(root, 'rev-list', '--count', `${commit}..${last}`);
  const lines = [commits.length === 0 ? `No commits since ${last}.` : `${commits.length} commits since ${last}:`, ...commits.slice(0, 40)];
  if (commits.length > 40) lines.push(`  … and ${commits.length - 40} more: git log ${last}..${commit}`);
  if (without !== '0') lines.push(`This leaves out ${without} commits of ${last}, which this commit doesn't hold.`);
  return lines.join('\n');
}

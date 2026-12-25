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

/** The tags of a commit's releases, as a pattern for `git ls-remote`. */
export const tagPattern = (commit: string): string => `${TAGS}*-${commit.slice(0, 7)}`;

/** What the tag of a release says. */
export const releaseMessage = (version: string): string => `Released to ${ORIGIN}\n\nVersion ${version}`;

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

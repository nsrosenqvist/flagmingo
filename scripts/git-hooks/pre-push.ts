import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pushedRefs, pushesToMain, pushVerdict, refsOfOtherHistory, tagsOffMain, type Run } from './pushGuard.ts';

const remote = process.argv[2] ?? '';
const pushed = pushedRefs(readFileSync(0, 'utf8'));
const remoteRefs = pushed.map(({ remoteRef }) => remoteRef);

/** The repository's recent runs, or `undefined` when gh can't say (not installed, signed out, offline, an odd answer). */
function guardedRuns(): Run[] | undefined {
  const list = spawnSync('gh', ['run', 'list', '--limit', '100', '--json', 'workflowName,status,url,displayTitle'], { encoding: 'utf8' });
  if (list.error !== undefined || list.status !== 0) return undefined;
  try {
    const runs: unknown = JSON.parse(list.stdout);
    return Array.isArray(runs) ? (runs as Run[]) : undefined;
  } catch {
    return undefined;
  }
}

const override = process.env.ALLOW_PUSH_DURING_CI === '1';
const verdict = pushVerdict({
  remote,
  remoteRefs,
  strayTags: tagsOffMain(process.cwd(), pushed),
  strayRefs: refsOfOtherHistory(process.cwd(), pushed),
  override,
  runs: pushesToMain(remote, remoteRefs) && !override ? guardedRuns() : [],
});
if (verdict.kind !== 'allow') console.error(verdict.message);
if (verdict.kind === 'refuse') process.exit(1);

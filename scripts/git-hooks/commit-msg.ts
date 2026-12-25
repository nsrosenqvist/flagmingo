import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { commitMessageProblem } from './commitMessage.ts';

const file = process.argv[2];
if (file === undefined) process.exit(0);
// A merge's commit (`git merge`, or `git commit` after its conflicts) has MERGE_HEAD.
const merging = spawnSync('git', ['rev-parse', '-q', '--verify', 'MERGE_HEAD'], { stdio: 'ignore' }).status === 0;
const problem = commitMessageProblem(readFileSync(file, 'utf8'), merging);
if (problem !== undefined) {
  console.error(`commit-msg: ${problem}\n(AGENTS.md: commit messages have a descriptive subject and body.)`);
  process.exit(1);
}

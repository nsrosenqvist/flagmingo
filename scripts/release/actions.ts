/** What the release workflow's scripts ask and tell GitHub: outputs for later steps and jobs, the run's page, and why they stopped. */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { Refusal } from './site.ts';
import { repository } from './smoke.ts';

/** GitHub's own command, which acts with the token of the job (GH_TOKEN) on the checkout's repository. */
export function gh(...args: string[]): { readonly status: number | null; readonly stdout: string; readonly stderr: string } {
  const run = spawnSync('gh', args, { cwd: repository, encoding: 'utf8', maxBuffer: 1 << 28 });
  return run.error === undefined ? run : { status: null, stdout: '', stderr: run.error.message };
}

function append(variable: 'GITHUB_STEP_SUMMARY' | 'GITHUB_OUTPUT', text: string): void {
  const file = process.env[variable];
  if (file !== undefined) appendFileSync(file, `${text}\n`);
}

/** Outputs of the step, by name; a value may have several lines. */
export function output(values: Readonly<Record<string, string | number | boolean>>): void {
  for (const [name, value] of Object.entries(values)) {
    const end = `end-${randomUUID()}`;
    append('GITHUB_OUTPUT', `${name}<<${end}\n${value}\n${end}`);
  }
}

/** On the run's page, and in the log. */
export function summary(text: string): void {
  console.log(text);
  append('GITHUB_STEP_SUMMARY', `${text}\n`);
}

/** An error as GitHub reads one from the log, which takes a command's text on one line. */
export const errorCommand = (message: string): string => `::error::${message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}`;

/** Runs a step. A refusal is said and fails it; anything else is a fault, with its stack. */
export async function step(work: () => void | Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    console.error(errorCommand(error.message));
    process.exitCode = 1;
  }
}

/** The run's number: one up for each run, and the same when a run is started again. */
export function runNumber(env: Readonly<Record<string, string | undefined>>): number {
  const number = Number(env['GITHUB_RUN_NUMBER']);
  if (!Number.isInteger(number) || number < 1) throw new Refusal('GITHUB_RUN_NUMBER is not a number');
  return number;
}

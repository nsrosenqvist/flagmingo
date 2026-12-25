/**
 * The pre-release `tester`, whose files are the newest Android app. The release workflow reads there what the last app was (pick.ts), and
 * hands out the new one as its last step:
 *
 *   node scripts/release/tester.ts <folder with the APK and its record>
 *
 * "Re-run failed jobs" does that step long after its run began, so what is handed out now is read again right before the upload, and an
 * app that is older isn't put over it. Only one release runs at a time, so nothing comes between.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gh, step, summary } from './actions.ts';
import { LAST_APP, parseLastApp, sha256Of, versionProblem, type LastApp } from './apk.ts';
import { Refusal } from './site.ts';

/** Runs `gh` and gives what it printed; a test has its own. */
export type Gh = (...args: string[]) => { readonly status: number | null; readonly stdout: string; readonly stderr: string };

const said = (answer: ReturnType<Gh>, what: string): string => {
  if (answer.status !== 0) throw new Refusal(`${what}: ${answer.stderr.trim()}`);
  return answer.stdout.trim();
};

/** The names of the pre-release's files; undefined: there is no such release. */
function filesThere(ask: Gh): string[] | undefined {
  const view = ask('release', 'view', LAST_APP.release, '--json', 'assets');
  if (view.status !== 0 && /release not found/i.test(view.stderr)) return undefined;
  const { assets } = JSON.parse(said(view, `couldn't read the release ${LAST_APP.release}`)) as { assets: { name: string }[] };
  return assets.map(({ name }) => name);
}

const recordThere = (ask: Gh): LastApp =>
  parseLastApp(said(ask('release', 'download', LAST_APP.release, '--pattern', LAST_APP.record, '--output', '-'), `couldn't download ${LAST_APP.record}`));

/**
 * Whether the pre-release has the last app's two files; neither: there was none yet. One without the other is refused: without the record
 * neither the key nor the version code can be compared, and without the APK there is nothing to install.
 */
export function hasLastApp(files: readonly string[]): boolean {
  const both = [LAST_APP.apk, LAST_APP.record];
  const [there, ...more] = both.filter((name) => files.includes(name));
  if (there !== undefined && more.length === 0) {
    const missing = both.find((name) => name !== there);
    const mend = there === LAST_APP.record ? 'Run the failed job that hands out the APK again, or delete' : 'Delete';
    throw new Refusal(
      `the release ${LAST_APP.release} has ${there} without ${missing}, as an upload that failed halfway leaves it. ${mend} ${there} there and run this again: the app is then compared with none`,
    );
  }
  return there !== undefined;
}

/** The SHA-256 of the APK that is handed out. */
function apkThere(ask: Gh): string {
  const folder = mkdtempSync(join(tmpdir(), 'flags-last-app-'));
  try {
    const file = join(folder, LAST_APP.apk);
    said(ask('release', 'download', LAST_APP.release, '--pattern', LAST_APP.apk, '--output', file), `couldn't download ${LAST_APP.apk}`);
    return sha256Of(file);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** What the pre-release says of the last app. A new record beside an older APK is an upload that failed halfway, and no phone has that app. */
export function lastApp(ask: Gh = gh): LastApp | undefined {
  if (!hasLastApp(filesThere(ask) ?? [])) return undefined;
  const last = recordThere(ask);
  if (apkThere(ask) !== last.sha256) {
    throw new Refusal(
      `${LAST_APP.record} of the release ${LAST_APP.release} isn't of the ${LAST_APP.apk} beside it, as an upload that failed halfway leaves them. Run the failed job that hands out the APK again, or delete both files there and run this again: the app is then compared with none`,
    );
  }
  return last;
}

/** Puts the app in `folder` in the place of the one that is handed out, unless that is newer. */
export function handOut(folder: string, ask: Gh = gh): LastApp {
  const app = parseLastApp(readFileSync(join(folder, LAST_APP.record), 'utf8'));
  const files = filesThere(ask);
  if (files === undefined) {
    throw new Refusal(`there is no release "${LAST_APP.release}": make it once (scripts/release/README.md), then run the failed job again`);
  }
  // A record alone is what a failed upload leaves, and enough to compare with; an APK alone says nothing.
  const last = files.includes(LAST_APP.record) || hasLastApp(files) ? recordThere(ask) : undefined;
  const old = versionProblem(last, app);
  if (old !== undefined) throw new Refusal(`this app isn't handed out: ${old}`);
  // The record first: an upload that fails after it leaves the new version code there, which an older run's app doesn't pass. Only the files
  // change, never the release's text or tag: the job's token may not touch those once main's newest commit changes a workflow file.
  for (const name of [LAST_APP.record, LAST_APP.apk]) {
    said(ask('release', 'upload', LAST_APP.release, join(folder, name), '--clobber'), `couldn't upload ${name}`);
  }
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await step(() => {
    const [folder, ...more] = process.argv.slice(2);
    if (folder === undefined || more.length > 0) throw new Refusal('usage: node scripts/release/tester.ts <folder with the APK and its record>');
    const app = handOut(folder);
    const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: name } = process.env;
    summary(`The Android app: ${server}/${name}/releases/download/${LAST_APP.release}/${LAST_APP.apk}`);
    summary(`\`\`\`json\n${JSON.stringify(app, undefined, 2)}\n\`\`\``);
  });
}

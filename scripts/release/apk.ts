/**
 * The check of the signed Android app before anyone gets it (.github/workflows/release.yml), on the files themselves, not on what Gradle
 * was told:
 *
 *   ANDROID_VERSION_CODE=<n> COMMIT=<sha> node scripts/release/apk.ts <app.apk> <app.aab> <record to write>
 *
 * It refuses an APK that isn't signed, or by a debug key, or by another key than the last one (a phone wouldn't update to it); that isn't a
 * release build of Flagmingo at that version code, above the last one's; that asks for a permission beyond the allow-list; or that holds
 * the e2e suite's hooks. The record says what the APK is, for the next release to compare with (pick.ts). LAST_RECORD names the last one's,
 * where there is one.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import capacitor from '../../apps/web/capacitor.config.ts';
import { beyondAllowList, PERMISSIONS_ALLOW } from '../coord/androidGate.ts';
import { filesOf, hookProblems } from './build.ts';
import { Refusal } from './site.ts';
import { repository } from './smoke.ts';

/**
 * The SHA-256 of the certificate that signs every release, as `keytool -list -v` prints it (README.md, "The Android key"). It is public:
 * every APK carries it. No APK of another key is handed out, whatever the release `tester` says or has lost, and none at all if this is
 * empty.
 */
export const RELEASE_CERTIFICATE: string = '36:0F:50:EE:E9:16:C2:92:B1:95:B5:E4:10:70:02:98:2D:65:4A:42:F2:44:60:42:4A:1F:0A:67:71:E0:1E:71';

/** Where the newest app is handed out: a pre-release of the repository on GitHub, whose files each release replaces. */
export const LAST_APP = { release: 'tester', apk: 'flagmingo.apk', record: 'flagmingo.json' } as const;

export interface LastApp {
  readonly commit: string;
  readonly versionCode: number;
  readonly versionName: string;
  /** The signing certificate's SHA-256, which every APK carries. */
  readonly certificate: string;
  /** The APK's own SHA-256: the two files are uploaded one after the other, and this says whether they belong together. */
  readonly sha256: string;
}

export const sha256Of = (file: string): string => createHash('sha256').update(readFileSync(file)).digest('hex');

export function parseLastApp(text: string): LastApp {
  let record: Partial<LastApp>;
  try {
    record = JSON.parse(text) as Partial<LastApp>;
  } catch {
    record = {};
  }
  const { commit, versionCode, versionName, certificate, sha256 } = record ?? {};
  const isDigest = (value: string | undefined) => /^[0-9a-f]{64}$/.test(value ?? '');
  if (!/^[0-9a-f]{40}$/.test(commit ?? '') || !Number.isInteger(versionCode) || !isDigest(certificate) || !isDigest(sha256)) {
    throw new Refusal(
      `${LAST_APP.record} of the release ${LAST_APP.release} doesn't say which app it is (delete ${LAST_APP.record} and ${LAST_APP.apk} there to start over): ${text.slice(0, 200)}`,
    );
  }
  return { commit: commit!, versionCode: versionCode!, versionName: String(versionName), certificate: certificate!, sha256: sha256! };
}

/** What the APK says of itself. */
export interface ApkFacts {
  /** The signing certificates' SHA-256; none: unsigned, or its signature is broken. */
  readonly certificates: readonly string[];
  readonly isDebugKey: boolean;
  readonly appId: string | undefined;
  readonly versionCode: number;
  readonly versionName: string;
  readonly isDebuggable: boolean;
  readonly permissions: readonly string[];
}

/** From `apksigner verify --print-certs`, `aapt2 dump badging` and `aapt2 dump permissions`. */
export function apkFacts(signer: { readonly status: number | null; readonly stdout: string }, badging: string, permissions: string): ApkFacts {
  const [, appId, code, name] = /^package: name='([^']*)' versionCode='([^']*)' versionName='([^']*)'/m.exec(badging) ?? [];
  const certificates = signer.status === 0 ? [...signer.stdout.matchAll(/certificate SHA-256 digest: ([0-9a-f]{64})/g)].map(([, digest]) => digest!) : [];
  return {
    certificates: [...new Set(certificates)],
    isDebugKey: /certificate DN: .*\bCN=Android Debug\b/.test(signer.stdout),
    appId,
    versionCode: Number(code),
    versionName: name ?? '',
    isDebuggable: /^application-debuggable$/m.test(badging),
    permissions: [...permissions.matchAll(/^uses-permission(?:-sdk-\d+)?: name='([^']*)'/gm)].map(([, permission]) => permission!),
  };
}

/**
 * Why no phone that has the last app would update to one of this commit and version code: asked before a release puts anything live
 * (pick.ts), of the signed APK, and once more right before it is handed out (tester.ts). The code is the run's, so running a failed job again builds the same commit with the same one.
 */
export function versionProblem(
  last: LastApp | undefined,
  { commit, versionCode }: { readonly commit: string; readonly versionCode: number },
): string | undefined {
  if (last === undefined || versionCode > last.versionCode || (versionCode === last.versionCode && commit === last.commit)) return undefined;
  return `its version code ${versionCode} isn't above the last APK's, ${last.versionCode}: start a new release instead of this run again`;
}

export interface Wanted {
  readonly commit: string;
  readonly versionCode: number;
  readonly last: LastApp | undefined;
  readonly allowList: string;
  /** RELEASE_CERTIFICATE. */
  readonly certificate: string;
}

const fingerprint = (printed: string) => printed.replaceAll(':', '').toLowerCase();

/** Why this APK can't be handed out, one line each. */
export function apkProblems(apk: ApkFacts, wanted: Wanted): string[] {
  const { versionCode, last, allowList } = wanted;
  const problems: string[] = [];
  const [certificate] = apk.certificates;
  if (certificate === undefined) problems.push("it isn't signed, or its signature doesn't verify");
  if (apk.certificates.length > 1) problems.push(`it has ${apk.certificates.length} signing certificates`);
  if (apk.isDebugKey) problems.push("it is signed with Android's debug key");
  if (wanted.certificate === '') {
    problems.push(
      'RELEASE_CERTIFICATE in scripts/release/apk.ts is empty, so nothing says which key is ours: scripts/release/README.md, "The Android key", has the step that fills it in',
    );
  } else if (certificate !== undefined && certificate !== fingerprint(wanted.certificate)) {
    problems.push(`it is signed with another key than RELEASE_CERTIFICATE in scripts/release/apk.ts: ${certificate}`);
  }
  if (last !== undefined && certificate !== undefined && certificate !== last.certificate) {
    problems.push(`it is signed with another key than the last APK, so no phone that has that one can update to it: ${certificate}, not ${last.certificate}`);
  }
  if (apk.appId !== capacitor.appId) problems.push(`its id is ${apk.appId}, not ${capacitor.appId}`);
  if (apk.isDebuggable) problems.push('it is a debug build');
  if (apk.versionCode !== versionCode) problems.push(`its version code is ${apk.versionCode}, not ${versionCode}`);
  const old = versionProblem(last, wanted);
  if (old !== undefined) problems.push(old);
  const extra = beyondAllowList(apk.permissions, apk.appId ?? '', allowList);
  if (extra.length > 0) problems.push(`it asks for ${extra.join(', ')}, which ${PERMISSIONS_ALLOW} doesn't allow`);
  return problems;
}

/** The newest of the SDK's build tools, which GitHub's machines have several of. */
function buildTools(): string {
  const folder = join(process.env['ANDROID_HOME'] ?? '', 'build-tools');
  const [newest] = existsSync(folder) ? readdirSync(folder).toSorted((a, b) => b.localeCompare(a, 'en', { numeric: true })) : [];
  if (newest === undefined) throw new Refusal(`no Android build tools in ${folder}: ANDROID_HOME names the SDK`);
  return join(folder, newest);
}

function run(command: string, args: readonly string[]): { readonly status: number | null; readonly stdout: string; readonly stderr: string } {
  const done = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (done.error !== undefined) throw new Refusal(`${command}: ${done.error.message}`);
  return done;
}
function output(command: string, args: readonly string[]): string {
  const { status, stdout, stderr } = run(command, args);
  if (status !== 0) throw new Refusal(`${command} ${args[0]}: ${stderr.trim() || stdout.trim()}`);
  return stdout;
}

/** The web app inside the APK. */
function webAppProblems(apk: string): string[] {
  const folder = mkdtempSync(join(tmpdir(), 'flags-apk-'));
  try {
    output('unzip', ['-q', apk, 'assets/public/*', '-d', folder]);
    const web = join(folder, 'assets/public');
    if (!existsSync(join(web, 'index.html'))) return ['it has no web app in it'];
    return hookProblems(web, filesOf(web));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** The bundle is signed as a JAR is, with the same key. */
function bundleProblems(bundle: string, certificate: string | undefined): string[] {
  const printed = run('keytool', ['-J-Duser.language=en', '-printcert', '-jarfile', bundle]).stdout;
  const signed = /SHA256: ([0-9A-F:]{95})/.exec(printed)?.[1];
  if (signed === undefined) return ["the bundle isn't signed"];
  return fingerprint(signed) === certificate ? [] : ['the bundle is signed with another key than the APK'];
}

function check(apk: string, bundle: string, recordFile: string): void {
  const tools = buildTools();
  const facts = apkFacts(
    run(join(tools, 'apksigner'), ['verify', '--print-certs', apk]),
    output(join(tools, 'aapt2'), ['dump', 'badging', apk]),
    output(join(tools, 'aapt2'), ['dump', 'permissions', apk]),
  );
  const commit = process.env['COMMIT'] ?? '';
  const versionCode = Number(process.env['ANDROID_VERSION_CODE']);
  const lastRecord = process.env['LAST_RECORD'] ?? '';
  const last = lastRecord === '' ? undefined : parseLastApp(lastRecord);
  const allowList = readFileSync(join(repository, PERMISSIONS_ALLOW), 'utf8');
  const problems = [
    ...apkProblems(facts, { commit, versionCode, last, allowList, certificate: RELEASE_CERTIFICATE }),
    ...webAppProblems(apk),
    ...bundleProblems(bundle, facts.certificates[0]),
  ];
  if (problems.length > 0) throw new Refusal(`this app can't be handed out:\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
  const record = { commit, versionCode, versionName: facts.versionName, certificate: facts.certificates[0]!, sha256: sha256Of(apk) } satisfies LastApp;
  // Read back as the next release will: a record it couldn't read would stop it.
  writeFileSync(recordFile, `${JSON.stringify(parseLastApp(JSON.stringify(record)), undefined, 2)}\n`);
  console.log(`Flagmingo ${record.versionName} (${versionCode}), signed by ${record.certificate}, with no permission beyond the allow-list and no test hooks.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [apk, bundle, recordFile, ...more] = process.argv.slice(2);
  try {
    if (apk === undefined || bundle === undefined || recordFile === undefined || more.length > 0) {
      throw new Refusal('usage: node scripts/release/apk.ts <app.apk> <app.aab> <record to write>');
    }
    check(apk, bundle, recordFile);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  }
}

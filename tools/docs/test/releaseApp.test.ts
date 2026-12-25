import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  apkFacts,
  apkProblems,
  LAST_APP,
  parseLastApp,
  RELEASE_CERTIFICATE,
  versionProblem,
  type ApkFacts,
  type LastApp,
} from '../../../scripts/release/apk.ts';
import { appDecision, FIRST_VERSION_CODE, isAppInput, namedCommit, newestGreen, type CiRun } from '../../../scripts/release/pick.ts';
import { repository } from '../../../scripts/release/smoke.ts';
import { handOut, hasLastApp, lastApp, type Gh } from '../../../scripts/release/tester.ts';

const WORKFLOW = readFileSync(join(repository, '.github/workflows/release.yml'), 'utf8');

/** The release workflow (.github/workflows/release.yml): which commit it takes, and the Android app it hands out. */

const run = (headSha: string, conclusion: string, status = 'completed'): CiRun => ({ headSha, status, conclusion });

describe('the commit a release takes', () => {
  it("is main's newest with green CI", () => {
    const runs = [run('d4', '', 'in_progress'), run('c3', 'failure'), run('b2', 'success'), run('a1', 'success')];
    expect(newestGreen(['e5', 'd4', 'c3', 'b2', 'a1'], runs)).toBe('b2');
  });

  it('goes by a commit’s newest run', () => {
    expect(newestGreen(['b2', 'a1'], [run('b2', 'cancelled'), run('b2', 'success'), run('a1', 'success')])).toBe('a1');
  });

  it('is none when nothing is green', () => {
    expect(() => newestGreen(['b2', 'a1'], [run('b2', 'cancelled'), run('z9', 'success')])).toThrow('no commit of main has passed CI');
  });

  it('is the one named, on main with green CI', () => {
    expect(namedCommit('a1', true, [run('a1', 'success')])).toBe('a1');
    expect(() => namedCommit('a1', false, [run('a1', 'success')])).toThrow("a1 isn't a commit of main");
    expect(() => namedCommit('a1', true, [])).toThrow('a1 has no CI run');
    expect(() => namedCommit('a1', true, [run('a1', 'failure')])).toThrow('a1 has CI "failure"');
    expect(() => namedCommit('a1', true, [run('a1', '', 'queued')])).toThrow('a1 has CI running');
  });
});

const CERTIFICATE = 'a'.repeat(64);
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const last: LastApp = { commit: '1'.repeat(40), versionCode: 103, versionName: '0.1.2', certificate: CERTIFICATE, sha256: sha256('APK 103') };

describe('whether a release builds the app', () => {
  it.each([
    'apps/web/src/main.ts',
    'apps/web/public/_headers',
    'apps/web/package.json',
    'apps/web/vite.config.ts',
    'apps/web/capacitor.config.ts',
    // What Capacitor's hooks leave out of the app's copy of the build.
    'apps/web/scripts/appFiles.ts',
    'apps/web/vite.site.ts',
    'apps/web/android/app/build.gradle',
    'apps/web/android/app/src/main/AndroidManifest.xml',
    'packages/countries/generated/countries.json',
    'packages/domain/src/index.ts',
    'packages/a-new-one/src/index.ts',
    'pnpm-lock.yaml',
    'package.json',
    '.npmrc',
    'patches/vue.patch',
    'a-new-folder/a.ts',
  ])('counts %s', (path) => {
    expect(isAppInput(path)).toBe(true);
  });

  it.each([
    'apps/api/src/index.ts',
    'apps/api/wrangler.jsonc',
    'apps/web/e2e/games.spec.ts',
    'apps/web/test/app.test.ts',
    'apps/web/playwright.config.ts',
    'apps/web/brand/build.sh',
    'apps/web/scripts/measureType.ts',
    // The link preview: the site's alone (vite.site.ts's ONLINE_ONLY).
    'apps/web/public/og.png',
    'apps/web/android/app/src/test/kotlin/flags/app/SpeechTest.kt',
    'packages/domain/test/round.test.ts',
    'packages/domain/vitest.config.ts',
    'packages/countries/README.md',
    'scripts/release/ci.ts',
    'tools/docs/test/release.test.ts',
    'docs/roadmap.md',
    'README.md',
    'LICENSE',
    '.oxfmtrc.json',
    '.claude/skills/flags-android/ui.mjs',
    '.github/workflows/release.yml',
  ])('does not count %s', (path) => {
    expect(isAppInput(path)).toBe(false);
  });

  it('is by what changed since the last one', () => {
    expect(appDecision(last, ['docs/roadmap.md', 'apps/api/src/index.ts'], false)).toEqual({
      isBuilt: false,
      why: "nothing it is built from changed since 1111111, the last one's commit",
    });
    expect(appDecision(last, [], false).isBuilt).toBe(false);
    expect(appDecision(last, ['docs/roadmap.md', 'apps/web/src/main.ts'], false).isBuilt).toBe(true);
  });

  it('is yes when asked for, before the first one, and when nobody can tell', () => {
    expect(appDecision(last, [], true).isBuilt).toBe(true);
    expect(appDecision(undefined, undefined, false).isBuilt).toBe(true);
    expect(appDecision(last, undefined, false).isBuilt).toBe(true);
  });

  it('gives every release a version code above the debug builds’', () => {
    const [, own] = /versionCode\(\(releaseEnvironment\.ANDROID_VERSION_CODE \?: '(\d+)'\)/.exec(
      readFileSync(join(repository, 'apps/web/android/app/build.gradle'), 'utf8'),
    )!;
    expect(Number(own)).toBeLessThan(FIRST_VERSION_CODE);
  });
});

describe('the record of the last app', () => {
  it('goes with its APK: one without the other says too little to compare with', () => {
    expect(hasLastApp([])).toBe(false);
    expect(hasLastApp(['notes.txt'])).toBe(false);
    expect(hasLastApp([LAST_APP.apk, LAST_APP.record])).toBe(true);
    expect(() => hasLastApp([LAST_APP.apk])).toThrow('has flagmingo.apk without flagmingo.json');
    expect(() => hasLastApp([LAST_APP.record])).toThrow('has flagmingo.json without flagmingo.apk');
  });

  it('is read as it was written', () => {
    expect(parseLastApp(JSON.stringify(last))).toEqual(last);
  });

  it.each([
    '',
    'null',
    '{}',
    JSON.stringify({ ...last, commit: 'main' }),
    JSON.stringify({ ...last, versionCode: '103' }),
    JSON.stringify({ ...last, certificate: '' }),
    JSON.stringify({ ...last, sha256: undefined }),
  ])('stops the release when it says nothing: %s', (text) => {
    expect(() => parseLastApp(text)).toThrow("doesn't say which app it is (delete flagmingo.json and flagmingo.apk there to start over)");
  });
});

describe('handing out the APK', () => {
  const folder = mkdtempSync(join(tmpdir(), 'flags-tester-'));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  const app: LastApp = { ...last, commit: '2'.repeat(40), versionCode: 105, sha256: sha256('APK 105') };
  writeFileSync(join(folder, LAST_APP.record), JSON.stringify(app));

  /** GitHub, where the pre-release has these files (undefined: there is none), this record and this APK; an upload of `broken` fails. */
  function github(files: string[] | undefined, record: LastApp = last, broken?: string, apk = 'APK 103') {
    const uploads: string[] = [];
    const ask: Gh = (...args) => {
      const says = (stdout: string) => ({ status: 0, stdout, stderr: '' });
      if (files === undefined) return { status: 1, stdout: '', stderr: 'release not found' };
      if (args[1] === 'view') return says(JSON.stringify({ assets: files.map((name) => ({ name })) }));
      if (args[1] === 'download' && args.at(-1) === '-') return says(JSON.stringify(record));
      if (args[1] === 'download') {
        writeFileSync(args.at(-1)!, apk);
        return says('');
      }
      const name = basename(args[3]!);
      if (name === broken) return { status: 1, stdout: '', stderr: 'HTTP 500' };
      uploads.push(name);
      return says('');
    };
    return { ask, uploads };
  }
  const BOTH = [LAST_APP.apk, LAST_APP.record];
  const newer: LastApp = { ...last, commit: '3'.repeat(40), versionCode: 106 };

  it('puts a newer app over the last one, the record first', () => {
    const { ask, uploads } = github(BOTH);
    expect(handOut(folder, ask)).toEqual(app);
    expect(uploads).toEqual([LAST_APP.record, LAST_APP.apk]);
  });

  it('hands out the first one, and the same one again', () => {
    for (const { ask, uploads } of [github([]), github(BOTH, app), github([LAST_APP.record], app)]) {
      handOut(folder, ask);
      expect(uploads).toHaveLength(2);
    }
  });

  it('never puts an older run’s app over a newer one, also where the newer one’s upload failed halfway', () => {
    for (const { ask, uploads } of [github(BOTH, newer), github([LAST_APP.record], newer)]) {
      expect(() => handOut(folder, ask)).toThrow("this app isn't handed out: its version code 105 isn't above the last APK's, 106");
      expect(uploads).toEqual([]);
    }
  });

  it('leaves the new version code there when the APK’s upload fails', () => {
    const { ask, uploads } = github(BOTH, last, LAST_APP.apk);
    expect(() => handOut(folder, ask)).toThrow("couldn't upload flagmingo.apk: HTTP 500");
    expect(uploads).toEqual([LAST_APP.record]);
  });

  it('stops where it can’t compare, or has nowhere to put it', () => {
    expect(() => handOut(folder, github([LAST_APP.apk]).ask)).toThrow('Delete flagmingo.apk there');
    expect(() => handOut(folder, github(undefined).ask)).toThrow('there is no release "tester"');
    expect(() => handOut(folder, () => ({ status: 1, stdout: '', stderr: 'HTTP 502' }))).toThrow("couldn't read the release tester: HTTP 502");
  });

  it('is what the next release compares with', () => {
    expect(lastApp(github(BOTH).ask)).toEqual(last);
    // An upload that failed between the two files: the new record is there, beside the APK of before.
    expect(() => lastApp(github(BOTH, app).ask)).toThrow("flagmingo.json of the release tester isn't of the flagmingo.apk beside it");
    expect(lastApp(github(BOTH, app, undefined, 'APK 105').ask)).toMatchObject({ versionCode: 105 });
    expect(lastApp(github([]).ask)).toBeUndefined();
    expect(lastApp(github(undefined).ask)).toBeUndefined();
    expect(() => lastApp(github([LAST_APP.record]).ask)).toThrow('Run the failed job that hands out the APK again, or delete flagmingo.json there');
  });
});

describe('the APK', () => {
  const SIGNER = `Signer #1 certificate DN: CN=Flagmingo\nSigner #1 certificate SHA-256 digest: ${CERTIFICATE}\nSigner #1 certificate SHA-1 digest: ${'b'.repeat(40)}\n`;
  const BADGING = "package: name='app.flagmingo' versionCode='104' versionName='0.1.2' platformBuildVersionName='16'\nminSdkVersion:'24'\n";
  const PERMISSIONS =
    "package: app.flagmingo\npermission: app.flagmingo.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION\nuses-permission: name='app.flagmingo.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'\n";
  const facts = apkFacts({ status: 0, stdout: SIGNER }, BADGING, PERMISSIONS);
  /** As keytool prints one. */
  const printed = (digest: string) => digest.toUpperCase().match(/../g)!.join(':');
  const wanted = {
    commit: '2'.repeat(40),
    versionCode: 104,
    last,
    allowList: readFileSync(join(repository, 'apps/web/android/permissions.allow.json'), 'utf8'),
    certificate: printed(CERTIFICATE),
  };

  it('says what it is', () => {
    expect(facts).toEqual({
      certificates: [CERTIFICATE],
      isDebugKey: false,
      appId: 'app.flagmingo',
      versionCode: 104,
      versionName: '0.1.2',
      isDebuggable: false,
      permissions: ['app.flagmingo.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'],
    });
    expect(apkFacts({ status: 1, stdout: SIGNER }, BADGING, '').certificates).toEqual([]);
    expect(
      apkFacts({ status: 0, stdout: SIGNER.replace('CN=Flagmingo', 'C=US, O=Android, CN=Android Debug') }, `${BADGING}application-debuggable\n`, ''),
    ).toMatchObject({
      isDebugKey: true,
      isDebuggable: true,
    });
  });

  it('is handed out when it is signed by the same key, newer, and asks for nothing', () => {
    expect(apkProblems(facts, wanted)).toEqual([]);
    expect(apkProblems(facts, { ...wanted, last: undefined })).toEqual([]);
  });

  it.each<[string, Partial<ApkFacts>, string]>([
    ['unsigned', { certificates: [] }, "it isn't signed"],
    ['signed twice', { certificates: [CERTIFICATE, 'c'.repeat(64)] }, 'it has 2 signing certificates'],
    ['signed with the debug key', { isDebugKey: true }, "Android's debug key"],
    ['signed with another key', { certificates: ['c'.repeat(64)] }, 'another key than the last APK'],
    ['another app', { appId: 'com.example' }, 'its id is com.example, not app.flagmingo'],
    ['a debug build', { isDebuggable: true }, 'it is a debug build'],
    ['of another version code', { versionCode: 10 }, 'its version code is 10, not 104'],
    ['asking for a permission', { permissions: ['android.permission.INTERNET'] }, 'it asks for android.permission.INTERNET'],
  ])('is not handed out when it is %s', (_, change, problem) => {
    expect(apkProblems({ ...facts, ...change }, wanted).join('\n')).toContain(problem);
  });

  it('is not handed out with another key than the one written down, even where no last one is known', () => {
    expect(apkProblems(facts, { ...wanted, last: undefined, certificate: printed('c'.repeat(64)) })).toEqual([
      expect.stringContaining('another key than RELEASE_CERTIFICATE'),
    ]);
  });

  it('is not handed out before the owner’s key is written down', () => {
    const README = readFileSync(join(repository, 'scripts/release/README.md'), 'utf8');
    expect(apkProblems(facts, { ...wanted, certificate: '' })).toEqual([
      expect.stringMatching(/RELEASE_CERTIFICATE .* is empty.*README\.md, "The Android key"/),
    ]);
    expect(README).toMatch(/^### \d\. The Android key$/m);
    expect(RELEASE_CERTIFICATE).toMatch(/^(?:|(?:[0-9A-F]{2}:){31}[0-9A-F]{2})$/);
  });

  it('is known to be too old before anything is released', () => {
    expect(versionProblem(undefined, wanted)).toBeUndefined();
    expect(versionProblem(last, wanted)).toBeUndefined();
    expect(versionProblem({ ...last, versionCode: 105 }, wanted)).toMatch(/isn't above the last APK's, 105: start a new release/);
  });

  it('is not handed out below the last one’s version code, but may be made again by the same run', () => {
    expect(apkProblems(facts, { ...wanted, last: { ...last, versionCode: 105 } })).toEqual([expect.stringContaining("isn't above the last APK's, 105")]);
    expect(apkProblems(facts, { ...wanted, last: { ...last, versionCode: 104 } })).toHaveLength(1);
    expect(apkProblems(facts, { ...wanted, last: { ...last, versionCode: 104, commit: wanted.commit } })).toEqual([]);
  });
});

describe('the workflow', () => {
  it('is started by a person alone, on main, with the switch on', () => {
    expect(/^on:\n((?: .*\n)+)/m.exec(WORKFLOW)?.[1]?.match(/^ {2}\w+/gm)).toEqual(['  workflow_dispatch']);
    expect(WORKFLOW).toContain("if: vars.DEPLOY_ENABLED == 'true' && github.ref == 'refs/heads/main' && !github.event.repository.fork");
  });

  it('gives each secret to one step, and to nothing that writes to the repository', () => {
    expect(WORKFLOW.match(/\bsecrets\.\w+/g)).toEqual([
      'secrets.CLOUDFLARE_ACCOUNT_ID',
      'secrets.CLOUDFLARE_API_TOKEN',
      'secrets.ANDROID_KEYSTORE_BASE64',
      'secrets.ANDROID_KEYSTORE_PASSWORD',
    ]);
    const jobs = WORKFLOW.split(/^jobs:\n/m)[1]!.split(/^(?= {2}[\w-]+:$)/m);
    for (const job of jobs.filter((text) => /\bsecrets\.\w/.test(text))) {
      expect(job).toContain('environment:');
      expect(job).not.toContain('permissions:');
    }
  });

  it('hands the app out under the names the next release looks for', () => {
    expect(WORKFLOW).toContain('run: node scripts/release/tester.ts "$RUNNER_TEMP/app"\n');
    expect(WORKFLOW).toContain(`"$RUNNER_TEMP/app/${LAST_APP.apk}" "$RUNNER_TEMP/flagmingo.aab" "$RUNNER_TEMP/app/${LAST_APP.record}"`);
  });

  it('leaves how a tag is named to the scripts', () => {
    expect(WORKFLOW).not.toMatch(/web-|COMMIT:0:7/);
  });

  it('records what went live even when the run is canceled during the check', () => {
    expect(WORKFLOW).toContain("if: ${{ always() && needs.deploy.outputs.version != '' }}");
  });

  it('runs actions pinned by commit, and leaves no credentials in a checkout', () => {
    const actions = WORKFLOW.match(/uses: .*/g)!;
    for (const action of actions) expect(action).toMatch(/^uses: [\w/-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
    expect(WORKFLOW.match(/persist-credentials: false/g)).toHaveLength(actions.filter((action) => action.includes('actions/checkout@')).length);
  });
});

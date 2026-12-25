import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  androidCheck,
  copyGenerated,
  dependenciesOf,
  GENERATED,
  generatedMisfits,
  importerOf,
  mergedManifest,
  packageOf,
  PERMISSIONS_ALLOW,
  unexpectedPermissions,
  usesPermissions,
} from '../../../scripts/coord/androidGate.ts';

/**
 * scripts/coord/androidGate.ts: when the batch merge builds the Android app, and whether the built app asks for a permission no
 * committed file shows (a library's, merged in by Gradle). The Gradle build itself is batch.sh's, on a full tree.
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const script = join(root, 'scripts/coord/androidGate.ts');
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
const hasGit = spawnSync('git', ['--version']).status === 0;

const WEB_PACKAGE = JSON.stringify(
  { name: '@flags/web', scripts: { build: 'vite build' }, dependencies: { '@capacitor/android': '^8.6.3', vue: '^3.5.0' } },
  null,
  2,
);
const LOCK = [
  "lockfileVersion: '9.0'",
  '',
  'importers:',
  '',
  '  .:',
  '    devDependencies:',
  '      oxlint:',
  '        specifier: ^1.0.0',
  '        version: 1.0.0',
  '',
  '  apps/web:',
  '    dependencies:',
  "      '@capacitor/android':",
  '        specifier: ^8.6.3',
  '        version: 8.6.3',
  '',
  '  packages/domain:',
  '    dependencies: {}',
  '',
  'packages:',
  '',
].join('\n');

/** androidCheck's mode over files that are `base` before and `head` after, with the main checkout's generated files fitting or not. */
const check = (base: Readonly<Record<string, string>>, head: Readonly<Record<string, string>>, misfits: readonly string[] = []) =>
  androidCheck(
    [...new Set([...Object.keys(base), ...Object.keys(head)])].filter((path) => base[path] !== head[path]),
    (end, path) => (end === 'base' ? base : head)[path],
    () => misfits,
  )?.mode;

describe('when the batch builds the Android app', () => {
  const web = (change: (json: Record<string, Record<string, string>>) => void) => {
    const json = JSON.parse(WEB_PACKAGE) as Record<string, Record<string, string>>;
    change(json);
    return JSON.stringify(json, null, 2);
  };

  it('builds with the batch’s own plugins when the web app’s dependencies change', () => {
    const base = { 'apps/web/package.json': WEB_PACKAGE };
    expect(check(base, { 'apps/web/package.json': web((json) => (json.dependencies!['@capacitor/camera'] = '^8.0.0')) })).toBe('sync');
    expect(check(base, { 'apps/web/package.json': web((json) => (json.dependencies!['@capacitor/android'] = '^8.7.0')) })).toBe('sync');
    expect(check(base, { 'apps/web/package.json': web((json) => (json.devDependencies = { '@capacitor/cli': '^8.0.0' })) })).toBe('sync');
    expect(check(base, { 'apps/web/package.json': web((json) => delete json.dependencies!.vue) })).toBe('sync');
    // A package of the web app's own, new.
    expect(check({}, { 'apps/web/plugins/speech/package.json': WEB_PACKAGE })).toBe('sync');
    // A version moved within its range: only the lockfile's apps/web importer shows it.
    expect(check({ 'pnpm-lock.yaml': LOCK }, { 'pnpm-lock.yaml': LOCK.replace('version: 8.6.3', 'version: 8.6.4') })).toBe('sync');
    // The config Capacitor generates the project from: its plugins' settings, which plugins, the app's id.
    expect(check({ 'apps/web/capacitor.config.ts': "appId: 'a'" }, { 'apps/web/capacitor.config.ts': "appId: 'b'" })).toBe('sync');
  });

  it('builds with the main checkout’s generated files when only the module changes, and they fit', () => {
    expect(check({ 'apps/web/android/app/build.gradle': 'a' }, { 'apps/web/android/app/build.gradle': 'b' })).toBe('copy');
    expect(check({}, { 'apps/web/android/app/src/main/kotlin/flags/app/New.kt': 'class New' })).toBe('copy');
    expect(check({ 'apps/web/android/a': '1' }, { 'apps/web/android/a': '2' }, ['capacitor.settings.gradle is missing'])).toBe('sync');
    const misfit = androidCheck(
      ['apps/web/android/a'],
      () => undefined,
      () => ['a', 'b'],
    );
    expect(misfit).toEqual({ mode: 'sync', why: "the main checkout's generated files don't fit: a; b" });
    // A change to the web app's scripts or version is no change to its plugins.
    const scripts = web((json) => (json.scripts!.build = 'vite build --mode x'));
    expect(check({ 'apps/web/package.json': WEB_PACKAGE, 'apps/web/android/a': '1' }, { 'apps/web/package.json': scripts, 'apps/web/android/a': '2' })).toBe(
      'copy',
    );
  });

  it('leaves the app alone for anything else, without looking at the main checkout', () => {
    expect(
      androidCheck(
        ['apps/web/src/main.ts'],
        () => undefined,
        () => expect.unreachable(),
      ),
    ).toBeUndefined();
    expect(check({ 'apps/web/package.json': WEB_PACKAGE }, { 'apps/web/package.json': web((json) => (json.scripts!.test = 'vitest run')) })).toBeUndefined();
    // The same dependencies in another order.
    const reordered = JSON.stringify({ name: '@flags/web', dependencies: { vue: '^3.5.0', '@capacitor/android': '^8.6.3' }, scripts: { build: 'vite build' } });
    expect(check({ 'apps/web/package.json': WEB_PACKAGE }, { 'apps/web/package.json': reordered })).toBeUndefined();
    // Another package's dependencies, in its package.json or in the lockfile.
    expect(check({ 'packages/domain/package.json': '{}' }, { 'packages/domain/package.json': WEB_PACKAGE })).toBeUndefined();
    expect(check({ 'pnpm-lock.yaml': LOCK }, { 'pnpm-lock.yaml': LOCK.replace('version: 1.0.0', 'version: 1.1.0') })).toBeUndefined();
  });

  it('reads a package.json that doesn’t parse by its text, and a lock without the importer as empty', () => {
    expect(dependenciesOf('{')).toBe('{');
    expect(dependenciesOf(undefined)).toBe('');
    expect(importerOf(LOCK, 'apps/api')).toBe('');
    expect(importerOf(LOCK, 'apps/web')).toBe(
      ['  apps/web:', '    dependencies:', "      '@capacitor/android':", '        specifier: ^8.6.3', '        version: 8.6.3', ''].join('\n'),
    );
  });
});

const MERGED = [
  '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="app.flagmingo">',
  '    <!-- No permissions, not even INTERNET. <uses-permission android:name="android.permission.INTERNET" /> -->',
  '    <permission',
  '        android:name="app.flagmingo.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"',
  '        android:protectionLevel="signature" />',
  '    <uses-permission android:name="app.flagmingo.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION" />',
  '</manifest>',
  '',
].join('\n');
const ALLOW = readFileSync(join(root, PERMISSIONS_ALLOW), 'utf8');

describe('the built app’s permissions', () => {
  it('reads every permission asked for, across lines, comments and removals aside', () => {
    const more = MERGED.replace(
      '</manifest>',
      [
        '<uses-permission',
        '        android:name="android.permission.INTERNET" />',
        '<uses-permission-sdk-23 android:name="android.permission.CAMERA"/>',
        '<uses-permission android:name="android.permission.RECORD_AUDIO" tools:node="remove" />',
        '</manifest>',
      ].join('\n'),
    );
    expect(usesPermissions(more)).toEqual([
      'app.flagmingo.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
      'android.permission.INTERNET',
      'android.permission.CAMERA',
    ]);
  });

  it('takes the app’s id from the merged manifest itself', () => {
    expect(packageOf(MERGED)).toBe('app.flagmingo');
    expect(packageOf('<manifest\n    xmlns:android="x"\n    package="a.b"\n    android:versionCode="9" >')).toBe('a.b');
    expect(packageOf('<manifest xmlns:android="x">')).toBeUndefined();
    expect(() => unexpectedPermissions('<manifest xmlns:android="x"></manifest>', ALLOW)).toThrow('no package="…" in the merged manifest');
  });

  it('allows androidx’s own permission under the app’s id, and nothing else', () => {
    expect(unexpectedPermissions(MERGED, ALLOW)).toEqual([]);
    // A permission under another id than the one the manifest states.
    expect(unexpectedPermissions(MERGED.replace('package="app.flagmingo"', 'package="com.example.flags"'), ALLOW)).toEqual([
      'app.flagmingo.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
    ]);
    const internet = MERGED.replace('</manifest>', '<uses-permission android:name="android.permission.INTERNET" />\n</manifest>');
    expect(unexpectedPermissions(internet, ALLOW)).toEqual(['android.permission.INTERNET']);
  });
});

/** A tree with the web app's package.json and node_modules, and a checkout with Capacitor's generated files, as `cap sync` writes them. */
function writeTrees(dir: string, write: (root: string, files: Readonly<Record<string, string>>) => void) {
  const tree = join(dir, 'tree');
  const checkout = join(dir, 'checkout');
  const capacitor = 'node_modules/.pnpm/@capacitor+android@8.6.3/node_modules/@capacitor/android/capacitor';
  write(tree, {
    'apps/web/package.json': WEB_PACKAGE,
    'apps/web/node_modules/@capacitor/android/package.json': '{"name":"@capacitor/android"}',
    'apps/web/node_modules/vue/package.json': '{"name":"vue"}',
    [`${capacitor}/build.gradle`]: '',
  });
  const android = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).map(([path, text]) => [`apps/web/android/${path}`, text]));
  write(
    checkout,
    android({
      'capacitor.settings.gradle': `include ':capacitor-android'\nproject(':capacitor-android').projectDir = new File('../../../${capacitor}')\n`,
      'app/capacitor.build.gradle': 'android {}',
      'capacitor-cordova-android-plugins/build.gradle': '',
      'app/src/main/res/xml/config.xml': '<widget />',
      'app/src/main/assets/capacitor.config.json': '{\n\t"appName": "Flagmingo",\n\t"appId": "app.flagmingo"\n}',
      'app/src/main/assets/capacitor.plugins.json': '[]',
    }),
  );
  return { tree, checkout, config: { appId: 'app.flagmingo', appName: 'Flagmingo' } };
}

describe('whether the main checkout’s generated files fit the batch', () => {
  let dir = '';
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'android-generated-'));
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const write = (at: string, files: Readonly<Record<string, string>>) => {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(at, file)), { recursive: true });
      writeFileSync(join(at, file), text);
    }
  };
  const fresh = (name: string) => writeTrees(join(dir, name), write);

  it('fits when they name the tree’s plugins and Gradle projects and hold its config', () => {
    const { tree, checkout, config } = fresh('fits');
    expect(generatedMisfits(checkout, tree, config)).toEqual([]);
  });

  it('doesn’t fit when one is missing, points to another version, names other plugins or holds another config', () => {
    const missing = fresh('missing');
    rmSync(join(missing.checkout, 'apps/web/android/app/capacitor.build.gradle'));
    expect(generatedMisfits(missing.checkout, missing.tree, missing.config)).toEqual(['app/capacitor.build.gradle is missing']);

    const version = fresh('version');
    const settings = join(version.checkout, 'apps/web/android/capacitor.settings.gradle');
    writeFileSync(settings, readFileSync(settings, 'utf8').replace('android@8.6.3', 'android@8.7.0'));
    expect(generatedMisfits(version.checkout, version.tree, version.config)).toEqual([
      "capacitor.settings.gradle points to ../../../node_modules/.pnpm/@capacitor+android@8.7.0/node_modules/@capacitor/android/capacitor, which this tree doesn't have",
    ]);

    // A plugin merged on main, the checkout not synced since; and one it names that the web app dropped.
    const plugins = fresh('plugins');
    const web = JSON.parse(WEB_PACKAGE) as { dependencies: Record<string, string> };
    web.dependencies['@capacitor-community/speech'] = '^7.0.0';
    web.dependencies['cordova-plugin-x'] = '^1.0.0';
    web.dependencies['not-installed'] = '^1.0.0';
    write(plugins.tree, {
      'apps/web/package.json': JSON.stringify(web),
      'apps/web/node_modules/@capacitor-community/speech/package.json': '{"capacitor":{"android":{"src":"android"}}}',
      'apps/web/node_modules/cordova-plugin-x/package.json': '{}',
      'apps/web/node_modules/cordova-plugin-x/plugin.xml': '<plugin />',
    });
    write(plugins.checkout, { 'apps/web/android/app/src/main/assets/capacitor.plugins.json': '[{"pkg":"@capacitor/camera","classpath":"x"}]' });
    expect(generatedMisfits(plugins.checkout, plugins.tree, plugins.config)).toEqual([
      "they don't name @capacitor-community/speech, a plugin of the web app (or not installed)",
      "they don't name cordova-plugin-x, a plugin of the web app (or not installed)",
      "they don't name not-installed, a plugin of the web app (or not installed)",
      'they name @capacitor/camera, which the web app no longer depends on',
    ]);

    const config = fresh('config');
    expect(generatedMisfits(config.checkout, config.tree, { ...config.config, loggingBehavior: 'none' })).toEqual([
      "their capacitor.config.json isn't this tree's apps/web/capacitor.config.ts",
    ]);
  });

  it('copies them over whatever an earlier run left', () => {
    const { tree, checkout } = fresh('copy');
    write(tree, { 'apps/web/android/capacitor-cordova-android-plugins/stale.gradle': 'old' });
    copyGenerated(checkout, tree);
    for (const path of GENERATED) expect(existsSync(join(tree, 'apps/web/android', path)), path).toBe(true);
    expect(existsSync(join(tree, 'apps/web/android/capacitor-cordova-android-plugins/stale.gradle'))).toBe(false);
    expect(readFileSync(join(tree, 'apps/web/android/app/src/main/assets/capacitor.plugins.json'), 'utf8')).toBe('[]');
  });
});

describe.skipIf(!hasGit)('the script', () => {
  let dir = '';
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'android-gate-'));
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const run = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', env });
  const write = (repo: string, files: Readonly<Record<string, string>>) => {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(repo, file)), { recursive: true });
      writeFileSync(join(repo, file), text);
    }
  };

  // It starts git and node a dozen times, one after another: some seconds on a machine that runs the batch's other checks beside it.
  it('prints how the batch builds the app, from git and the main checkout', () => {
    const { tree: repo, checkout } = writeTrees(join(dir, 'git'), write);
    const git = (...args: string[]) => {
      const done = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], {
        cwd: repo,
        encoding: 'utf8',
        env,
      });
      expect(done.status, done.stderr).toBe(0);
    };
    write(repo, {
      '.gitignore': 'node_modules\n',
      'apps/web/capacitor.config.ts': "const config = { appId: 'app.flagmingo', appName: 'Flagmingo' };\nexport default config;\n",
    });
    git('init', '-q');
    git('add', '-A');
    git('commit', '-q', '-m', 'base');
    git('branch', 'base');
    write(repo, { 'apps/web/src/main.ts': 'x' });
    git('add', '-A');
    git('commit', '-q', '-m', 'code');
    expect(run(repo, 'check', 'base', 'HEAD', '--main', checkout)).toMatchObject({ status: 0, stdout: '' });
    write(repo, { 'apps/web/android/app/build.gradle': 'android {}' });
    git('add', '-A');
    git('commit', '-q', '-m', 'module');
    expect(run(repo, 'check', 'base', 'HEAD', '--main', checkout)).toMatchObject({
      status: 0,
      stdout: 'copy\n',
      stderr: expect.stringContaining("the main checkout's generated files fit"),
    });
    // With no main checkout to copy from, or one that doesn't fit, it syncs.
    expect(run(repo, 'check', 'base', 'HEAD')).toMatchObject({ status: 0, stdout: 'sync\n', stderr: expect.stringContaining('no main checkout named') });
    write(repo, { 'apps/web/capacitor.config.ts': "export default { appId: 'app.flagmingo', appName: 'Other' };\n" });
    expect(run(repo, 'check', 'base', 'HEAD', '--main', checkout)).toMatchObject({
      status: 0,
      stdout: 'sync\n',
      stderr: expect.stringContaining("isn't this tree's"),
    });
    git('commit', '-q', '-am', 'config');
    expect(run(repo, 'check', 'base', 'HEAD', '--main', checkout)).toMatchObject({
      stdout: 'sync\n',
      stderr: expect.stringContaining('apps/web/capacitor.config.ts changes what Capacitor generates'),
    });
    expect(run(repo, 'check', 'base', 'nope')).toMatchObject({ status: 2, stderr: expect.stringContaining("can't diff base nope") });

    rmSync(join(repo, 'apps/web/android/capacitor.settings.gradle'), { force: true });
    expect(run(repo, 'copy', '--main', checkout)).toMatchObject({ status: 0 });
    expect(existsSync(join(repo, 'apps/web/android/capacitor.settings.gradle'))).toBe(true);
  }, 30_000);

  it('fails on a permission beyond the allow-list in either build, naming the library’s report and both ways out', () => {
    const tree = join(dir, 'tree');
    write(tree, { [PERMISSIONS_ALLOW]: ALLOW });
    expect(run(tree, 'permissions')).toMatchObject({ status: 2, stderr: expect.stringContaining('no merged manifest at') });
    write(tree, { [mergedManifest('debug')]: MERGED });
    expect(run(tree, 'permissions')).toMatchObject({ status: 2, stderr: expect.stringContaining('processReleaseManifest first') });
    write(tree, { [mergedManifest('release')]: MERGED });
    expect(run(tree, 'permissions')).toMatchObject({
      status: 0,
      stdout: expect.stringContaining('the release build asks for no permission beyond the allow-list'),
    });
    write(tree, { [mergedManifest('release')]: MERGED.replace('</manifest>', '<uses-permission android:name="android.permission.INTERNET" />\n</manifest>') });
    const failed = run(tree, 'permissions');
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain('FAILED: the release build asks for android.permission.INTERNET');
    expect(failed.stderr).toContain('manifest-merger-release-report.txt');
    expect(failed.stderr).toContain('tools:node="remove"');
    expect(failed.stderr).toContain("needs the owner's yes");
    expect(failed.stderr).toContain('apps/web/test/egressPolicy.test.ts pins');
    write(tree, { [mergedManifest('debug')]: '<manifest xmlns:android="x"></manifest>' });
    expect(run(tree, 'permissions')).toMatchObject({ status: 2, stderr: expect.stringContaining('no package="…" in the merged manifest') });
    expect(run(tree)).toMatchObject({ status: 2, stderr: expect.stringContaining('usage:') });
  });

  it('is what batch.sh runs: its answer alone picks copy or sync, and Gradle merges both manifests first', () => {
    const batch = readFileSync(join(root, 'scripts/coord/batch.sh'), 'utf8');
    expect(batch).toContain('node scripts/coord/androidGate.ts check "$base" HEAD --main "$main"');
    expect(batch).toContain('check android-copy . node scripts/coord/androidGate.ts copy --main "$main"');
    expect(batch).not.toMatch(/android=sync/);
    expect(batch).toMatch(
      /\.\/gradlew [^\n]*:app:processDebugManifest :app:processReleaseManifest[^\n]*\|\| exit\n\s*.*\n\s*check android-permissions \. node scripts\/coord\/androidGate\.ts permissions/,
    );
  });
});

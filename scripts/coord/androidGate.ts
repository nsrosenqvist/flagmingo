/**
 * The batch merge's Android gate (batch.sh, which runs it from the batch tree under Node's type stripping):
 *
 *   node scripts/coord/androidGate.ts check <base> <head> [--main <checkout>]   prints "sync", "copy" or nothing: whether the batch
 *                                                                               builds the app, and how (why, on stderr)
 *   node scripts/coord/androidGate.ts copy --main <checkout>                    copies the main checkout's generated files into this tree
 *   node scripts/coord/androidGate.ts permissions                               the built app's merged manifests against the allow-list
 *
 * The app's permissions are the merged manifest's, not the source manifest's: a Capacitor plugin, or any library, brings its own
 * manifest, and Gradle merges it in at build time. Nothing committed shows that, so a change to what Capacitor generates the Android
 * project from builds the app with the batch's own plugins (android:sync) and reads what it asks for. Any permission but the
 * allow-list's needs the owner's yes (AGENTS.md, Product rules); apps/web/test/egressPolicy.test.ts pins the list.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ANDROID = 'apps/web/android';
export const PERMISSIONS_ALLOW = `${ANDROID}/permissions.allow.json`;
const SOURCE_MANIFEST = `${ANDROID}/app/src/main/AndroidManifest.xml`;
const CAPACITOR_CONFIG = 'apps/web/capacitor.config.ts';
/** The builds whose merged manifests are read: what a phone installs from the batch, and what a release is built as (whose signed APK apk.ts reads). */
export const VARIANTS = ['debug', 'release'] as const;
type Variant = (typeof VARIANTS)[number];
const task = (variant: Variant) => `process${variant[0]!.toUpperCase()}${variant.slice(1)}Manifest`;
/** Where Gradle's :app:process<Variant>Manifest writes the merged manifest (AGP 8). */
export const mergedManifest = (variant: Variant) => `${ANDROID}/app/build/intermediates/merged_manifests/${variant}/${task(variant)}/AndroidManifest.xml`;
/** Which library brought each line of it. */
const mergeReport = (variant: Variant) => `${ANDROID}/app/build/outputs/logs/manifest-merger-${variant}-report.txt`;

/**
 * Capacitor's generated, git-ignored files the module builds with (paths under apps/web/android): its plugins' Gradle projects and
 * settings, the Cordova plugins' project, and the config and plugin list the app reads at start. android:sync writes them.
 */
export const GENERATED = [
  'capacitor.settings.gradle',
  'app/capacitor.build.gradle',
  'capacitor-cordova-android-plugins',
  'app/src/main/res/xml/config.xml',
  'app/src/main/assets/capacitor.config.json',
  'app/src/main/assets/capacitor.plugins.json',
];

const ANDROID_FILES = /^apps\/web\/android\//;
const WEB_PACKAGE = /^apps\/web\/(.+\/)?package\.json$/;
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

export interface AndroidBuild {
  /** "sync": android:sync writes the generated files from the batch's own plugins and config; "copy": the main checkout's fit. */
  readonly mode: 'sync' | 'copy';
  readonly why: string;
}

/**
 * Whether and how the batch builds the app, from the paths `base..head` changes, a reader of a file at either end (undefined: absent
 * there), and why the main checkout's generated files wouldn't fit this tree (none: they do). Capacitor generates the project from the
 * web app's dependencies (a package.json under apps/web, or its versions in pnpm-lock.yaml) and from capacitor.config.ts: a change to
 * either syncs. A change to the module alone builds with the main checkout's generated files, if they fit; otherwise it syncs too.
 */
export function androidCheck(
  paths: readonly string[],
  at: (end: 'base' | 'head', path: string) => string | undefined,
  misfits: () => readonly string[],
): AndroidBuild | undefined {
  const changed = (path: string, part: (text: string | undefined) => string) => part(at('base', path)) !== part(at('head', path));
  const input = paths.find(
    (path) =>
      path === CAPACITOR_CONFIG ||
      (WEB_PACKAGE.test(path) && changed(path, dependenciesOf)) ||
      (path === 'pnpm-lock.yaml' && changed(path, (text) => importerOf(text, 'apps/web'))),
  );
  if (input !== undefined) return { mode: 'sync', why: `${input} changes what Capacitor generates the Android project from` };
  if (!paths.some((path) => ANDROID_FILES.test(path))) return undefined;
  const reasons = misfits();
  if (reasons.length > 0) return { mode: 'sync', why: `the main checkout's generated files don't fit: ${reasons.join('; ')}` };
  return { mode: 'copy', why: "only the module changed, and the main checkout's generated files fit this tree" };
}

/** A package.json's dependency fields, in a form two versions compare by; one that doesn't parse reads as its text. */
export function dependenciesOf(text: string | undefined): string {
  if (text === undefined) return '';
  try {
    const json = JSON.parse(text) as Record<string, unknown>;
    return JSON.stringify(DEPENDENCY_FIELDS.map((field) => Object.entries((json[field] as Record<string, string> | undefined) ?? {}).sort()));
  } catch {
    return text;
  }
}

/** One importer's block of pnpm-lock.yaml (`  apps/web:` up to the next importer or top-level key): its direct dependencies' versions. */
export function importerOf(lock: string | undefined, importer: string): string {
  const lines = (lock ?? '').split('\n');
  const start = lines.indexOf(`  ${importer}:`);
  if (start < 0) return '';
  const end = lines.findIndex((line, at) => at > start && /^ {0,2}\S/.test(line));
  return lines.slice(start, end < 0 ? undefined : end).join('\n');
}

const canonical = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(canonical)
    : typeof value === 'object' && value !== null
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, each]) => [key, canonical(each)]),
        )
      : value;

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

/**
 * Why `checkout`'s generated files (a main checkout, synced at some earlier time) wouldn't build `tree` as android:sync would: one is
 * missing; a Gradle project they point to isn't in the tree's node_modules (another version); the plugins they name aren't the web
 * app's (a dependency with a `capacitor` field or a plugin.xml is one, as Capacitor's CLI reads them); or their config isn't the
 * tree's capacitor.config.ts (`config`, its default export).
 */
export function generatedMisfits(checkout: string, tree: string, config: unknown): string[] {
  const from = (path: string) => join(checkout, ANDROID, path);
  const missing = GENERATED.filter((path) => !existsSync(from(path)));
  if (missing.length > 0) return missing.map((path) => `${path} is missing`);
  const problems: string[] = [];
  const settings = readFileSync(from('capacitor.settings.gradle'), 'utf8');
  for (const [, dir] of settings.matchAll(/new File\('([^']+)'\)/g)) {
    if (!existsSync(join(tree, ANDROID, dir!))) problems.push(`capacitor.settings.gradle points to ${dir}, which this tree doesn't have`);
  }
  const web = readJson(join(tree, 'apps/web/package.json')) as Record<string, Record<string, string> | undefined>;
  const dependencies = [...Object.keys(web.dependencies ?? {}), ...Object.keys(web.devDependencies ?? {})];
  const plugins = dependencies.filter((name) => {
    const dir = join(tree, 'apps/web/node_modules', name);
    if (!existsSync(join(dir, 'package.json'))) return true;
    return (readJson(join(dir, 'package.json')) as { capacitor?: unknown }).capacitor !== undefined || existsSync(join(dir, 'plugin.xml'));
  });
  const named = (readJson(from('app/src/main/assets/capacitor.plugins.json')) as { pkg: string }[]).map((plugin) => plugin.pkg);
  for (const name of plugins.filter((each) => !named.includes(each))) problems.push(`they don't name ${name}, a plugin of the web app (or not installed)`);
  for (const name of named.filter((each) => !plugins.includes(each))) problems.push(`they name ${name}, which the web app no longer depends on`);
  const generated = JSON.stringify(canonical(readJson(from('app/src/main/assets/capacitor.config.json'))));
  if (generated !== JSON.stringify(canonical(config))) problems.push(`their capacitor.config.json isn't this tree's ${CAPACITOR_CONFIG}`);
  return problems;
}

/** Copies `checkout`'s generated files into `tree`, over any an earlier run left. */
export function copyGenerated(checkout: string, tree: string): void {
  for (const path of GENERATED) {
    const to = join(tree, ANDROID, path);
    rmSync(to, { recursive: true, force: true });
    mkdirSync(dirname(to), { recursive: true });
    cpSync(join(checkout, ANDROID, path), to, { recursive: true, verbatimSymlinks: true });
  }
}

/**
 * The permissions a manifest asks for (`<uses-permission>` and `<uses-permission-sdk-23>`), comments and `tools:node="remove"` aside:
 * a source manifest strips a library's permission that way. apps/web/test/egressPolicy.test.ts reads the source manifest alike.
 */
export function usesPermissions(manifest: string): string[] {
  const elements = [...manifest.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<uses-permission(?:-sdk-[\w]+)?\b([^>]*)>/g)];
  return elements
    .filter(([, attributes]) => !/\btools:node\s*=\s*"remove"/.test(attributes ?? ''))
    .map(([, attributes]) => /android:name\s*=\s*"([^"]+)"/.exec(attributes ?? '')?.[1] ?? '(no name)');
}

/** The id a merged manifest states (`<manifest package="…">`), which the allow-list's `{appId}` stands for. */
export function packageOf(manifest: string): string | undefined {
  return /<manifest\b[^>]*?\spackage\s*=\s*"([^"]+)"/.exec(manifest)?.[1];
}

/** The permissions the merged manifest asks for beyond the allow-list. Throws when it states no id. */
export function unexpectedPermissions(manifest: string, allowList: string): string[] {
  const appId = packageOf(manifest);
  if (appId === undefined) throw new Error('no package="…" in the merged manifest');
  return beyondAllowList(usesPermissions(manifest), appId, allowList);
}

/** The permissions that the allow-list doesn't have for the app `appId`; scripts/release/apk.ts asks it of the signed APK. */
export function beyondAllowList(permissions: readonly string[], appId: string, allowList: string): string[] {
  const allowed = new Set((JSON.parse(allowList) as string[]).map((permission) => permission.replaceAll('{appId}', appId)));
  return [...new Set(permissions)].filter((permission) => !allowed.has(permission));
}

function git(...args: string[]): string | undefined {
  const done = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return done.status === 0 ? done.stdout : undefined;
}

/** `--main <checkout>` among `args`, and the rest. */
function mainOption(args: readonly string[]): [checkout: string | undefined, rest: string[]] {
  const at = args.indexOf('--main');
  return at < 0 ? [undefined, [...args]] : [args[at + 1], args.filter((_, index) => index !== at && index !== at + 1)];
}

async function main([command, ...options]: string[]): Promise<number> {
  const [checkout, args] = mainOption(options);
  if (command === 'check' && args.length === 2) {
    const [base, head] = args as [string, string];
    const paths = git('diff', '--name-only', base, head);
    if (paths === undefined) {
      console.error(`androidGate: can't diff ${base} ${head}`);
      return 2;
    }
    const tree = process.cwd();
    const config = await import(pathToFileURL(resolve(CAPACITOR_CONFIG)).href).then(
      (module: { default: unknown }) => ({ loaded: module.default }),
      (error: unknown) => ({ error: `${CAPACITOR_CONFIG} doesn't load (${String(error)})` }),
    );
    const build = androidCheck(
      paths.split('\n').filter(Boolean),
      (end, path) => git('show', `${end === 'base' ? base : head}:${path}`),
      () =>
        checkout === undefined ? ['no main checkout named (--main)'] : 'error' in config ? [config.error] : generatedMisfits(checkout, tree, config.loaded),
    );
    if (build !== undefined) {
      console.log(build.mode);
      console.error(`androidGate: ${build.mode}: ${build.why}`);
    }
    return 0;
  }
  if (command === 'copy' && args.length === 0 && checkout !== undefined) {
    copyGenerated(checkout, process.cwd());
    return 0;
  }
  if (command === 'permissions' && args.length === 0) {
    let failed = 0;
    for (const variant of VARIANTS) {
      const manifest = mergedManifest(variant);
      if (!existsSync(manifest)) {
        console.error(`androidGate: no merged manifest at ${manifest} (run :app:${task(variant)} first)`);
        return 2;
      }
      let extra: string[];
      try {
        extra = unexpectedPermissions(readFileSync(manifest, 'utf8'), readFileSync(PERMISSIONS_ALLOW, 'utf8'));
      } catch (error) {
        console.error(`androidGate: ${manifest}: ${(error as Error).message}`);
        return 2;
      }
      if (extra.length === 0) {
        console.log(`androidGate: the ${variant} build asks for no permission beyond the allow-list`);
        continue;
      }
      failed = 1;
      console.error(
        `FAILED: the ${variant} build asks for ${extra.join(', ')}, which no committed file asks for: a library merged it in (${mergeReport(variant)} names it).`,
      );
      console.error(`To strip it, add <uses-permission android:name="…" tools:node="remove" /> to ${SOURCE_MANIFEST}.`);
      console.error(
        `To keep it needs the owner's yes (AGENTS.md, Product rules); with it, add it to ${PERMISSIONS_ALLOW} and to the list apps/web/test/egressPolicy.test.ts pins.`,
      );
    }
    return failed;
  }
  console.error('usage: node scripts/coord/androidGate.ts check <base> <head> [--main <checkout>] | copy --main <checkout> | permissions');
  return 2;
}

// Run as a script, not imported by its test.
if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));

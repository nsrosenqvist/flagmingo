import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { headerRules, headersFor } from '../vite.siteHeaders';

/**
 * The no-egress rule (AGENTS.md, Product rules: nothing of a child's leaves the game), as its two gates state it: the site's headers
 * (public/_headers) keep the page to its own files, and the Android app asks for no permission, so its WebView can't reach the network.
 * What a library merges into the built app's manifests is checked at the batch merge (scripts/coord/androidGate.ts, against
 * android/permissions.allow.json, which the last test here pins). The files these gates live in are scripts/guard-diff.sh's "egress"
 * entry, which lists any change to them for the merge.
 */

const OWNER = "the game's egress loosened. That needs the owner's yes (AGENTS.md, Product rules), recorded in the commit, before this test changes";

/** Origins beyond the site that a directive may name, each with the owner's yes. None: the game draws only what it carries. */
const ALLOWED_ORIGINS: readonly string[] = [];

/** Directives that allow nothing: a fallback, a `<base>`, a form's target, a page that frames the game. */
const NONE = ['default-src', 'base-uri', 'form-action', 'frame-ancestors'];
/** Sources that stay on the device: the site itself, and what the page makes in memory. */
const OWN_SOURCES = ["'self'", 'data:', 'blob:'];
/** Scripts and workers, the service worker's included (src/infrastructure/offline), come from the site and nowhere else. */
const SITE_ONLY = ['script-src', 'worker-src'];
/** Directives that only narrow what the page may do, whatever they list: they name no place the page could reach. */
const NARROWING = ['upgrade-insecure-requests', 'block-all-mixed-content', 'require-trusted-types-for', 'trusted-types', 'sandbox'];
/** Directives that send the browser's reports somewhere: a report carries the page's address. */
const REPORTING = ['report-uri', 'report-to'];
/** Features the game never uses: it never listens, looks or asks where the player is. */
const DENIED_FEATURES = ['microphone', 'camera', 'geolocation'];
/**
 * The headers the site sends, and no other. Any other name fails, as the ones that would reach past the page do:
 * Content-Security-Policy-Report-Only, Reporting-Endpoints, Report-To and NEL send reports, a Link may preconnect to another host.
 */
const KNOWN_HEADERS = [
  'content-security-policy',
  'permissions-policy',
  'referrer-policy',
  'x-content-type-options',
  'strict-transport-security',
  'cache-control',
];

/** The page's addresses, whose `no-transform` keeps Cloudflare from writing a script into it (its analytics beacon; ADR 0006). */
const PAGE = ['/', '/index.html'];

const read = (path: string) => readFileSync(join(import.meta.dirname, '..', path), 'utf8');
const HEADERS = read('public/_headers');
const SOURCE_SETS = readdirSync(join(import.meta.dirname, '../android/app/src'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(entry.parentPath, entry.name, 'AndroidManifest.xml')))
  .map((entry) => entry.name);
const MANIFEST = read('android/app/src/main/AndroidManifest.xml');

/** One policy's directives, in its order, each with its sources. */
function directives(policy: string): [name: string, sources: string[]][] {
  return policy
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .filter(([name]) => name !== '')
    .map(([name, ...sources]) => [name!.toLowerCase(), sources]);
}

/** What a Content-Security-Policy value lets the page reach beyond today's policy. Several policies, joined by commas, each must pass. */
function cspProblems(value: string): string[] {
  return value.split(',').flatMap((policy) => {
    const problems: string[] = [];
    const found = directives(policy);
    for (const name of NONE) {
      const sources = found.find(([each]) => each === name)?.[1];
      if (sources?.join(' ') !== "'none'") problems.push(`${name} is ${sources === undefined ? 'missing' : `"${sources.join(' ')}"`}, not 'none'`);
    }
    for (const name of SITE_ONLY) {
      const sources = found.find(([each]) => each === name)?.[1];
      if (sources?.join(' ') !== "'self'") problems.push(`${name} is ${sources === undefined ? 'missing' : `"${sources.join(' ')}"`}, not 'self'`);
    }
    for (const [name, sources] of found) {
      if (REPORTING.includes(name)) problems.push(`${name} sends the browser's reports to ${sources.join(' ')}`);
      if (NONE.includes(name) || SITE_ONLY.includes(name) || NARROWING.includes(name) || REPORTING.includes(name)) continue;
      for (const source of sources) {
        const own = OWN_SOURCES.includes(source) || (source === "'unsafe-inline'" && name === 'style-src');
        if (!own && !ALLOWED_ORIGINS.includes(source)) problems.push(`${name} lists ${source}, which isn't the site's own`);
      }
    }
    return problems;
  });
}

/** Which denied features a Permissions-Policy value doesn't deny, or allows. */
function permissionsProblems(value: string, all: boolean): string[] {
  const features = new Map(
    value.split(',').map((entry): [string, string | undefined] => {
      const [feature = '', allowed] = entry.split('=');
      return [feature.trim(), allowed?.trim()];
    }),
  );
  return DENIED_FEATURES.filter((feature) => (all || features.has(feature)) && features.get(feature) !== '()').map(
    (feature) => `Permissions-Policy ${features.has(feature) ? `gives ${feature}=${features.get(feature)}` : `doesn't deny ${feature}`}`,
  );
}

/**
 * What a `_headers` file loosens. Cloudflare adds every matching rule's headers to a file, so `/*` must carry both policies for every
 * file, and any other rule's may only narrow them: a second CSP is a second policy a browser also enforces, but a feature named again in
 * Permissions-Policy, or a second Referrer-Policy, takes its later value. A header the site doesn't send today fails by its name.
 */
function headersProblems(text: string): string[] {
  const rules = headerRules(text);
  const everyFile = rules.filter((rule) => rule.path === '/*').flatMap((rule) => rule.headers);
  const problems: string[] = [];
  for (const name of ['Content-Security-Policy', 'Permissions-Policy']) {
    if (!everyFile.some(([each]) => each.toLowerCase() === name.toLowerCase())) problems.push(`/* sends no ${name}`);
  }
  if (!everyFile.some(([name, value]) => name.toLowerCase() === 'referrer-policy' && value === 'no-referrer')) {
    problems.push('/* sends no "Referrer-Policy: no-referrer": a link out would tell the page it came from');
  }
  for (const page of PAGE) {
    const directives =
      headersFor(rules, page)
        .get('Cache-Control')
        ?.split(/\s*,\s*/) ?? [];
    if (!directives.includes('no-transform')) problems.push(`${page}: Cache-Control has no no-transform: Cloudflare may add its own script to the page`);
  }
  for (const rule of rules) {
    for (const [name, value] of rule.headers) {
      const lower = name.toLowerCase();
      const found = !KNOWN_HEADERS.includes(lower)
        ? [`${name} is a header the policy doesn't know`]
        : lower === 'content-security-policy'
          ? cspProblems(value)
          : lower === 'permissions-policy'
            ? permissionsProblems(value, rule.path === '/*')
            : lower === 'referrer-policy'
              ? value
                  .split(',')
                  .map((token) => token.trim())
                  .filter((token) => token !== 'no-referrer')
                  .map((token) => `Referrer-Policy ${token}: a browser takes the last one, and a link out would tell the page it came from`)
              : [];
      problems.push(...found.map((problem) => `${rule.path}: ${problem}`));
    }
  }
  return problems;
}

/** A manifest's document, or undefined when it doesn't parse. */
function parsed(xml: string): Document | undefined {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  return doc.getElementsByTagName('parsererror').length > 0 ? undefined : doc;
}

/**
 * The permissions a manifest asks for. `tools:node="remove"` strips a library's permission from the merged manifest, so it asks for
 * nothing (scripts/coord/androidGate.ts's usesPermissions reads the merged manifest alike).
 */
function permissionProblems(doc: Document): string[] {
  return [...doc.getElementsByTagName('*')]
    .filter((element) => element.tagName.startsWith('uses-permission') && element.getAttribute('tools:node') !== 'remove')
    .map((element) => `<${element.tagName}> asks for ${element.getAttribute('android:name')}: the app asks for no permission, not even INTERNET`);
}

/** Names that only the main manifest may set: another source set's manifest merged over it would change them. */
const MAIN_ONLY = ['android:allowBackup', 'android.webkit.WebView.MetricsOptOut', 'android.webkit.WebView.EnableSafeBrowsing', 'EmojiCompatInitializer'];

/** What another source set's manifest (debug, release, test…) loosens: a permission, or an override of the main manifest's settings. */
function otherManifestProblems(xml: string): string[] {
  const doc = parsed(xml);
  if (doc === undefined) return ["the manifest doesn't parse"];
  return [...permissionProblems(doc), ...MAIN_ONLY.filter((name) => xml.includes(name)).map((name) => `it sets ${name}, which only the main manifest may`)];
}

/** What an AndroidManifest.xml loosens: a permission, a backup to Google, the WebView reporting to Google, AndroidX's font request. */
function manifestProblems(xml: string): string[] {
  const doc = parsed(xml);
  if (doc === undefined) return ["the manifest doesn't parse"];
  const problems = permissionProblems(doc);
  const application = doc.querySelector('manifest > application');
  if (application?.getAttribute('android:allowBackup') !== 'false') problems.push('allowBackup isn\'t "false": Android would back the app up to Google');
  const metaData = (element: Element | null | undefined, name: string) =>
    [...(element?.children ?? [])].find((child) => child.tagName === 'meta-data' && child.getAttribute('android:name') === name);
  for (const [name, value] of [
    ['android.webkit.WebView.MetricsOptOut', 'true'],
    ['android.webkit.WebView.EnableSafeBrowsing', 'false'],
  ] as const) {
    if (metaData(application, name)?.getAttribute('android:value') !== value) problems.push(`the application's ${name} meta-data isn't "${value}"`);
  }
  const startup = [...(application?.children ?? [])].find(
    (child) => child.tagName === 'provider' && child.getAttribute('android:name') === 'androidx.startup.InitializationProvider',
  );
  if (metaData(startup, 'androidx.emoji2.text.EmojiCompatInitializer')?.getAttribute('tools:node') !== 'remove') {
    problems.push("EmojiCompatInitializer isn't removed: AndroidX would ask Google Play services for a font at each start");
  }
  return problems;
}

describe('the no-egress rule', () => {
  it('keeps the site to its own files (public/_headers)', () => {
    expect(headersProblems(HEADERS), `public/_headers: ${OWNER}`).toEqual([]);
  });

  it('asks Android for nothing (android/app/src/main/AndroidManifest.xml)', () => {
    expect(manifestProblems(MANIFEST), `AndroidManifest.xml: ${OWNER}`).toEqual([]);
  });

  it("leaves the main manifest's settings to it in every other source set (android/app/src/*/AndroidManifest.xml)", () => {
    expect(SOURCE_SETS).toContain('main');
    for (const set of SOURCE_SETS.filter((each) => each !== 'main')) {
      expect(otherManifestProblems(read(`android/app/src/${set}/AndroidManifest.xml`)), `src/${set}/AndroidManifest.xml: ${OWNER}`).toEqual([]);
    }
  });

  it("allows the built app only androidx's own permission, which no other app can hold (android/permissions.allow.json)", () => {
    // DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION: androidx.core's signature permission that keeps the app's receivers to itself.
    expect(JSON.parse(read('android/permissions.allow.json')), `android/permissions.allow.json: ${OWNER}`).toEqual([
      '{appId}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
    ]);
  });
});

/** A copy of `text` with one change, which must find its target. */
function loosened(text: string, from: string | RegExp, to: string): string {
  const changed = text.replace(from, to);
  expect(changed, `${String(from)} is no longer in the file: update this case`).not.toBe(text);
  return changed;
}

describe('a loosened copy fails', () => {
  it.each([
    [
      'a CDN in connect-src',
      "connect-src 'self'",
      "connect-src 'self' https://tiles.example.com",
      "/*: connect-src lists https://tiles.example.com, which isn't the site's own",
    ],
    ['any https: font', "font-src 'self'", "font-src 'self' https:", "/*: font-src lists https:, which isn't the site's own"],
    [
      'eval for styles',
      "style-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "/*: style-src lists 'unsafe-eval', which isn't the site's own",
    ],
    ['inline scripts', "script-src 'self'", "script-src 'self' 'unsafe-inline'", `/*: script-src is "'self' 'unsafe-inline'", not 'self'`],
    ['inline images', "img-src 'self'", "img-src 'self' 'unsafe-inline'", "/*: img-src lists 'unsafe-inline', which isn't the site's own"],
    ['a blob worker', "worker-src 'self'", "worker-src 'self' blob:", `/*: worker-src is "'self' blob:", not 'self'`],
    ['no worker-src', "worker-src 'self'; ", '', "/*: worker-src is missing, not 'self'"],
    ['a fallback', "default-src 'none'", "default-src 'self'", `/*: default-src is "'self'", not 'none'`],
    ['no base-uri', "; base-uri 'none'", '', "/*: base-uri is missing, not 'none'"],
    ['a form target', "form-action 'none'", 'form-action https://forms.example.com', '/*: form-action is "https://forms.example.com", not \'none\''],
    ['framing by any page', "frame-ancestors 'none'", 'frame-ancestors *', '/*: frame-ancestors is "*", not \'none\''],
    [
      'a report sent away',
      "manifest-src 'self'",
      "manifest-src 'self'; report-uri https://csp.example.com",
      "/*: report-uri sends the browser's reports to https://csp.example.com",
    ],
    ['a report sent to the site', "manifest-src 'self'", "manifest-src 'self'; report-to csp", "/*: report-to sends the browser's reports to csp"],
  ])('the CSP with %s', (_, from, to, problem) => {
    expect(headersProblems(loosened(HEADERS, from, to))).toContain(problem);
  });

  it('the CSP sent only for some files', () => {
    expect(headersProblems(loosened(HEADERS, 'Content-Security-Policy:', 'X-Was-CSP:'))).toContain('/* sends no Content-Security-Policy');
  });

  it.each(PAGE)('a page the host may write into: %s', (page) => {
    const problems = headersProblems(loosened(HEADERS, `\n${page}\n  Cache-Control: no-cache, no-transform`, `\n${page}\n  Cache-Control: no-cache`));
    expect(problems).toEqual([`${page}: Cache-Control has no no-transform: Cloudflare may add its own script to the page`]);
  });

  it('a looser CSP added for one file is read as a policy of its own', () => {
    const problems = headersProblems(loosened(HEADERS, '/sw.js\n', '/sw.js\n  Content-Security-Policy: default-src *\n'));
    expect(problems).toContain('/sw.js: default-src is "*", not \'none\'');
  });

  it.each([
    ['the microphone given', 'microphone=()', 'microphone=(self)', '/*: Permissions-Policy gives microphone=(self)'],
    ['the camera no longer denied', 'camera=(), ', '', "/*: Permissions-Policy doesn't deny camera"],
    ['the location no longer denied', ', geolocation=()', '', "/*: Permissions-Policy doesn't deny geolocation"],
    ['no Permissions-Policy', 'Permissions-Policy:', 'X-Was-Permissions-Policy:', '/* sends no Permissions-Policy'],
    [
      'the location given again for one file',
      '/index.html\n',
      '/index.html\n  Permissions-Policy: geolocation=*\n',
      '/index.html: Permissions-Policy gives geolocation=*',
    ],
    ['a referrer sent', 'no-referrer', 'origin', '/* sends no "Referrer-Policy: no-referrer": a link out would tell the page it came from'],
    [
      'a referrer sent for one file',
      '/index.html\n',
      '/index.html\n  Referrer-Policy: unsafe-url\n',
      '/index.html: Referrer-Policy unsafe-url: a browser takes the last one, and a link out would tell the page it came from',
    ],
    [
      'a report-only CSP',
      'Permissions-Policy:',
      "Content-Security-Policy-Report-Only: default-src 'none'; report-uri https://csp.example.com\n  Permissions-Policy:",
      "/*: Content-Security-Policy-Report-Only is a header the policy doesn't know",
    ],
    [
      'a reporting endpoint',
      '/sw.js\n',
      '/sw.js\n  Reporting-Endpoints: main="https://reports.example.com"\n',
      "/sw.js: Reporting-Endpoints is a header the policy doesn't know",
    ],
    [
      'a report group',
      '/sw.js\n',
      '/sw.js\n  Report-To: {"group":"a","endpoints":[{"url":"https://r.example.com"}]}\n',
      "/sw.js: Report-To is a header the policy doesn't know",
    ],
    ['network error logging', '/sw.js\n', '/sw.js\n  NEL: {"report_to":"a","max_age":86400}\n', "/sw.js: NEL is a header the policy doesn't know"],
    [
      'a preconnect',
      '/index.html\n',
      '/index.html\n  Link: <https://fonts.example.com>; rel=preconnect\n',
      "/index.html: Link is a header the policy doesn't know",
    ],
  ])('the headers with %s', (_, from, to, problem) => {
    expect(headersProblems(loosened(HEADERS, from, to))).toContain(problem);
  });

  it.each([
    [
      'INTERNET asked for',
      '<queries>',
      '<uses-permission android:name="android.permission.INTERNET" />\n    <queries>',
      '<uses-permission> asks for android.permission.INTERNET: the app asks for no permission, not even INTERNET',
    ],
    [
      'a permission from API 23',
      '<queries>',
      '<uses-permission-sdk-23 android:name="android.permission.ACCESS_NETWORK_STATE" />\n    <queries>',
      '<uses-permission-sdk-23> asks for android.permission.ACCESS_NETWORK_STATE: the app asks for no permission, not even INTERNET',
    ],
    ['a backup to Google', 'android:allowBackup="false"', 'android:allowBackup="true"', 'allowBackup isn\'t "false": Android would back the app up to Google'],
    ['no word on backup', 'android:allowBackup="false"', '', 'allowBackup isn\'t "false": Android would back the app up to Google'],
    [
      'the WebView reporting usage',
      /(MetricsOptOut"\s+android:value=)"true"/,
      '$1"false"',
      'the application\'s android.webkit.WebView.MetricsOptOut meta-data isn\'t "true"',
    ],
    [
      'Safe Browsing on',
      /(EnableSafeBrowsing"\s+android:value=)"false"/,
      '$1"true"',
      'the application\'s android.webkit.WebView.EnableSafeBrowsing meta-data isn\'t "false"',
    ],
    [
      'the emoji font asked for',
      /(EmojiCompatInitializer"\s+tools:node=)"remove"/,
      '$1"merge"',
      "EmojiCompatInitializer isn't removed: AndroidX would ask Google Play services for a font at each start",
    ],
    ['a manifest that no longer parses', '</manifest>', '', "the manifest doesn't parse"],
  ])('the manifest with %s', (_, from, to, problem) => {
    expect(manifestProblems(loosened(MANIFEST, from, to))).toContain(problem);
  });

  it('the CSP with a directive that only narrows passes', () => {
    expect(headersProblems(loosened(HEADERS, "base-uri 'none'", "base-uri 'none'; upgrade-insecure-requests; require-trusted-types-for 'script'"))).toEqual([]);
  });

  it("the manifest stripping a library's permission passes", () => {
    const removed = '<uses-permission android:name="android.permission.INTERNET" tools:node="remove" />\n    <queries>';
    expect(manifestProblems(loosened(MANIFEST, '<queries>', removed))).toEqual([]);
  });

  it.each([
    [
      'a permission',
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n  <uses-permission android:name="android.permission.CAMERA" />\n</manifest>',
      '<uses-permission> asks for android.permission.CAMERA: the app asks for no permission, not even INTERNET',
    ],
    [
      'a backup to Google',
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">\n  <application android:allowBackup="true" tools:replace="android:allowBackup" />\n</manifest>',
      'it sets android:allowBackup, which only the main manifest may',
    ],
    [
      'Safe Browsing on',
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n  <application>\n    <meta-data android:name="android.webkit.WebView.EnableSafeBrowsing" android:value="true" />\n  </application>\n</manifest>',
      'it sets android.webkit.WebView.EnableSafeBrowsing, which only the main manifest may',
    ],
    ['a manifest that no longer parses', '<manifest>', "the manifest doesn't parse"],
  ])('a release or debug manifest with %s', (_, xml, problem) => {
    expect(otherManifestProblems(xml)).toContain(problem);
  });

  it('a release or debug manifest that strips a permission passes', () => {
    const xml =
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">\n  <uses-permission android:name="android.permission.INTERNET" tools:node="remove" />\n</manifest>';
    expect(otherManifestProblems(xml)).toEqual([]);
  });

  it('the manifest with a permission in a comment only passes', () => {
    expect(manifestProblems(loosened(MANIFEST, '<queries>', '<!-- <uses-permission android:name="android.permission.INTERNET" /> -->\n    <queries>'))).toEqual(
      [],
    );
  });
});

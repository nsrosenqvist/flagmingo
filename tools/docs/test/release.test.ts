import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SITE_HEADERS } from '../../../apps/api/src/siteHeaders.ts';
import { headerRules, headersFor } from '../../../apps/web/vite.siteHeaders.ts';
import { buildProblems, digestOf, filesOf } from '../../../scripts/release/build.ts';
import { errorCommand, runNumber } from '../../../scripts/release/actions.ts';
import { before, credentialProblems, replaceVersion, runProblems, treeProblems } from '../../../scripts/release/ci.ts';
import { changesSince, dayOf, lastRelease, releaseMessage, releaseTag, runOf, subjectsSince, timeOf } from '../../../scripts/release/history.ts';
import { addTree, checkoutProblems, deploy, endOf, lock, removeTree, replaces } from '../../../scripts/release/release.ts';
import {
  checkedBuild,
  isAccountId,
  lastingProblems,
  Refusal,
  stepEnvironment,
  uploadedFolder,
  wranglerIn,
  type Wrangler,
} from '../../../scripts/release/site.ts';
import { NO_SUCH_FILES, NO_SUCH_PAGE, repository, smokeProblems } from '../../../scripts/release/smoke.ts';
import {
  deployment,
  hostnameProblem,
  liveVersions,
  overtaken,
  ownership,
  releasedVersions,
  resolvedConfig,
  targetProblems,
  TRIGGERS_QUESTION,
  uploadedVersion,
  versionBefore,
  versionMessage,
  type ResolvedConfig,
} from '../../../scripts/release/target.ts';

/**
 * scripts/release: what a release refuses, and what the smoke check finds. The upload itself is wrangler's; here nothing reaches
 * Cloudflare.
 */

const HEADERS = readFileSync(join(repository, 'apps/web/public/_headers'), 'utf8');
const PAGE = '<!doctype html>\n<html><head><script type="module" src="/assets/index-a1.js"></script></head><body></body></html>\n';

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'flags-release-'));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

function write(files: Readonly<Record<string, string>>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
}
const BUILD = {
  'index.html': PAGE,
  'sw.js': 'self.skipWaiting();',
  'manifest.webmanifest': '{"name":"Flagmingo"}',
  'assets/index-a1.js': 'start();',
  'robots.txt': 'User-agent: *\nAllow: /\n',
  'sitemap.xml': '<?xml version="1.0" encoding="UTF-8"?>\n<urlset/>\n',
  'og.jpg': 'JPEG',
  _headers: HEADERS,
  _redirects: '/og.png /og.jpg 301\n',
};

describe('where a release may go', () => {
  const production = resolvedConfig(repository);

  it("is Flagmingo's own Worker and hostname, as wrangler resolves the config", () => {
    expect(targetProblems(production)).toEqual([]);
  });

  it('is not the local config, nor an environment that does not exist', () => {
    expect(targetProblems(resolvedConfig(repository, ''))).toContain('name is "flags-dev", not "flagmingo"');
    expect(() => resolvedConfig(repository, 'staging')).toThrow('No environment found in configuration with name "staging"');
  });

  it.each<[string, ResolvedConfig, string]>([
    ['another Worker', { name: 'something-else' }, 'name is "something-else", not "flagmingo"'],
    ['another hostname too', { routes: [{ pattern: 'flagmingo.app', custom_domain: true }, 'example.com/*'] }, 'routes is '],
    ['a route instead of the custom domain', { routes: ['flagmingo.app/*'] }, 'routes is '],
    ['a workers.dev address', { workers_dev: true }, 'workers_dev is true, not false'],
    ['request logs', { observability: { enabled: true } }, 'observability is '],
    ['the game behind the Worker', { assets: { run_worker_first: true, not_found_handling: 'none' } }, 'assets.run_worker_first is not only "/api/*"'],
    [
      'the page in place of a missing script',
      { assets: { run_worker_first: ['/api/*'], not_found_handling: 'single-page-application' } },
      'assets.not_found_handling is not "none"',
    ],
    ['an account id in the repository', { account_id: 'abc' }, 'it names an account'],
    ['a database', { d1_databases: [{ binding: 'DB' }] }, "it asks for d1_databases, which this release doesn't know"],
    ['a container', { containers: [{ class_name: 'Engine' }] }, "it asks for containers, which this release doesn't know"],
    ['a queue', { queues: { producers: [{ queue: 'q' }], consumers: [] } }, "it asks for queues, which this release doesn't know"],
    ['a cron', { triggers: { crons: ['* * * * *'] } }, "it asks for triggers, which this release doesn't know"],
  ])('is not %s', (_, change, problem) => {
    const problems = targetProblems({ ...production, ...change });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(problem);
  });
});

describe('the Worker of that name in the account', () => {
  const listed = (message: string) => ({ status: 0, stdout: JSON.stringify([{ annotations: { 'workers/message': message } }]), stderr: '' });
  const missing = { status: 1, stdout: '', stderr: 'This Worker does not exist on your account. [code: 10007]' };

  it('is ours once a release made it, and new before the first', () => {
    expect(ownership(listed('Flagmingo release 28341cb'), true)).toEqual({ kind: 'ours' });
    // A first release that got the Worker up but not its hostname is ours too, with no tag yet.
    expect(ownership(listed('Flagmingo release 28341cb'), false)).toEqual({ kind: 'ours' });
    expect(ownership(missing, false)).toEqual({ kind: 'new' });
    // Cloudflare's other code for the same.
    expect(ownership({ ...missing, stderr: 'Worker not found. [code: 10090]' }, false)).toEqual({ kind: 'new' });
  });

  it.each([
    ['no release made it', listed('something else'), false, 'that no release made'],
    ['another account is named', missing, true, 'is CLOUDFLARE_ACCOUNT_ID another account?'],
    ['wrangler is not logged in', { status: 1, stdout: '', stderr: 'You are not authenticated.' }, false, 'You are not authenticated.'],
    ['the answer is not JSON', { status: 0, stdout: 'hello', stderr: '' }, true, "couldn't read"],
  ])('stops the release when %s', (_, answer, hasReleased, why) => {
    expect(ownership(answer, hasReleased)).toEqual({ kind: 'refuse', why: expect.stringContaining(why) });
  });
});

describe('the hostname where no release is tagged', () => {
  it('is free when it leads nowhere', () => {
    expect(hostnameProblem('new', [], false)).toBeUndefined();
    expect(hostnameProblem('ours', [], false)).toBeUndefined();
  });

  it('is ours when our Worker holds it', () => {
    expect(hostnameProblem('ours', ['192.0.2.1'], true)).toBeUndefined();
  });

  it.each([
    ['another site answers, and there is no Worker yet', 'new', false, 'no release put it there'],
    ['a site that looks like ours answers, and there is no Worker yet', 'new', true, 'no release put it there'],
    ['something else holds it, and our Worker is there', 'ours', false, "neither the site there nor Cloudflare says that it is our Worker's"],
  ] as const)('stops the release before wrangler asks, when %s', (_, owner, isOurs, why) => {
    expect(hostnameProblem(owner, ['192.0.2.1'], isOurs)).toBe(
      `flagmingo.app already leads somewhere (192.0.2.1), and ${why}: find out what holds it, and remove that first`,
    );
  });
});

describe('what a release by hand replaces', () => {
  const HELD = 'No changes detected to routes, custom domains, cron schedules, workers.dev, or Preview URLs.\n--dry-run: exiting now.\n';
  const NOT_HELD = 'Trigger changes (remote → local):\n {\n   custom_domains: [\n+    {\n+      pattern: "flagmingo.app"\n';
  /** Wrangler, where the Worker's one version has this message (undefined: there is no Worker), and Cloudflare says this of its hostname. */
  function account(message: string | undefined, triggers = NOT_HELD) {
    const asked: string[] = [];
    const wrangler: Wrangler = (args) => {
      asked.push(args.slice(0, 2).join(' '));
      const says = (stdout: string, status = 0, stderr = '') => ({ pid: 1, output: [], stdout, stderr, status, signal: null });
      if (args[0] === 'versions')
        return message === undefined ? says('', 1, 'not here [code: 10007]') : says(JSON.stringify([{ annotations: { 'workers/message': message } }]));
      if (args[0] === 'deployments') return says('{"versions":[{"version_id":"v1"}]}');
      return args.includes('--dry-run') ? says(triggers) : says('', 1);
    };
    return { wrangler, asked };
  }
  const look = (addresses: string[], isOurSite: boolean) => ({ addressesOf: () => Promise.resolve(addresses), isOurSite: () => Promise.resolve(isOurSite) });
  const DOWN = look(['192.0.2.1'], false);
  const OURS = versionMessage('a'.repeat(40));

  it('is our Worker’s version by its message, with no tag here and the site down', async () => {
    expect(await replaces(account(OURS, HELD).wrangler, folder, undefined, DOWN)).toEqual({ kind: 'version', version: 'v1' });
    expect(await replaces(account(versionMessage('a'.repeat(40), 7), HELD).wrangler, folder, undefined, DOWN)).toEqual({ kind: 'version', version: 'v1' });
    expect(await replaces(account(OURS).wrangler, folder, undefined, look(['192.0.2.1'], true))).toEqual({ kind: 'version', version: 'v1' });
  });

  it('asks nobody about the hostname where a release is tagged', async () => {
    const { wrangler, asked } = account(OURS);
    expect(await replaces(wrangler, folder, 'web-20261225-1430-aaaaaaa', DOWN)).toEqual({ kind: 'version', version: 'v1' });
    expect(asked).toEqual(['versions list', 'deployments status']);
  });

  it('is nothing before the first release', async () => {
    expect(await replaces(account(undefined).wrangler, folder, undefined, look([], false))).toEqual({ kind: 'nothing' });
  });

  it.each([
    ['a Worker that no release made', account('something else', HELD), DOWN, 'that no release made'],
    ['a hostname our Worker doesn’t hold', account(OURS), DOWN, 'already leads somewhere'],
    ['a hostname Cloudflare says nothing of', account(OURS, ''), DOWN, 'already leads somewhere'],
    ['a hostname in use before there is a Worker', account(undefined, HELD), look(['192.0.2.1'], true), 'no release put it there'],
  ])('is never %s', async (_, { wrangler }, looked, why) => {
    await expect(replaces(wrangler, folder, undefined, looked)).rejects.toThrow(why);
  });

  it('is asked of Cloudflare before anything is built, with a command of wrangler’s that only reads', async () => {
    // A fresh worktree: the config and wrangler, and no build.
    const api = join(folder, 'apps/api');
    write({ 'apps/api/wrangler.jsonc': readFileSync(join(repository, 'apps/api/wrangler.jsonc'), 'utf8'), 'apps/api/package.json': '{}' });
    symlinkSync(join(repository, 'apps/api/node_modules'), join(api, 'node_modules'));
    const dist = uploadedFolder(folder);
    expect(dist).toBe(join(folder, 'apps/web/dist'));
    // Cloudflare's stand-in, a process of its own since wrangler is waited for here. Under /held our Worker has the hostname, else nothing has.
    write({
      'cloudflare.mjs': `import { createServer } from 'node:http';
        const off = { enabled: false, previews_enabled: false };
        const domain = { hostname: 'flagmingo.app', zone_id: 'z', zone_name: 'flagmingo.app', service: 'flagmingo', enabled: true, previews_enabled: false };
        createServer(({ method, url }, response) => {
          console.log(method);
          const { pathname } = new URL(url, 'http://localhost');
          const held = pathname.startsWith('/held/') ? [domain] : [];
          const result = pathname.endsWith('/domains/records') ? held : pathname.endsWith('/schedules') ? { schedules: [] } : { ...off, subdomain: off };
          const pages = { page: 1, per_page: 20, count: held.length, total_count: held.length, total_pages: 1 };
          response.setHeader('content-type', 'application/json');
          response.end(JSON.stringify({ success: true, errors: [], messages: [], result, result_info: pages }));
        }).listen(0, '127.0.0.1', function () { console.log(this.address().port); });`,
    });
    const cloudflare = spawn(process.execPath, [join(folder, 'cloudflare.mjs')], { stdio: ['ignore', 'pipe', 'inherit'] });
    let said = '';
    cloudflare.stdout.on('data', (part: Buffer) => (said += part.toString('utf8')));
    await once(cloudflare.stdout, 'data');
    const port = said.trim();
    const answering = (how: 'held' | 'free'): Wrangler => {
      const { wrangler } = account(OURS);
      const env = {
        PATH: process.env['PATH'],
        HOME: folder,
        WRANGLER_SEND_METRICS: 'false',
        CLOUDFLARE_API_BASE_URL: `http://127.0.0.1:${port}/${how}`,
        CLOUDFLARE_API_TOKEN: 'made-up',
        CLOUDFLARE_ACCOUNT_ID: '0'.repeat(32),
      };
      const command = ['--config', 'wrangler.jsonc', '--env', 'production'];
      return (args, options) =>
        args[0] === 'triggers'
          ? spawnSync(join(api, 'node_modules/.bin/wrangler'), [...args, ...command], { cwd: api, env, encoding: 'utf8' })
          : wrangler(args, options);
    };
    try {
      expect(existsSync(dist)).toBe(false);
      expect(await replaces(answering('held'), dist, undefined, DOWN)).toEqual({ kind: 'version', version: 'v1' });
      const free = answering('free');
      const answer = free(TRIGGERS_QUESTION, { shown: false });
      expect(answer.status).toBe(0);
      expect(answer.stdout).toContain('flagmingo.app');
      // The same question gets the answer wrangler just gave: starting it is what takes this test its seconds.
      const answered: Wrangler = (args, options) => (args === TRIGGERS_QUESTION ? answer : free(args, options));
      await expect(replaces(answered, dist, undefined, DOWN)).rejects.toThrow('already leads somewhere');
    } finally {
      const gone = once(cloudflare, 'close');
      cloudflare.kill();
      await gone;
    }
    const [, ...methods] = said.trim().split('\n');
    expect(new Set(methods)).toEqual(new Set(['GET']));
  }, 60_000);
});

describe('what wrangler did', () => {
  const session = '{"type":"wrangler-session"}\n';
  const record = (entry: object) => `${session}${JSON.stringify({ type: 'deploy', worker_name: 'flagmingo', ...entry })}\n`;
  const DECLINED = record({ version_id: null });
  const DONE = record({ version_id: 'v2', targets: ['flagmingo.app (custom domain)'] });

  it('is a release with a version, our Worker and the hostname', () => {
    expect(deployment(DONE)).toEqual({ kind: 'deployed', version: 'v2' });
  });

  it('is nothing with a version of null, as when it is told not to continue', () => {
    expect(deployment(DECLINED)).toEqual({ kind: 'declined' });
  });

  it.each([
    ['is empty', ''],
    ['has no deployment, as when it is told not to replace a split one', session],
    ['isn’t JSON', `${session}deployed!\n`],
    ['is JSON of another shape', '[]\n1\n'],
    ['calls the deployment something else', DONE.replace('"deploy"', '"deployment"')],
    ['calls the version something else', DONE.replace('version_id', 'versionId')],
    ['calls the Worker something else', DONE.replace('worker_name', 'name')],
    ['calls the addresses something else', DONE.replace('targets', 'routes')],
    ['has a version that isn’t a name', record({ version_id: 2, targets: ['flagmingo.app (custom domain)'] })],
  ])('is unknown, never a no, when the record %s', (_, text) => {
    expect(deployment(text)).toEqual({ kind: 'unknown' });
  });

  it.each([
    ['no address', { version_id: 'v2', targets: [] }, 'the Worker flagmingo, version v2, to no address'],
    ['another address', { version_id: 'v2', targets: ['flagmingo.app.example.com'] }, 'version v2, to flagmingo.app.example.com'],
    ['another address too', { version_id: 'v2', targets: ['flagmingo.app (custom domain)', 'example.com/*'] }, 'example.com/*'],
    ['another Worker', { version_id: 'v2', worker_name: 'other', targets: ['flagmingo.app (custom domain)'] }, 'the Worker other'],
  ])('went elsewhere with %s', (_, entry, why) => {
    expect(deployment(record(entry))).toEqual({ kind: 'elsewhere', why: expect.stringContaining(why) });
  });

  /** A stand-in for wrangler in the release's tree: it writes `text` as its record and ends with `status`. */
  function standIn(text: string, status = 0): void {
    write({ 'record.ndjson': text, 'apps/api/node_modules/.bin/wrangler': `#!/bin/sh\ncp ../../record.ndjson "$WRANGLER_OUTPUT_FILE_PATH"\nexit ${status}\n` });
    chmodSync(join(folder, 'apps/api/node_modules/.bin/wrangler'), 0o755);
  }

  it('is read from the record wrangler writes, a version of null included', () => {
    standIn(DECLINED);
    expect(deploy(wranglerIn(folder), folder, '28341cb')).toEqual({ kind: 'declined' });
    standIn(DONE);
    expect(deploy(wranglerIn(folder), folder, '28341cb')).toEqual({ kind: 'deployed', version: 'v2' });
  });

  it('is unknown when wrangler fails, whatever its record says', () => {
    for (const text of [DONE, DECLINED]) {
      standIn(text, 1);
      expect(deploy(wranglerIn(folder), folder, '28341cb')).toEqual({ kind: 'unknown' });
    }
  });

  it('names the version to roll back to only when wrangler does', () => {
    expect(liveVersions('{"versions":[{"version_id":"v1","percentage":100}]}')).toEqual(['v1']);
    expect(liveVersions('{"versions":[{"version_id":"v1"},{"version_id":"v2"}]}')).toEqual(['v1', 'v2']);
    for (const answer of ['{"versions":[]}', '{}', 'hello', 'null']) expect(liveVersions(answer)).toEqual([]);
  });
});

describe('a release in the workflow', () => {
  const run = { GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', DEPLOY_ENABLED: 'true' };

  it('is one a person started on main, with releases switched on', () => {
    expect(runProblems(run)).toEqual([]);
  });

  it.each([
    ['outside GitHub', { GITHUB_ACTIONS: undefined }, "this isn't GitHub Actions"],
    ['by a push', { GITHUB_EVENT_NAME: 'push' }, 'the run was started by push, not by hand'],
    ['by a pull request', { GITHUB_EVENT_NAME: 'pull_request' }, 'the run was started by pull_request, not by hand'],
    ['on another branch', { GITHUB_REF: 'refs/heads/other' }, 'the run is on refs/heads/other, not main'],
    ['on a pull request’s merge', { GITHUB_REF: 'refs/pull/1/merge' }, 'the run is on refs/pull/1/merge, not main'],
    ['before the owner switches releases on', { DEPLOY_ENABLED: undefined }, 'the repository variable DEPLOY_ENABLED is not "true"'],
  ])('is refused %s', (_, change, problem) => {
    expect(runProblems({ ...run, ...change })).toEqual([expect.stringContaining(problem)]);
  });

  it('is of the commit that was picked, with nothing changed', () => {
    expect(treeProblems('a1', 'a1', '')).toEqual([]);
    expect(treeProblems('a1', 'b2', '')).toEqual(["the checkout is at a1, not the release's commit b2"]);
    expect(treeProblems('a1', '', ' M a.txt')).toEqual([expect.stringContaining('the checkout is at a1'), "the tree isn't clean:\n M a.txt"]);
  });

  it('needs the account and the token, and never says the token', () => {
    const account = '0123456789abcdef0123456789abcdef';
    expect(credentialProblems({ CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: 'hidden' })).toEqual([]);
    expect(credentialProblems({ CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: '' })).toEqual([
      expect.stringContaining('CLOUDFLARE_API_TOKEN is missing'),
    ]);
    expect(credentialProblems({ CLOUDFLARE_ACCOUNT_ID: 'mine', CLOUDFLARE_API_TOKEN: 'hidden' }).join()).not.toContain('hidden');
    expect(credentialProblems({})).toHaveLength(2);
    for (const id of [undefined, '', account.slice(1), account.toUpperCase()]) expect(isAccountId(id)).toBe(false);
  });

  const A = 'a'.repeat(40);
  const B = 'b'.repeat(40);
  const at = (minute: number) => `2026-12-25T17:${String(minute).padStart(2, '0')}:00.123456Z`;
  const version = (id: string, message: string, minute: number) => ({ id, metadata: { created_on: at(minute) }, annotations: { 'workers/message': message } });
  const list = (...versions: object[]) => JSON.stringify(versions);
  const OURS = list(version('v1', versionMessage(A, 3), 10));
  const live = (...versions: string[]) => JSON.stringify({ versions: versions.map((version_id) => ({ version_id })) });
  const UPLOADED = JSON.stringify({ type: 'version-upload', worker_name: 'flagmingo', version_id: 'v2' });

  /** A stand-in for wrangler in the workflow's tree: what each of its commands prints and ends with. Every call is kept, one a line. */
  function standIn(commands: Readonly<Record<string, { says?: string; status?: number }>>): void {
    const cases = Object.entries(commands).map(([command, { says = '', status = 0 }]) => `"${command}") cat <<'END'\n${says}\nEND\nexit ${status};;`);
    write({
      'record.ndjson': UPLOADED,
      'apps/api/node_modules/.bin/wrangler': `#!/bin/sh
echo "$*" >> ../../calls
[ "$1 $2" = "versions upload" ] && cp ../../record.ndjson "$WRANGLER_OUTPUT_FILE_PATH"
case "$1 $2" in\n${cases.join('\n')}\n*) exit 1;;\nesac\n`,
    });
    chmodSync(join(folder, 'apps/api/node_modules/.bin/wrangler'), 0o755);
  }
  const wrangler = () => wranglerIn(folder, { isCi: true });

  /** Run 7, which picked the commit B at 17:20. */
  const run7 = { commit: B, run: 7, pickedAt: Date.parse(at(20)) };
  const asked = (versions: string, ...serves: string[]) => {
    standIn({ 'versions list': { says: versions }, 'deployments status': { says: live(...serves) } });
    return () => before(wrangler(), run7);
  };

  it('replaces the version that is live, of a Worker that is ours', () => {
    expect(asked(OURS, 'v1')()).toEqual({ live: 'v1', isThis: false, rollback: 'v1' });
  });

  it('follows a release by hand, which has no run', () => {
    expect(asked(list(version('v1', versionMessage(A), 10)), 'v1')()).toEqual({ live: 'v1', isThis: false, rollback: 'v1' });
  });

  it('uploads nothing when its commit is live already, and still knows what to roll back to', () => {
    const again = list(version('v1', versionMessage(A), 10), version('v2', versionMessage(B, 7), 30), version('v3', versionMessage(B, 7), 40));
    expect(asked(again, 'v3')()).toEqual({ live: 'v3', isThis: true, rollback: 'v1' });
    expect(asked(list(version('v1', versionMessage(B), 10)), 'v1')()).toEqual({ live: 'v1', isThis: true, rollback: undefined });
  });

  it('puts its commit live again after a person rolled back from it', () => {
    expect(asked(list(version('v1', versionMessage(A), 10), version('v2', versionMessage(B, 6), 15)), 'v1')()).toEqual({
      live: 'v1',
      isThis: false,
      rollback: 'v1',
    });
  });

  it('replaces a version of ours that is older than the ten Cloudflare lists', () => {
    expect(asked(OURS, 'v0')()).toEqual({ live: 'v0', isThis: false, rollback: 'v0' });
  });

  it('is refused when a later run or a person released something after it picked its commit', () => {
    expect(asked(list(version('v1', versionMessage(A, 8), 30)), 'v1')).toThrow('aaaaaaa was released by run 8 after this run (7) picked its commit');
    expect(asked(list(version('v1', versionMessage(A), 21)), 'v1')).toThrow('aaaaaaa was released by hand after this run (7) picked its commit');
    // Also when a person has rolled back since: what is live then isn't this old run's to replace.
    expect(asked(list(version('v1', versionMessage(A, 3), 10), version('v2', versionMessage(A, 8), 30)), 'v1')).toThrow('by run 8');
  });

  it.each([
    [
      'there is no Worker yet',
      { 'versions list': { says: 'not here [code: 10007]', status: 1 } },
      /has no Worker flagmingo yet\. The first release makes it, by hand/,
    ],
    ['the Worker is somebody else’s', { 'versions list': { says: '[{}]' } }, /that no release made/],
    ['the token may not see it', { 'versions list': { says: 'Authentication error [code: 10000]', status: 1 } }, /Authentication error/],
    ['two versions are live', { 'versions list': { says: OURS }, 'deployments status': { says: live('v1', 'v0') } }, /serves 2 versions at once/],
    ['nobody says what is live', { 'versions list': { says: OURS }, 'deployments status': { status: 1 } }, /couldn't tell which version/],
  ])('is refused when %s', (_, commands, why) => {
    standIn(commands);
    expect(() => before(wrangler(), run7)).toThrow(why);
  });

  it('reads the releases among the versions, the newest first, and leaves out what no release wrote', () => {
    const versions = list(version('v1', versionMessage(A), 10), version('v2', 'something else', 20), version('v3', versionMessage(B, 12), 30), { id: 'v4' });
    const released = releasedVersions(versions);
    expect(released).toEqual([
      { version: 'v3', commit: B, run: 12, at: Date.parse(at(30)) },
      { version: 'v1', commit: A, run: undefined, at: Date.parse(at(10)) },
    ]);
    expect(overtaken(released, { run: 12, pickedAt: Date.parse(at(20)) })).toBeUndefined();
    expect(versionBefore(released, released[0]!)).toBe('v1');
    expect(versionBefore(released, released[1]!)).toBeUndefined();
  });

  it('uploads a version and has the Worker serve it alone, without a word about hostnames', () => {
    standIn({ 'versions upload': {}, 'versions deploy': {}, 'deployments status': { says: live('v2') } });
    expect(replaceVersion(wrangler(), folder, { commit: '28341cbd', run: 7 })).toEqual({ kind: 'live', version: 'v2' });
    expect(readFileSync(join(folder, 'calls'), 'utf8').split('\n').slice(0, 2)).toEqual([
      'versions upload --strict --tag 28341cb --message Flagmingo release 28341cbd run 7 --config wrangler.jsonc --env production',
      'versions deploy v2@100% --yes --name flagmingo --message Flagmingo release 28341cbd run 7 --config wrangler.jsonc --env production',
    ]);
  });

  it('is not live when nothing was uploaded, and puts nothing live then', () => {
    standIn({ 'versions upload': { status: 1 } });
    expect(replaceVersion(wrangler(), folder, { commit: '28341cbd', run: 7 })).toMatchObject({ kind: 'not live' });
    expect(readFileSync(join(folder, 'calls'), 'utf8')).not.toContain('versions deploy');
  });

  it('is what Cloudflare says is live, whatever wrangler said', () => {
    standIn({ 'versions upload': {}, 'versions deploy': { status: 1 }, 'deployments status': { says: live('v2') } });
    expect(replaceVersion(wrangler(), folder, { commit: '28341cbd', run: 7 })).toEqual({ kind: 'live', version: 'v2' });
    standIn({ 'versions upload': {}, 'versions deploy': {}, 'deployments status': { says: live('v1') } });
    expect(replaceVersion(wrangler(), folder, { commit: '28341cbd', run: 7 })).toEqual({
      kind: 'not live',
      why: 'the version v2 is uploaded, but v1 is what the Worker serves',
    });
    standIn({ 'versions upload': {}, 'versions deploy': { status: 1 }, 'deployments status': { status: 1 } });
    expect(replaceVersion(wrangler(), folder, { commit: '28341cbd', run: 7 })).toMatchObject({ kind: 'unknown' });
  });

  it('knows its version from the record wrangler writes, of our Worker alone', () => {
    expect(uploadedVersion(`{"type":"wrangler-session"}\n${UPLOADED}\n`)).toBe('v2');
    for (const record of [
      '',
      'hello',
      UPLOADED.replace('"v2"', 'null'),
      UPLOADED.replace('flagmingo', 'other'),
      UPLOADED.replace('version-upload', 'deploy'),
    ]) {
      expect(uploadedVersion(record)).toBeUndefined();
    }
  });
});

describe('what the workflow tells GitHub', () => {
  it('is an error on one line, whatever its text', () => {
    expect(errorCommand('100% wrong:\n  this')).toBe('::error::100%25 wrong:%0A  this');
  });

  it("is the run's number", () => {
    expect(runNumber({ GITHUB_RUN_NUMBER: '7' })).toBe(7);
    for (const number of [undefined, '', '0', 'x']) expect(() => runNumber({ GITHUB_RUN_NUMBER: number })).toThrow('GITHUB_RUN_NUMBER is not a number');
  });
});

describe('what a failed step shows', () => {
  it('is the end of its log with the reason in it, however long the stack', () => {
    const stack = Array.from({ length: 30 }, (_, n) => `    at build (file:///a/${n}.js:1:2)`);
    expect(endOf(['✓ 2611 modules transformed.', 'Error: flagsSeed is in index.js', ...stack, '}', ''].join('\n'))).toBe(
      '✓ 2611 modules transformed.\nError: flagsSeed is in index.js\n}',
    );
  });

  it('is fifteen lines at most', () => {
    expect(endOf(Array.from({ length: 40 }, (_, n) => `line ${n}`).join('\n')).split('\n')).toHaveLength(15);
  });
});

describe('the environment of a step', () => {
  const shell = {
    PATH: '/bin',
    HOME: '/home/a',
    VITE_TEST_HOOKS: 'true',
    CI: 'true',
    CLOUDFLARE_ENV: 'staging',
    WRANGLER_CI_OVERRIDE_NAME: 'other',
    CLOUDFLARE_ACCOUNT_ID: 'id',
    CLOUDFLARE_API_TOKEN: 'token',
  };

  it('keeps the test hooks and the credentials out of the build', () => {
    expect(stepEnvironment(shell, 'build')).toEqual({ PATH: '/bin', HOME: '/home/a', WRANGLER_SEND_METRICS: 'false' });
  });

  it('gives wrangler the account, and nothing that changes its target or answers its questions with yes', () => {
    expect(Object.keys(stepEnvironment(shell, 'wrangler'))).toEqual(['PATH', 'HOME', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'WRANGLER_SEND_METRICS']);
  });
});

describe('the build', () => {
  it('is checked in the folder wrangler uploads', () => {
    expect(uploadedFolder(repository)).toBe(join(repository, 'apps/web/dist'));
    expect(buildProblems(join(folder, 'not-built'))).toContain('the build has no index.html');
  });

  it('has one digest, which any change to it changes', () => {
    write(BUILD);
    const checked = digestOf(folder);
    expect(digestOf(folder)).toBe(checked);
    write({ 'assets/index-a1.js': 'begin();' });
    const changed = digestOf(folder);
    expect(changed).not.toBe(checked);
    write({ 'assets/new.js': '' });
    expect(digestOf(folder)).not.toBe(changed);
  });

  it('passes when it is whole, small and without hooks', () => {
    write(BUILD);
    expect(buildProblems(folder)).toEqual([]);
  });

  it('fails on a test hook', () => {
    write({ ...BUILD, 'assets/map-b2.js': 'window.flagsMap = {}' });
    expect(buildProblems(folder)).toEqual(['assets/map-b2.js has a test hook in it']);
    expect(() => checkedBuild(folder)).toThrow("this build can't be released:\n  assets/map-b2.js has a test hook in it");
  });

  it('fails on a file over the limit', () => {
    write({ ...BUILD, 'assets/big.bin': 'x'.repeat(3 * 1024 * 1024) });
    expect(buildProblems(folder, filesOf(folder), { files: 10, fileBytes: 2 * 1024 * 1024 })).toEqual([
      'assets/big.bin is 3.00 MB: the free plan takes 2.00 MB a file',
    ]);
  });

  it('fails on too many files, and on one that is missing', () => {
    write(BUILD);
    expect(buildProblems(folder, filesOf(folder), { files: 4, fileBytes: 1e6 })).toEqual(['9 files: the free plan takes 4']);
    rmSync(join(folder, 'sw.js'));
    expect(buildProblems(folder)).toEqual(['the build has no sw.js']);
    rmSync(join(folder, 'robots.txt'));
    expect(buildProblems(folder)).toEqual(['the build has no sw.js', 'the build has no robots.txt']);
  });
});

describe('the checkout', () => {
  const git = (...args: string[]) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
    const identity = ['-c', 'user.name=a', '-c', 'user.email=a@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false'];
    const run = spawnSync('git', [...identity, ...args], { cwd: folder, encoding: 'utf8', env });
    expect(run.status, run.stderr).toBe(0);
  };
  const commit = (subject: string) => git('commit', '-q', '--allow-empty', '-m', subject);

  it('is main with nothing uncommitted, not even a file git does not know', () => {
    git('init', '-q', '-b', 'main');
    commit('One');
    expect(checkoutProblems(folder)).toEqual([]);
    write({ 'apps/web/.env': 'VITE_TEST_HOOKS=true' });
    expect(checkoutProblems(folder)).toEqual(["the tree isn't clean:\n?? apps/"]);
    git('checkout', '-q', '-b', 'other');
    expect(checkoutProblems(folder)[0]).toBe('this checkout is on other, not main');
  });

  it('knows what changed since the last release', () => {
    git('init', '-q', '-b', 'main');
    commit('One');
    expect(lastRelease(folder)).toBeUndefined();
    expect(changesSince(folder, undefined)).toBe("No earlier release is tagged here, so what changes can't be told. Commits up to this one: 1.");
    git('tag', '-a', 'web-20261225-1430-28341cb', '-m', 'Released');
    git('tag', 'v1');
    commit('Two');
    expect(lastRelease(folder)).toBe('web-20261225-1430-28341cb');
    expect(subjectsSince(folder, 'web-20261225-1430-28341cb', 'HEAD')).toEqual(['Two']);
    expect(subjectsSince(folder, 'v1', 'HEAD~1')).toEqual([]);
    expect(() => subjectsSince(folder, 'web-gone', 'HEAD')).toThrow(/^git log/);
    expect(changesSince(folder, lastRelease(folder))).toMatch(/^1 commits since web-20261225-1430-28341cb:\n {2}[0-9a-f]+ Two$/);
  });

  it('is left alone: the release has a worktree of its own, at the commit and without what git ignores', () => {
    git('init', '-q', '-b', 'main');
    write({ '.gitignore': '*.log\ntree/\n', 'a.txt': 'one', 'left.log': 'ignored' });
    git('add', '-A');
    commit('One');
    const tree = join(folder, 'tree');
    addTree(folder, tree, 'main');
    write({ 'a.txt': 'two' });
    git('commit', '-qam', 'Two');
    expect(readFileSync(join(tree, 'a.txt'), 'utf8')).toBe('one');
    expect(existsSync(join(tree, 'left.log'))).toBe(false);
    // One that a killed release left is replaced.
    addTree(folder, tree, 'main');
    expect(readFileSync(join(tree, 'a.txt'), 'utf8')).toBe('two');
    removeTree(folder, tree);
    expect(existsSync(tree)).toBe(false);
    expect(checkoutProblems(folder)).toEqual([]);
  });

  it('is released from by one release at a time, whatever a release before it left', () => {
    const file = join(folder, 'lock');
    writeFileSync(file, String(process.pid));
    const { release } = lock(file);
    expect(() => lock(file)).toThrow(/^another release is running/);
    release();
    lock(file).release();
  });

  it('has its lock let go when the release is killed, but not while a step of it still runs', async () => {
    const file = join(folder, 'lock');
    const module = join(repository, 'scripts/release/release.ts');
    // A release that is killed while its step, which has the lock's file too, goes on.
    const code = `import { spawn } from 'node:child_process';
      const { lock } = await import(${JSON.stringify(module)});
      const { fd } = lock(${JSON.stringify(file)});
      const step = spawn('sleep', ['30'], { stdio: ['ignore', 'inherit', 'inherit', fd] }).on('spawn', () => console.log(step.pid));`;
    const killed = spawn(process.execPath, ['--input-type=module', '--eval', code], { stdio: ['ignore', 'pipe', 'inherit'] });
    const step = Number((await once(killed.stdout, 'data'))[0]);
    expect(() => lock(file)).toThrow(Refusal);
    const exited = once(killed, 'exit');
    killed.kill('SIGKILL');
    await exited;
    expect(() => lock(file)).toThrow(Refusal);
    const stepEnded = once(killed.stdout, 'close');
    process.kill(step);
    await stepEnded;
    lock(file).release();
  });

  it('is let have the lock by one of several that start together over a leftover file', async () => {
    const file = join(folder, 'lock');
    writeFileSync(file, '1');
    const code = `const { lock } = await import(${JSON.stringify(join(repository, 'scripts/release/release.ts'))});
      try { lock(${JSON.stringify(file)}); console.log('has it'); } catch { console.log('refused'); }
      process.stdin.resume();`;
    const releases = Array.from({ length: 4 }, () => spawn(process.execPath, ['--input-type=module', '--eval', code], { stdio: ['pipe', 'pipe', 'inherit'] }));
    const said = await Promise.all(releases.map(async ({ stdout }) => String((await once(stdout, 'data'))[0]).trim()));
    const exited = releases.map((release) => once(release, 'exit'));
    for (const { stdin } of releases) stdin.end();
    await Promise.all(exited);
    expect(said.sort()).toEqual(['has it', 'refused', 'refused', 'refused']);
  });

  it('fails on a git that fails, rather than reading it as nothing changed', () => {
    expect(() => checkoutProblems(folder)).toThrow(/^git rev-parse/);
  });

  it('names a release by its time and commit', () => {
    expect(releaseMessage('v2')).toBe('Released to https://flagmingo.app\n\nVersion v2');
    expect(releaseTag(new Date('2026-12-25T14:30:59Z'), '28341cbd0000')).toBe('web-20261225-1430-28341cb');
    expect(dayOf('web-20261225-1430-28341cb')).toBe('2026-12-25');
    expect(() => dayOf('v1')).toThrow("v1 isn't the tag of a release");
    expect(timeOf('web-20261225-1430-28341cb')).toBe(Date.parse('2026-12-25T14:30:00Z'));
    for (const name of ['v1', 'web-old', 'web-20261225-1430', 'web-20261325-1430-28341cb']) expect(timeOf(name)).toBeUndefined();
  });

  it('knows a release’s run by the message of its tag', () => {
    expect(releaseMessage('v2', 7)).toBe('Released to https://flagmingo.app\n\nVersion v2\nRun 7');
    expect(runOf(releaseMessage('v2', 7))).toBe(7);
    expect(runOf('Run 7\n')).toBe(7);
    expect(runOf(releaseMessage('v2'))).toBeUndefined();
  });
});

describe('the smoke check', () => {
  const rules = headerRules(HEADERS);
  const TYPES: Readonly<Record<string, string>> = {
    js: 'text/javascript',
    webmanifest: 'application/manifest+json',
    html: 'text/html; charset=utf-8',
    txt: 'text/plain; charset=utf-8',
    xml: 'application/xml',
    jpg: 'image/jpeg',
  };
  let server: Server | undefined;
  afterEach(() => new Promise((done) => (server === undefined ? done(undefined) : server.close(done))));

  /** A host that serves the build as Cloudflare does, with one thing changed. */
  async function host(change: (path: string, response: ServerResponse) => string | undefined = () => undefined): Promise<string> {
    write(BUILD);
    server = createServer((request: IncomingMessage, response) => {
      const path = request.url ?? '/';
      for (const [name, value] of headersFor(rules, path === NO_SUCH_PAGE ? '/' : path)) response.setHeader(name, value);
      if (NO_SUCH_FILES.includes(path)) {
        response.statusCode = 404;
        response.setHeader('Cache-Control', 'no-store');
        change(path, response);
        return void response.end();
      }
      if (path === '/og.png') {
        response.statusCode = 301;
        response.setHeader('Location', '/og.jpg');
        change(path, response);
        return void response.end();
      }
      const isApi = path === '/api/v1/health';
      const file = path === '/' || path === NO_SUCH_PAGE ? 'index.html' : path.slice(1);
      response.setHeader('Content-Type', isApi ? 'application/json' : TYPES[file.split('.').at(-1)!]!);
      const body = isApi ? '{"ok":true}' : readFileSync(join(folder, file), 'utf8');
      response.end(change(path, response) ?? body);
    });
    await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  it('passes on a host that serves the build as it is', async () => {
    expect(await smokeProblems(await host(), folder)).toEqual([]);
  });

  it('names a script added to the page', async () => {
    const beacon = '<script defer src="https://static.cloudflareinsights.com/beacon.min.js"></script>';
    const origin = await host((path) => (path === '/' ? PAGE.replace('</body>', `${beacon}</body>`) : undefined));
    const problems = await smokeProblems(origin, folder);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^\/: isn't the build's, byte for byte: .*; it has <script defer src="https:\/\/static\.cloudflareinsights\.com/);
  });

  it.each<[string, string, (response: ServerResponse) => void, string]>([
    ['a missing header', '/sw.js', (response: ServerResponse) => response.removeHeader('Referrer-Policy'), '/sw.js: sends no Referrer-Policy'],
    [
      'a changed header',
      '/',
      (response: ServerResponse) => response.setHeader('Cache-Control', 'no-cache'),
      '/: sends Cache-Control: no-cache, not no-cache, no-transform',
    ],
    ['network error logging', '/', (response: ServerResponse) => response.setHeader('NEL', '{}'), '/: sends nel: '],
    ['a cookie', '/api/v1/health', (response: ServerResponse) => response.setHeader('Set-Cookie', '__cf_bm=1'), '/api/v1/health: sends set-cookie: '],
    [
      'report-only monitoring',
      NO_SUCH_PAGE,
      (response: ServerResponse) => response.setHeader('Content-Security-Policy-Report-Only', "script-src 'none'"),
      `${NO_SUCH_PAGE}: sends content-security-policy-report-only: `,
    ],
    ...NO_SUCH_FILES.map((file): [string, string, (response: ServerResponse) => void, string] => [
      'the page in place of a missing file',
      file,
      (response) => void (response.statusCode = 200),
      `${file}: answers 200, not 404`,
    ]),
    ['an error', '/manifest.webmanifest', (response: ServerResponse) => void (response.statusCode = 403), '/manifest.webmanifest: answers 403, not 200'],
    [
      'the link preview as another type',
      '/og.jpg',
      (response: ServerResponse) => response.setHeader('Content-Type', 'image/webp'),
      '/og.jpg: has the type image/webp',
    ],
    [
      'the link preview’s old address leading to the page',
      '/og.png',
      (response: ServerResponse) => response.setHeader('Location', '/'),
      '/og.png: answers 301 to /, not 301 to /og.jpg',
    ],
    [
      'the link preview’s old address missing',
      '/og.png',
      (response: ServerResponse) => {
        response.statusCode = 404;
        response.removeHeader('Location');
      },
      '/og.png: answers 404 to nowhere, not 301 to /og.jpg',
    ],
    ['no sitemap', '/sitemap.xml', (response: ServerResponse) => void (response.statusCode = 404), '/sitemap.xml: answers 404, not 200'],
  ])('finds %s', async (_, at, change, problem) => {
    const origin = await host((path, response) => {
      if (path === at) change(response);
      return undefined;
    });
    const problems = await smokeProblems(origin, folder);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(problem);
  });

  it('finds rules Cloudflare wrote into robots.txt', async () => {
    const managed = `# Content signals of the host's\nUser-agent: GPTBot\nDisallow: /\n\n${BUILD['robots.txt']}`;
    const problems = await smokeProblems(await host((path) => (path === '/robots.txt' ? managed : undefined)), folder);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^\/robots\.txt: isn't the build's, byte for byte/);
  });

  it('finds another build, and says when nobody answers', async () => {
    const origin = await host((path) => (path === '/assets/index-a1.js' ? 'old();' : undefined));
    expect(await smokeProblems(origin, folder)).toEqual(["/assets/index-a1.js: isn't the build's, byte for byte: 6 bytes, not 8"]);
    await new Promise((done) => server!.close(done));
    server = undefined;
    const silent = await smokeProblems(origin, folder);
    expect(silent).toHaveLength(10 + NO_SUCH_FILES.length);
    expect(silent[0]).toMatch(/^\/: no answer \(/);
  });
});

describe('the check of a live site that is still spreading', () => {
  /** A check that finds these in turn, then the last of them for good. */
  const finding = (...found: string[][]) => {
    let times = 0;
    return { check: async () => found[Math.min(times++, found.length - 1)]!, times: () => times };
  };

  it('is made again as a whole until everything is right: one address may still come from a server with the old version', async () => {
    const { check, times } = finding(['/: old', '/sw.js: old'], ['/sw.js: old'], []);
    expect(await lastingProblems(check, { patience: 10_000, pause: 1 })).toEqual([]);
    expect(times()).toBe(3);
  });

  it('says what it found last once its time is up', async () => {
    const { check, times } = finding(['/: old', '/: sends nel'], ['/: sends nel']);
    expect(await lastingProblems(check, { patience: 40, pause: 5 })).toEqual(['/: sends nel']);
    expect(times()).toBeGreaterThan(1);
  });

  it('ends when it is told to stop', async () => {
    const { check, times } = finding(['/: old']);
    expect(await lastingProblems(check, { patience: 10_000, pause: 1, isStopped: () => times() === 2 })).toEqual(['/: old']);
  });
});

it("the Worker sends the headers every file gets (apps/web/public/_headers), which Cloudflare doesn't add to its answers", () => {
  expect(new Map(Object.entries(SITE_HEADERS))).toEqual(headersFor(headerRules(HEADERS), '/api/v1/health'));
});

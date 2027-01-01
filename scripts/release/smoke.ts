/**
 * Does a site serve this build, whole, unchanged and with nothing added?
 *
 *   node scripts/release/smoke.ts <origin> [--dist <folder>]     exit 0: it does; 1: what is wrong, one line each
 *
 * It needs the very build the site was released from (default: apps/web/dist). It asks as a browser does, since Cloudflare may treat
 * other clients differently. What it can't see is what Cloudflare does only elsewhere: its analytics leave visitors from the EU out by
 * default, so a check from the EU can't tell whether other pages get the beacon (README.md, "What only the settings can prove").
 */
import { existsSync, readFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OLD_IMAGE_PATH, SITE } from '../../apps/web/vite.site.ts';
import { headerRules, headersFor } from '../../apps/web/vite.siteHeaders.ts';

export interface Answer {
  readonly status: number;
  /** By lower-case name; a header sent twice is joined with a comma. */
  readonly headers: ReadonlyMap<string, string>;
  readonly body: Buffer;
}
export type Ask = (url: string, kind: 'page' | 'file') => Promise<Answer>;

/** node:http, not fetch, which sends `Sec-Fetch-Mode: cors` whatever it is told: the page is asked for as a browser opens one. */
export const ask: Ask = (url, kind) =>
  new Promise((done, fail) => {
    const send = url.startsWith('https:') ? httpsRequest : httpRequest;
    const headers = {
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
      Accept: kind === 'page' ? 'text/html,application/xhtml+xml' : '*/*',
      'Accept-Encoding': 'identity',
      'Sec-Fetch-Mode': kind === 'page' ? 'navigate' : 'no-cors',
      'Sec-Fetch-Dest': kind === 'page' ? 'document' : 'empty',
    };
    const request = send(url, { headers, timeout: 15_000 }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('error', fail);
      response.on('end', () => {
        const found = Object.entries(response.headersDistinct).map(([name, values]) => [name, values?.join(', ') ?? ''] as const);
        done({ status: response.statusCode ?? 0, headers: new Map(found), body: Buffer.concat(chunks) });
      });
    });
    request.on('timeout', () => request.destroy(new Error('no answer in 15 seconds')));
    request.on('error', fail);
    request.end();
  });

/** Headers Cloudflare can add that the game must not send, and the zone setting each comes from (README.md). */
const UNWANTED: Readonly<Record<string, string>> = {
  nel: 'the browser reports network errors to Cloudflare: turn off Network Error Logging',
  'report-to': 'it names a place for reports: turn off Network Error Logging',
  'reporting-endpoints': 'it names a place for reports',
  'content-security-policy-report-only': 'the browser reports what the page loads: turn off client-side resource monitoring',
  'set-cookie': 'a cookie on a child’s device: turn off Bot Fight Mode and Precursor',
  'speculation-rules': 'the browser fetches a file of Cloudflare’s: turn off Speed Brain',
  link: 'it may have the browser connect elsewhere',
  'cf-mitigated': 'a challenge was sent, not the game: turn off Bot Fight Mode and Under Attack mode',
};

/** What a page's headers and the build say, against what the site answered. */
function answerProblems(answer: Answer, wanted: ReadonlyMap<string, string>, bytes: Buffer | undefined): string[] {
  const problems: string[] = [];
  if (answer.status !== 200) problems.push(`answers ${answer.status}, not 200`);
  for (const [name, value] of wanted) {
    const sent = answer.headers.get(name.toLowerCase());
    if (sent !== value) problems.push(sent === undefined ? `sends no ${name}` : `sends ${name}: ${sent}, not ${value}`);
  }
  for (const [name, why] of Object.entries(UNWANTED)) {
    if (answer.headers.has(name)) problems.push(`sends ${name}: ${why}`);
  }
  if (/\breport-(?:uri|to)\b/i.test(answer.headers.get('content-security-policy') ?? '')) problems.push('its Content-Security-Policy sends reports');
  if (bytes !== undefined && !answer.body.equals(bytes)) {
    problems.push(`isn't the build's, byte for byte: ${answer.body.length} bytes, not ${bytes.length}${addedScripts(answer.body, bytes)}`);
  }
  return problems;
}

/** The script tags that came with a page and aren't the build's: what most of Cloudflare's features add. */
function addedScripts(body: Buffer, bytes: Buffer): string {
  const own = bytes.toString('utf8');
  const added = (body.toString('utf8').match(/<script\b[^>]*>/gi) ?? []).filter((tag) => !own.includes(tag));
  return added.length === 0 ? '' : `; it has ${added.join(' ')}`;
}

/** An address the build has no file for: it opens the app. */
export const NO_SUCH_PAGE = '/no-such-page';
/** Files of another release, a built one and one from `public`: each must be missing, not the page, which a browser would keep as that file. */
export const NO_SUCH_FILES = ['/assets/no-such-file.js', '/no-such-file.png'];

/** What is wrong with the site at `origin` as a copy of the build in `dist`, one line each, the path first. */
export async function smokeProblems(origin: string, dist: string, send: Ask = ask): Promise<string[]> {
  const read = (path: string) => readFileSync(join(dist, path));
  const page = read('index.html');
  const asset = /\bsrc="(\/assets\/[^"]+\.js)"/.exec(page.toString('utf8'))?.[1];
  if (asset === undefined) return [`${dist}/index.html loads no script from /assets: is it a build?`];
  const rules = headerRules(read('_headers').toString('utf8'));
  const checks: { path: string; as?: string; kind: 'page' | 'file'; bytes?: Buffer; type: RegExp }[] = [
    { path: '/', kind: 'page', bytes: page, type: /^text\/html\b/ },
    { path: NO_SUCH_PAGE, as: '/', kind: 'page', bytes: page, type: /^text\/html\b/ },
    { path: asset, kind: 'file', bytes: read(asset), type: /^(?:text|application)\/javascript\b/ },
    { path: '/manifest.webmanifest', kind: 'file', bytes: read('manifest.webmanifest'), type: /^application\/manifest\+json\b/ },
    { path: '/sw.js', kind: 'file', bytes: read('sw.js'), type: /^(?:text|application)\/javascript\b/ },
    // What a search engine and a shared link read (apps/web/vite.site.ts). Cloudflare can write rules of its own into robots.txt (README.md).
    { path: '/robots.txt', kind: 'file', bytes: read('robots.txt'), type: /^text\/plain\b/ },
    { path: '/sitemap.xml', kind: 'file', bytes: read('sitemap.xml'), type: /^(?:application|text)\/xml\b/ },
    { path: SITE.image.path, kind: 'file', bytes: read(SITE.image.path.slice(1)), type: /^image\/jpeg\b/ },
    { path: '/api/v1/health', kind: 'file', type: /^application\/json\b/ },
  ];
  const found = await Promise.all(
    checks.map(async ({ path, as, kind, bytes, type }) => {
      let answer: Answer;
      try {
        answer = await send(new URL(path, origin).href, kind);
      } catch (error) {
        return [`${path}: no answer (${(error as Error).message || (error as NodeJS.ErrnoException).code})`];
      }
      const problems = answerProblems(answer, headersFor(rules, as ?? path), bytes);
      const sent = answer.headers.get('content-type') ?? 'nothing';
      if (!type.test(sent)) problems.push(`has the type ${sent}`);
      if (bytes === undefined && answer.body.toString('utf8') !== '{"ok":true}') problems.push('says something other than {"ok":true}');
      return problems.map((problem) => `${path}: ${problem}`);
    }),
  );
  const missing = await Promise.all(NO_SUCH_FILES.map((path) => missingFileProblems(origin, path, send)));
  return [...found, ...missing, await oldImageProblems(origin, send)].flat();
}

/** The link preview's old address, which shared posts name, leads to the picture (apps/web/public/_redirects). */
async function oldImageProblems(origin: string, send: Ask): Promise<string[]> {
  const answer = await send(new URL(OLD_IMAGE_PATH, origin).href, 'file').catch(() => undefined);
  if (answer === undefined) return [`${OLD_IMAGE_PATH}: no answer`];
  const location = answer.headers.get('location');
  const leadsTo = location === undefined ? undefined : new URL(location, origin).href;
  if (answer.status === 301 && leadsTo === new URL(SITE.image.path, origin).href) return [];
  return [`${OLD_IMAGE_PATH}: answers ${answer.status} to ${location ?? 'nowhere'}, not 301 to ${SITE.image.path}`];
}

async function missingFileProblems(origin: string, path: string, send: Ask): Promise<string[]> {
  const answer = await send(new URL(path, origin).href, 'file').catch(() => undefined);
  if (answer === undefined) return [`${path}: no answer`];
  const cache = answer.headers.get('cache-control') ?? 'nothing';
  return [
    ...(answer.status === 404 ? [] : [`${path}: answers ${answer.status}, not 404: after a release a browser would keep that as the file`]),
    ...(cache === 'no-store' ? [] : [`${path}: sends Cache-Control: ${cache}, not no-store`]),
  ];
}

export const repository = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

async function main(args: readonly string[]): Promise<number> {
  const at = args.indexOf('--dist');
  const dist = resolve(at < 0 ? join(repository, 'apps/web/dist') : (args[at + 1] ?? ''));
  const [origin, ...more] = args.filter((_, index) => at < 0 || (index !== at && index !== at + 1));
  if (origin === undefined || !/^https?:\/\/[^/]+\/?$/.test(origin) || more.length > 0) {
    console.error('usage: node scripts/release/smoke.ts <origin> [--dist <folder>]     such as http://localhost:8887');
    return 2;
  }
  if (!existsSync(join(dist, 'index.html'))) {
    console.error(`no build in ${dist}: pnpm --filter @flags/web build`);
    return 2;
  }
  const problems = await smokeProblems(origin, dist);
  for (const problem of problems) console.error(`✗ ${problem}`);
  console.log(problems.length === 0 ? `${origin} serves this build, with its headers and nothing added.` : `${origin}: ${problems.length} problems.`);
  return problems.length === 0 ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));

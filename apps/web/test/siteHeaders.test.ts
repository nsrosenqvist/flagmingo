// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { SERVICE_WORKER_URL } from '../src/infrastructure/offline/offlineProtocol.ts';
import { headerRules, headersFor, siteHeaders } from '../vite.siteHeaders.ts';

const FILE = new URL('../public/_headers', import.meta.url);
const SITE = headerRules(readFileSync(FILE, 'utf8'));

describe('the headers the site sends (public/_headers)', () => {
  // What the policies allow is test/egressPolicy.test.ts's; here, that the mirror sends them with every file.
  const everyFile = new Map(SITE.find((rule) => rule.path === '/*')?.headers);
  it.each(['/', '/index.html', SERVICE_WORKER_URL, '/assets/index-a1.js', '/manifest.webmanifest', '/icons/icon-192.png'])(
    "send /*'s policies with %s",
    (path) => {
      for (const name of ['Content-Security-Policy', 'Permissions-Policy', 'Referrer-Policy']) {
        expect(headersFor(SITE, path).get(name), name).toBe(everyFile.get(name));
      }
      expect(everyFile.get('Content-Security-Policy')).toBeDefined();
    },
  );

  it('let a browser keep a hashed file for good, and nothing else', () => {
    expect(headersFor(SITE, '/assets/index-a1.js').get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(headersFor(SITE, '/manifest.webmanifest').get('Cache-Control')).toBeUndefined();
  });

  it.each([
    ['/', 'no-cache, no-transform'],
    ['/index.html', 'no-cache, no-transform'],
    [SERVICE_WORKER_URL, 'no-cache'],
  ])('have a browser ask again for %s each time, so an installed app finds a new release', (path, value) => {
    expect(headersFor(SITE, path).get('Cache-Control')).toBe(value);
  });
});

describe('the rules, read as Cloudflare does', () => {
  it('join a header two matching rules set with a comma, whatever its case', () => {
    const rules = headerRules('/*\n  Cache-Control: public\n  X-Frame-Options: DENY\n/assets/*\n  cache-control: immutable\n');
    expect([...headersFor(rules, '/assets/a.js')]).toEqual([
      ['Cache-Control', 'public, immutable'],
      ['X-Frame-Options', 'DENY'],
    ]);
    expect([...headersFor(rules, '/assets')]).toEqual([
      ['Cache-Control', 'public'],
      ['X-Frame-Options', 'DENY'],
    ]);
  });

  it.each(['/*.js', '/assets/*/a.js', '/:lang/*', 'https://flags.example/*', '/assets*'])('fail on a path this server would match otherwise: %s', (path) => {
    expect(() => headerRules(`${path}\n  Cache-Control: no-cache\n`)).toThrow(path);
  });

  it.each(['! Cache-Control', 'Cache-Control no-cache'])('fail on a line this server would apply otherwise: %s', (line) => {
    expect(() => headerRules(`/*\n  ${line}\n`)).toThrow(line);
  });
});

describe('the dev and preview servers', () => {
  it('send each request’s headers', () => {
    const plugin = siteHeaders(FILE);
    const use = vi.fn();
    (plugin.configurePreviewServer as unknown as (server: { middlewares: { use: typeof use } }) => void)({ middlewares: { use } });
    const [handler] = use.mock.calls[0] as [(request: { url?: string }, response: { setHeader: typeof setHeader }, next: () => void) => void];
    const setHeader = vi.fn();
    const next = vi.fn();
    handler({ url: '/sw.js?fresh=1' }, { setHeader }, next);
    expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-cache');
    expect(setHeader).toHaveBeenCalledWith('Content-Security-Policy', expect.stringContaining("default-src 'none'"));
    expect(next).toHaveBeenCalledOnce();
    expect(plugin.configureServer).toBe(plugin.configurePreviewServer);
  });
});

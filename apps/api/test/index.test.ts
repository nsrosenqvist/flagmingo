import { expect, it, vi } from 'vitest';
import app from '../src/index';
import { SITE_HEADERS } from '../src/siteHeaders';

/** The build's files, as Cloudflare hands them to the Worker: here each is the page. */
const files = () => ({
  ASSETS: { fetch: vi.fn((_request: Request) => Promise.resolve(new Response('<page>', { headers: { 'Cache-Control': 'no-cache, no-transform' } }))) },
});
const ask = (path: string, env = files()) => app.request(`https://flags.example${path}`, {}, env);

it('says it is up', async () => {
  const response = await ask('/api/v1/health');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});

it('answers an unknown API address with a code', async () => {
  const response = await ask('/api/v1/nothing');
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ code: 'not_found' });
});

it.each(['/assets/index-old.js', '/icon-new.png', '/sounds/new.mp3?v=2', '/fonts/new.woff2'])(
  "answers for another release's file with nothing a browser could keep in its place: %s",
  async (path) => {
    const env = files();
    const response = await ask(path, env);
    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  },
);

it.each(['/sverige?from=a.b', '/flags/', '/v1.2/play'])('opens the app at any other address: %s', async (path) => {
  const env = files();
  const response = await ask(path, env);
  expect(response.status).toBe(200);
  expect(await response.text()).toBe('<page>');
  expect(response.headers.get('Cache-Control')).toBe('no-cache, no-transform');
  expect(env.ASSETS.fetch.mock.calls[0]?.[0].url).toBe('https://flags.example/');
});

it.each(['/api/v1/health', '/api/v1/nothing', '/assets/index-old.js', '/sverige'])("sends the site's headers with %s", async (path) => {
  const { headers } = await ask(path);
  expect(Object.keys(SITE_HEADERS)).toContain('Content-Security-Policy');
  for (const [name, value] of Object.entries(SITE_HEADERS)) expect(headers.get(name), name).toBe(value);
});

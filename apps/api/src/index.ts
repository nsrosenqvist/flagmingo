import { Hono } from 'hono';
import { SITE_HEADERS } from './siteHeaders';

/** An address of a file: its last part has an extension. The app's own addresses have none (its screens are in the hash). */
const isFile = (address: string): boolean => /\.\w+$/.test(new URL(address).pathname);

/** Runs for `/api/*` and for an address no file has: Cloudflare sends the game's files itself, without it (wrangler.jsonc). */
const app = new Hono<{ Bindings: { ASSETS: Pick<Fetcher, 'fetch'> } }>();

app.use(async (c, next) => {
  await next();
  for (const [name, value] of Object.entries(SITE_HEADERS)) c.header(name, value);
});
app.get('/api/v1/health', (c) => c.json({ ok: true }));
app.all('/api/*', (c) => c.json({ code: 'not_found' }, 404));
// An address no file has. A file's is another release's: an open page asks for one the release replaced, or a new page or its offline copy
// for one that hasn't reached this location yet. It never gets the page, which a browser would keep as that file. Any other opens the app.
app.all('*', async (c) => {
  if (isFile(c.req.url)) return c.json({ code: 'not_found' }, 404, { 'Cache-Control': 'no-store' });
  return c.env.ASSETS.fetch(new Request(new URL('/', c.req.url), c.req.raw));
});

export default app;

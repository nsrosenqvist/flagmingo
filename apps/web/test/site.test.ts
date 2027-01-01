// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { HtmlTagDescriptor } from 'vite';
import { describe, expect, it, vi } from 'vitest';
import { packagedCatalog } from '../src/infrastructure/countries/packagedCatalog';
import { jsonLd, OLD_IMAGE_PATH, ONLINE_ONLY, ORIGIN, robotsTxt, site, siteTags, SITE, sitemapXml, structuredData } from '../vite.site.ts';

const HOME = `${ORIGIN}/`;
const read = (path: string) => readFileSync(join(import.meta.dirname, '..', path));

/** The tags by what they are: a meta's name or property, a link's rel, a script's type. */
const tags = new Map(siteTags().map((tag) => [String(tag.attrs?.['name'] ?? tag.attrs?.['property'] ?? tag.attrs?.['rel'] ?? tag.attrs?.['type']), tag]));
const content = (key: string) => tags.get(key)?.attrs?.['content'];

/** Every value in the data, at any depth, with the key it is under (an array's items under the array's). */
function entries(value: unknown): [string, unknown][] {
  if (Array.isArray(value)) return value.flatMap((item) => entries(item));
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([name, item]): [string, unknown][] => [
      ...(Array.isArray(item) ? item.map((each): [string, unknown] => [name, each]) : [[name, item] as [string, unknown]]),
      ...entries(item),
    ]);
  }
  return [];
}

// The app's own list, as the game wires it: the build reads the package's by path, and the two must agree.
const LOCALES = packagedCatalog.locales;

/** A JPEG's width and height, from its frame's header (SOF0 or SOF2, baseline or progressive), past the segments before it. */
function jpegSize(jpeg: Buffer): [width: number, height: number] {
  expect(jpeg.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
  let at = 2;
  while (jpeg[at] === 0xff && ![0xc0, 0xc2].includes(jpeg[at + 1]!)) at += 2 + jpeg.readUInt16BE(at + 2);
  expect(jpeg[at]).toBe(0xff);
  return [jpeg.readUInt16BE(at + 7), jpeg.readUInt16BE(at + 5)];
}

describe('what a shared link shows', () => {
  it('describes the one page at its one address', () => {
    expect(ORIGIN).toBe('https://flagmingo.app');
    expect(tags.get('canonical')?.attrs?.['href']).toBe(HOME);
    expect(content('og:url')).toBe(HOME);
    expect(content('og:type')).toBe('website');
    expect(content('og:site_name')).toBe('Flagmingo');
    expect(content('og:title')).toBe(SITE.title);
    expect(content('description')).toBe(SITE.description);
    expect(content('og:description')).toBe(SITE.description);
    expect(content('og:locale')).toBe('en_US');
    expect(content('twitter:card')).toBe('summary_large_image');
  });

  it('counts the languages from the game’s own list, in a description a search engine shows whole', () => {
    expect(SITE.description).toContain(`in ${LOCALES.length} languages`);
    expect(SITE.description.length).toBeLessThanOrEqual(200);
  });

  it('shows the picture in public/, at the size it says, as a JPEG under 300 KB', () => {
    expect(content('og:image')).toBe(`${ORIGIN}${SITE.image.path}`);
    expect(content('og:image:type')).toBe('image/jpeg');
    expect(content('og:image:alt')).toBe(SITE.image.alt);
    const jpeg = read(`public${SITE.image.path}`);
    expect(jpegSize(jpeg)).toEqual([1200, 630]);
    expect([content('og:image:width'), content('og:image:height')]).toEqual([String(SITE.image.width), String(SITE.image.height)]);
    expect([SITE.image.width, SITE.image.height]).toEqual([1200, 630]);
    expect(jpeg.length).toBeLessThan(300 * 1024);
  });

  it('still answers at the address shared before, which has no file of its own and is sent on within the site', () => {
    const rules = read('public/_redirects')
      .toString('utf8')
      .split('\n')
      .filter((line) => line !== '' && !line.startsWith('#'));
    expect(rules).toEqual([`${OLD_IMAGE_PATH} ${SITE.image.path} 301`]);
  });

  it('is written into the page by the build alone: index.html has none of it', () => {
    const html = read('index.html').toString('utf8');
    expect(html).not.toMatch(/name="description"|property="og:|name="twitter:|rel="canonical"|application\/ld\+json/);
    expect((site().transformIndexHtml as () => HtmlTagDescriptor[])()).toEqual(siteTags());
    expect(siteTags().every((tag) => tag.injectTo === 'head')).toBe(true);
  });
});

describe('the structured data', () => {
  const data = structuredData() as { '@context': string; '@graph': Record<string, unknown>[] };
  const [website, game] = data['@graph'];

  it('is the script in the page, parsed back whole', () => {
    expect(JSON.parse(String(tags.get('application/ld+json')?.children))).toEqual(data);
  });

  it('names the site, and the game as a video game that is a web application', () => {
    expect(data['@context']).toBe('https://schema.org');
    expect(website).toMatchObject({ '@type': 'WebSite', name: 'Flagmingo', url: HOME });
    expect(data['@graph']).toHaveLength(2);
    expect(game).toMatchObject({
      '@type': ['VideoGame', 'WebApplication'],
      name: 'Flagmingo',
      url: HOME,
      description: SITE.description,
      image: `${ORIGIN}${SITE.image.path}`,
      applicationCategory: 'GameApplication',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: 0 },
      audience: { '@type': 'PeopleAudience', audienceType: 'children' },
    });
    expect(game!['operatingSystem']).toEqual(expect.any(String));
  });

  it('is in the languages the game is in, from its own list', () => {
    expect(game!['inLanguage']).toEqual([...LOCALES]);
  });

  it('says nothing the game doesn’t have: no rating, review, store, profile elsewhere, person or organization', () => {
    const keys = entries(data).map(([key]) => key);
    const untrue = ['aggregateRating', 'review', 'sameAs', 'downloadUrl', 'installUrl', 'email', 'telephone', 'address', 'author', 'publisher', 'creator'];
    for (const key of untrue) expect(keys).not.toContain(key);
    expect(entries(data).filter(([key, value]) => key === '@type' && (value === 'Person' || value === 'Organization'))).toEqual([]);
  });

  it('links its nodes to each other, and to nowhere but the site and schema.org', () => {
    const ids = data['@graph'].map((node) => node['@id']);
    const refs = entries(data).filter(([key, value]) => key === '@id' && !ids.includes(value));
    expect(refs).toEqual([]);
    const urls = entries(data)
      .map(([, value]) => value)
      .filter((value): value is string => typeof value === 'string' && /^https?:/.test(value));
    expect(urls.filter((url) => !url.startsWith(HOME) && !url.startsWith('https://schema.org'))).toEqual([]);
  });

  it('writes a `<` so that no text in it can close the script', () => {
    const json = jsonLd({ name: '</script><!-- <b>' });
    expect(json).not.toContain('<');
    expect(JSON.parse(json)).toEqual({ name: '</script><!-- <b>' });
  });
});

describe('what a search engine reads', () => {
  it('may read the page, and finds the sitemap', () => {
    expect(robotsTxt()).toBe(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
  });

  it('has one page in the sitemap', () => {
    expect([...sitemapXml().matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, loc]) => loc)).toEqual([HOME]);
    expect(sitemapXml()).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
  });

  it('gets them from the build, which keeps them and the picture out of the offline copy', async () => {
    const emitFile = vi.fn();
    (site().generateBundle as unknown as (this: { emitFile: typeof emitFile }) => void).call({ emitFile });
    expect(emitFile.mock.calls).toEqual([
      [{ type: 'asset', fileName: 'robots.txt', source: robotsTxt() }],
      [{ type: 'asset', fileName: 'sitemap.xml', source: sitemapXml() }],
    ]);
    expect(ONLINE_ONLY).toEqual(['og.jpg', '_redirects', 'robots.txt', 'sitemap.xml']);
    const plugins = ((await import('../vite.config.ts')).default.plugins ?? []).flat() as { name?: string; api?: { online?: unknown } }[];
    expect(plugins.find((plugin) => plugin?.name === 'offline-copy')?.api?.online).toBe(ONLINE_ONLY);
  });
});

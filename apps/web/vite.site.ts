import type { HtmlTagDescriptor, Plugin } from 'vite';
import { LOCALES } from '../../packages/countries/src/locales.ts';

/**
 * What a shared link and a search engine see of the site: the page's description and link preview (Open Graph), its structured data
 * (schema.org, as JSON-LD), and robots.txt with a one-page sitemap. Written in English, for parents and search engines: the site is one
 * page at one address, and the language is the player's setting, not the address's. Every address is made from `ORIGIN`.
 */

/** Where the game is served, its one page at `${ORIGIN}/`: the one place for the address, which the release goes to (scripts/release/target.ts). */
export const HOSTNAME = 'flagmingo.app';
export const ORIGIN = `https://${HOSTNAME}`;
const HOME = `${ORIGIN}/`;

/** The texts, said only of what is true of the game (docs/features). The languages are counted from the game's own list. */
export const SITE = {
  name: 'Flagmingo',
  title: 'Flagmingo: a map and flag quiz for kids',
  /** The line under the name in the link preview (`public/og.jpg`, brand/play/linkPreview.ts). */
  tagline: 'A map and flag quiz for kids',
  description:
    `Find countries on the map and learn their flags, in ${LOCALES.length} languages. The easy level plays by ear and pictures, for a child ` +
    'who can’t read yet. Free, with no ads and no account.',
  /** The link preview: made by brand/link-preview.sh, its size checked by test/site.test.ts. */
  image: { path: '/og.jpg', width: 1200, height: 630, type: 'image/jpeg', alt: 'Flagmingo, a flamingo in a yellow cap holding a flag, standing on a globe' },
} as const;

/** The link preview's address in posts shared before it was a JPEG. Cloudflare sends it on to the picture (`public/_redirects`). */
export const OLD_IMAGE_PATH = '/og.png';

/**
 * Files of the site's own that an installed app never asks for, so the service worker keeps no copy of them (vite.offline.ts) and the
 * Android app holds none (scripts/appFiles.ts): the link preview, what sends its old address on to it, and the files for search engines
 * this plugin writes.
 */
export const ONLINE_ONLY: readonly string[] = [SITE.image.path.slice(1), '_redirects', 'robots.txt', 'sitemap.xml'];

/** The head's tags for a description, a canonical address and a link preview. */
export function siteTags(): HtmlTagDescriptor[] {
  const meta = (key: 'name' | 'property', name: string, content: string | number): HtmlTagDescriptor => ({
    tag: 'meta',
    attrs: { [key]: name, content: String(content) },
    injectTo: 'head',
  });
  const { image } = SITE;
  return [
    meta('name', 'description', SITE.description),
    { tag: 'link', attrs: { rel: 'canonical', href: HOME }, injectTo: 'head' },
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', SITE.name),
    meta('property', 'og:title', SITE.title),
    meta('property', 'og:description', SITE.description),
    meta('property', 'og:url', HOME),
    meta('property', 'og:image', `${ORIGIN}${image.path}`),
    meta('property', 'og:image:width', image.width),
    meta('property', 'og:image:height', image.height),
    meta('property', 'og:image:type', image.type),
    meta('property', 'og:image:alt', image.alt),
    meta('property', 'og:locale', 'en_US'),
    meta('name', 'twitter:card', 'summary_large_image'),
    { tag: 'script', attrs: { type: 'application/ld+json' }, children: jsonLd(structuredData()), injectTo: 'head' },
  ];
}

/**
 * The site and the game, as schema.org has them and Google reads them: a WebSite for the site's name, and the game as a VideoGame that is
 * also a WebApplication (Google shows no app result for a VideoGame alone). Nothing beyond what is true: no rating, no reviews, no store,
 * no profiles elsewhere, no person, and no author or publisher: Flagmingo is a name, not an organization, and naming its owner is the
 * owner's call. Google's app result also wants a rating or a review, which the game has none of; it reads the rest.
 */
export function structuredData(): object {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${HOME}#website`, name: SITE.name, url: HOME },
      {
        '@type': ['VideoGame', 'WebApplication'],
        '@id': `${HOME}#game`,
        name: SITE.name,
        url: HOME,
        description: SITE.description,
        image: `${ORIGIN}${SITE.image.path}`,
        applicationCategory: 'GameApplication',
        genre: ['Educational', 'Quiz'],
        // A browser's page: it runs wherever a browser does. The flag games need JavaScript alone; the maps also WebGL 2.
        operatingSystem: 'Any',
        browserRequirements: 'Requires JavaScript; the maps need WebGL 2',
        gamePlatform: 'Web browser',
        playMode: 'https://schema.org/SinglePlayer',
        inLanguage: [...LOCALES],
        isAccessibleForFree: true,
        isFamilyFriendly: true,
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' },
        audience: { '@type': 'PeopleAudience', audienceType: 'children' },
      },
    ],
  };
}

/** JSON for a `<script>` in the page: a `<` written as `\u003c`, so no text in it can close the script or open a comment. */
export const jsonLd = (data: object): string => JSON.stringify(data).replaceAll('<', '\\u003c');

/** Crawlers may read the page; the API is no page. The sitemap names the one page there is. */
export const robotsTxt = (): string => `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${ORIGIN}/sitemap.xml\n`;

export const sitemapXml = (): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${HOME}</loc></url>\n</urlset>\n`;

/** Writes the head's tags into the page, in the dev server too, and robots.txt and sitemap.xml into the build. */
export function site(): Plugin {
  return {
    name: 'site',
    transformIndexHtml: () => siteTags(),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robotsTxt() });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemapXml() });
    },
  };
}

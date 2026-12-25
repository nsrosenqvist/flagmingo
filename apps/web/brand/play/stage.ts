import { readFileSync, writeFileSync } from 'node:fs';
import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';

/**
 * The built game's own page, emptied, to draw the brand's pictures on: its stylesheet in light mode gives them the app's font
 * (`--font-sans`) and ink (`--ink`). Their background is the brand's sky. Play's feature graphic and captioned screenshots, and the site's
 * link preview (linkPreview.ts), are drawn on it.
 */

/** The launch art the feature graphic and the link preview show, in `../source/`: the one place that names it. */
const ART_FILE = 'launch.png';
/** Where the page finds the art: a route answers it, the game has no such file. */
export const ART_URL = `/__store/${ART_FILE}`;
/**
 * Where things are in the art (1449 by 2576), in its pixels: the top of the cap, and the wings' and the flag's outer edges. A new
 * picture needs these measured again.
 */
const ART = { width: 1449, height: 2576, top: 1265, left: 300, right: 1310 };

/** Where the art lies in a picture (CSS pixels from its top left, and its width), and the outer edges of the wings and the flag. */
export interface Bird {
  readonly box: { readonly left: number; readonly top: number; readonly width: number };
  readonly wings: { readonly left: number; readonly right: number };
}

/**
 * The bird from its cap at `top` down to the bottom of a picture `height` tall, which cuts the globe like a horizon: the feature
 * graphic's and the link preview's. Across, it stands with the middle between its wings and flag at `center`, or the flag's edge at
 * `right`.
 */
export function birdIn(height: number, top: number, across: { readonly center: number } | { readonly right: number }): Bird {
  const scale = (height - top) / (ART.height - ART.top);
  const left = 'center' in across ? across.center - ((ART.left + ART.right) / 2) * scale : across.right - ART.right * scale;
  return {
    box: { left, top: height - ART.height * scale, width: ART.width * scale },
    wings: { left: left + ART.left * scale, right: left + ART.right * scale },
  };
}
/**
 * The brand's sky, as `@color/icon` in the Android resources has it (`#3bb9ec`): the launcher icon's and the splash's background, which
 * build.sh paints and the web manifest's `background_color` repeats (test/styles.test.ts).
 */
const SKY = /name="icon">(#[0-9a-f]{6})</.exec(readFileSync(new URL('../../android/app/src/main/res/values/colors.xml', import.meta.url), 'utf8'))?.[1];
/** Where the page finds a screenshot to frame: `/__store/shot-<n>.png`. */
const SHOT_URL = '/__store/shot-';

/** Opens the page and empties it. Gives the brand's sky as a CSS color; throws if the app's black face never loads. */
export async function openStage(page: Page): Promise<string> {
  if (SKY === undefined) throw new Error('No @color/icon in android/app/src/main/res/values/colors.xml');
  await page.route(`**${ART_URL}`, (route) => route.fulfill({ path: new URL(`../source/${ART_FILE}`, import.meta.url).pathname }));
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(async () => {
    // A face of the app's own that has loaded: none, and the words would be drawn in a fallback.
    const font = `900 100px ${getComputedStyle(document.documentElement).getPropertyValue('--font-sans')}`;
    const faces = await document.fonts.load(font);
    if (!faces.some((face) => face.status === 'loaded')) throw new Error(`None of the app's fonts loaded for ${font}`);
    document.body.replaceChildren();
  });
  return SKY;
}

/**
 * Frames screenshots for Play: the brand's sky, a caption at the top in the app's black face and ink, and the screenshot below it whole, as
 * a panel with rounded corners. A frame is the screenshot's own size, so a 9:16 shot stays 9:16. Opened on a page of its own, in a
 * context of its own with the device's viewport and pixels, so that the game being played is never touched.
 */
export async function framer(
  browser: Browser,
  device: BrowserContextOptions,
): Promise<{ frame: (shot: Buffer, caption: string, path: string) => Promise<void>; close: () => Promise<void> }> {
  const context = await browser.newContext({ ...device, colorScheme: 'light' });
  const page = await context.newPage();
  const sky = await openStage(page);
  const shots = new Map<string, Buffer>();
  await page.route(`**${SHOT_URL}*.png`, (route) => route.fulfill({ body: shots.get(new URL(route.request().url()).pathname)!, contentType: 'image/png' }));
  return {
    async frame(shot, caption, path) {
      const url = `${SHOT_URL}${shots.size + 1}.png`;
      shots.set(url, shot);
      const fit = await page.evaluate(
        async ({ caption, sky, source }) => {
          const [width, height] = [innerWidth, innerHeight];
          // Play: a tagline takes at most a fifth of the picture. The caption's band is that fifth, its margins inside it.
          const band = height * 0.2;
          const margin = { top: height * 0.035, side: width * 0.07, gap: height * 0.02, bottom: height * 0.035 };
          const room = { width: width - 2 * margin.side, height: band - margin.top - margin.gap };
          const stage = document.createElement('div');
          Object.assign(stage.style, { position: 'fixed', inset: '0', overflow: 'hidden', background: sky });
          const h1 = Object.assign(document.createElement('h1'), { textContent: caption });
          Object.assign(h1.style, {
            position: 'absolute',
            margin: '0',
            left: `${margin.side}px`,
            width: `${room.width}px`,
            fontFamily: 'var(--font-sans)',
            color: 'var(--ink)',
            fontWeight: '900',
            letterSpacing: '-0.02em',
            lineHeight: '1.1',
            textAlign: 'center',
            textWrap: 'balance',
            // A word is never broken: the caption shrinks until each fits a line.
            overflowWrap: 'normal',
            wordBreak: 'normal',
            hyphens: 'manual',
          });
          // The screenshot whole, at its own proportions, below the band.
          const panel = { height: height - band - margin.bottom };
          const img = Object.assign(new Image(), { src: source, alt: '' });
          Object.assign(img.style, {
            position: 'absolute',
            top: `${band}px`,
            height: `${panel.height}px`,
            width: `${(panel.height * width) / height}px`,
            left: `${(width - (panel.height * width) / height) / 2}px`,
            maxWidth: 'none',
            borderRadius: `${width * 0.045}px`,
            boxShadow: `0 ${width * 0.012}px ${width * 0.05}px rgb(20 35 58 / 0.28)`,
          });
          stage.append(h1, img);
          document.body.replaceChildren(stage);
          await img.decode();
          await document.fonts.ready;
          // As large as the band holds on one or two lines, no word wider than a line, down to a size still read at a glance.
          for (let size = width * 0.09; size >= width * 0.045; size -= 0.5) {
            h1.style.fontSize = `${size}px`;
            const box = h1.getBoundingClientRect();
            const lines = Math.round(box.height / (size * 1.1));
            if (lines <= 2 && box.height <= room.height && h1.scrollWidth <= Math.ceil(room.width)) {
              h1.style.top = `${margin.top + (room.height - box.height) / 2}px`;
              return { size, lines };
            }
          }
          return undefined;
        },
        { caption, sky, source: url },
      );
      if (fit === undefined) throw new Error(`"${caption}" fits the caption's band on no more than two lines at no size big enough to read`);
      writeFileSync(path, await page.screenshot({ animations: 'disabled' }));
    },
    close: () => context.close(),
  };
}

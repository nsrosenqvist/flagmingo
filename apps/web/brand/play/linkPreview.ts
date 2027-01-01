import { test } from '@playwright/test';
import { SITE } from '../../vite.site.ts';
import { flagFile } from '../../e2e/support/countryData.ts';
import { requestedOut } from './request.ts';
import { ART_URL, birdIn, openStage } from './stage.ts';

/**
 * The link preview a shared address shows (`public/og.jpg`, vite.site.ts): the launch art's bird on its globe in the middle, the game's
 * name over it in the app's black face and ink with the site's tagline under it, on a summer sky that shines from behind the globe, and a
 * few flags at their true proportions at the sides, each a raised piece of its own shape as the app shows a flag alone. Some apps cut it
 * to the square in its middle: the name, the line and the bird stand in that square, so only flags are lost.
 */
const out = requestedOut();
const { width, height } = SITE.image;
/** The light comes from behind the globe, under the picture's foot, and the sky deepens to the brand's (`sky`) in the top corners. */
const summerSky = (sky: string) => `radial-gradient(circle 900px at 600px 700px, #ffffff 0, #e6f8ff 24%, #a9e2fb 45%, #66c9f3 68%, ${sky} 100%)`;
/**
 * Flags at the sides, as each would lie on the page: its height and where its middle is, from the picture's top left; a slight turn.
 * `shaped`: not a rectangle, so its edge and ledge follow its outline (`.flag-piece`, styles.css).
 */
const FLAGS = [
  { code: 'br', x: 150, y: 120, height: 102, turn: -6 },
  { code: 'se', x: 114, y: 300, height: 88, turn: 4 },
  { code: 'ke', x: 168, y: 478, height: 100, turn: -3 },
  { code: 'ch', x: 1046, y: 128, height: 102, turn: 5 },
  { code: 'np', x: 1096, y: 306, height: 115, turn: -4, shaped: true },
  { code: 'za', x: 1030, y: 482, height: 98, turn: 3 },
];
/** The least room round a flag: to the picture's edge, to the middle square and to the next flag. */
const FLAG_ROOM = 24;
/** Where the page finds a flag: a route answers it from the country data. */
const FLAG_URL = '/__store/flag-';

test('link preview', async ({ page }) => {
  const sky = await openStage(page);
  await page.route(`**${FLAG_URL}*.svg`, (route) => {
    const code = /flag-([a-z]{2})\.svg$/.exec(route.request().url())![1]!;
    return route.fulfill({ path: flagFile(code) });
  });
  // The square a cropping app keeps.
  const square = { left: (width - height) / 2, side: height };
  // The words, the flags and the art laid out; where the words end, for the bird to stand under them, and where each flag is.
  const { below, boxes } = await page.evaluate(
    async ({ background, flags, flagUrl, name, source, square, tagline }) => {
      const margin = { top: 46, side: 40, gap: 10 };
      const stage = document.createElement('div');
      Object.assign(stage.style, { position: 'fixed', inset: '0', overflow: 'hidden', background });
      const text = (tag: string, words: string, size: number, weight: number) => {
        const element = Object.assign(document.createElement(tag), { textContent: words });
        Object.assign(element.style, {
          position: 'absolute',
          left: '0',
          right: '0',
          margin: '0',
          textAlign: 'center',
          fontFamily: 'var(--font-sans)',
          color: 'var(--ink)',
          fontWeight: String(weight),
          fontSize: `${size}px`,
          letterSpacing: '-0.02em',
          // The line's box holds the descenders (the g's), so nothing is cut at its foot.
          lineHeight: '1.15',
          whiteSpace: 'nowrap',
        });
        return element;
      };
      const h1 = text('h1', name, 100, 900);
      const line = text('p', tagline, 100, 700);
      const img = Object.assign(document.createElement('img'), { id: 'art', src: source, alt: '' });
      Object.assign(img.style, { position: 'absolute', maxWidth: 'none' });
      const pieces = flags.map(({ code, x, y, height: tall, turn, shaped }) => {
        const piece = document.createElement('div');
        piece.className = 'flag-piece';
        if (shaped) piece.dataset['shaped'] = '';
        const flag = Object.assign(document.createElement('img'), { src: `${flagUrl}${code}.svg`, alt: '' });
        Object.assign(flag.style, { display: 'block', height: `${tall}px`, width: 'auto' });
        piece.append(flag);
        // The room for the edge and the ledge, which the app's FlagImage keeps too.
        const padding = '1px 1px calc(1px + var(--piece-depth))';
        Object.assign(piece.style, { position: 'absolute', padding, left: `${x}px`, top: `${y}px`, translate: '-50% -50%', rotate: `${turn}deg` });
        return { piece, flag };
      });
      stage.append(...pieces.map(({ piece }) => piece), img, h1, line);
      document.body.replaceChildren(stage);
      await Promise.all([img, ...pieces.map(({ flag }) => flag)].map((image) => image.decode()));
      await document.fonts.ready;
      // The name as wide as the square holds, the line under it on one line, each measured by its words, not its box.
      const room = square.side - 2 * margin.side;
      const wide = (element: HTMLElement) => {
        const words = document.createRange();
        words.selectNodeContents(element);
        return words.getBoundingClientRect().width;
      };
      h1.style.fontSize = `${Math.min(128, (100 * room) / wide(h1))}px`;
      line.style.fontSize = `${Math.min(44, (100 * room) / wide(line))}px`;
      // Read at 300 px wide, a quarter of this: smaller than that, and it is a smudge.
      if (parseFloat(line.style.fontSize) < 36) throw new Error(`"${tagline}" is too long for one line in the middle square`);
      h1.style.top = `${margin.top}px`;
      line.style.top = `${margin.top + h1.offsetHeight + margin.gap - 8}px`;
      // The edge and the ledge are the app's own (styles.css): a class renamed there would leave the flags bare on the sky.
      const isRaised = ({ piece, flag }: (typeof pieces)[number]) =>
        'shaped' in piece.dataset ? getComputedStyle(flag).filter !== 'none' : getComputedStyle(piece, '::before').boxShadow !== 'none';
      if (!pieces.every(isRaised)) throw new Error('The app has no raised flag (`.flag-piece`) any more');
      const boxes = pieces.map(({ piece }) => {
        const { left, top, right, bottom } = piece.getBoundingClientRect();
        return { left, top, right, bottom };
      });
      return { below: line.offsetTop + line.offsetHeight, boxes };
    },
    { background: summerSky(sky), flags: FLAGS, flagUrl: FLAG_URL, name: SITE.name, source: ART_URL, square, tagline: SITE.tagline },
  );
  // Each flag stands clear at its side of the middle square, which holds the words and the bird.
  for (const [index, box] of boxes.entries()) {
    const { code } = FLAGS[index]!;
    const isBeside = box.right + FLAG_ROOM <= square.left || box.left - FLAG_ROOM >= square.left + square.side;
    const isInside = box.left >= FLAG_ROOM && box.top >= FLAG_ROOM && box.right <= width - FLAG_ROOM && box.bottom <= height - FLAG_ROOM;
    if (!isBeside || !isInside) throw new Error(`The flag ${code} is too near the picture's edge or its middle`);
    const isApart = (other: typeof box) =>
      box.right + FLAG_ROOM <= other.left || other.right + FLAG_ROOM <= box.left || box.bottom + FLAG_ROOM <= other.top || other.bottom + FLAG_ROOM <= box.top;
    if (!boxes.every((other) => other === box || isApart(other))) throw new Error(`The flag ${code} is too near another`);
  }
  // The bird under the line, down to the globe, its wings and flag in the middle.
  const bird = birdIn(height, below + 14, { center: width / 2 });
  if (bird.wings.left < square.left || bird.wings.right > square.left + square.side) throw new Error('The bird is wider than the middle square');
  await page.evaluate(({ box }) => {
    Object.assign(document.getElementById('art')!.style, { width: `${box.width}px`, left: `${box.left}px`, top: `${box.top}px` });
  }, bird);
  await page.screenshot({ path: `${out}/og.png`, animations: 'disabled' });
});

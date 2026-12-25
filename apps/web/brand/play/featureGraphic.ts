import { test } from '@playwright/test';
import { inLocale } from '../../e2e/support/game.ts';
import { requestedLocales, requestedOut, requestedWhole } from './request.ts';
import { ART_URL, birdIn, openStage } from './stage.ts';

/**
 * Play's feature graphic, 1024 by 500: the launch art's bird, flag and globe on the right, the game's name on the left. Drawn on the
 * built game's own page (`stage.ts`), so the name is in the app's font and ink, on the brand's sky.
 */
const out = requestedOut();
/** The picture's margins, inside which Play may cut or lay its own things over it, and the gap between the name and the bird. */
const MARGIN = { top: 40, side: 90, gap: 24 };
const SIZE = { width: 1024, height: 500 };
/** The bird from the top margin down, the flag's edge at the right one. */
const BIRD = birdIn(SIZE.height, MARGIN.top, { right: SIZE.width - MARGIN.side });

// Made with a locale's every picture; a run that remakes some of its screenshots (`store.sh --shots`) leaves it as it was.
for (const locale of requestedWhole() ? requestedLocales() : []) {
  test(`feature graphic, ${locale}`, { tag: `@${locale}` }, async ({ page }) => {
    const sky = await openStage(page);
    // The name as the app writes it, without the places it may break.
    const name = inLocale(locale).t('common.appName').replaceAll('\u00AD', '');
    await page.evaluate(
      async ({ bird, margin, name, sky, source }) => {
        const stage = document.createElement('div');
        Object.assign(stage.style, { position: 'fixed', inset: '0', overflow: 'hidden' });
        const img = Object.assign(document.createElement('img'), { src: source, alt: '' });
        const h1 = Object.assign(document.createElement('h1'), { textContent: name });
        Object.assign(img.style, { position: 'absolute', maxWidth: 'none' });
        Object.assign(h1.style, {
          position: 'absolute',
          margin: '0',
          top: '0',
          bottom: '0',
          display: 'flex',
          alignItems: 'center',
          fontFamily: 'var(--font-sans)',
          color: 'var(--ink)',
          fontWeight: '900',
          letterSpacing: '-0.02em',
          lineHeight: '1',
          whiteSpace: 'nowrap',
        });
        stage.append(img, h1);
        document.body.replaceChildren(stage);
        await img.decode();
        Object.assign(img.style, { width: `${bird.box.width}px`, left: `${bird.box.left}px`, top: `${bird.box.top}px` });
        // The brand's sky behind it all.
        stage.style.background = sky;
        // The name as large as the room left of the wings holds.
        const room = bird.wings.left - margin.gap - margin.side;
        h1.style.left = `${margin.side}px`;
        h1.style.fontSize = '100px';
        h1.style.fontSize = `${Math.min(120, (100 * room) / h1.scrollWidth)}px`;
      },
      { bird: BIRD, margin: MARGIN, name, sky, source: ART_URL },
    );
    await page.screenshot({ path: `${out}/${locale}/feature-graphic.png`, animations: 'disabled' });
  });
}

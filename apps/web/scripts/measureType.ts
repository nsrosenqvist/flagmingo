/**
 * Measures the type the tests set names in, in Chromium, one character at a time: the question bar's (Inter, bold, 22 px: `--question`
 * at a 360 px phone) into test/support/questionType.json, and a pairs card's name (`NAME_TYPE`: Inter, semibold, 16 px) into
 * test/support/cardType.json. `locales.test.ts` reads them to wrap every language's questions as the bar does, and `pairsNames.test.ts`
 * every name as a card does. Run it again when the font, the bar's or the card's type, or the alphabets the languages use change:
 *
 *   node scripts/measureType.ts   (in apps/web)
 *
 * It measures the characters of Inter's Latin, Greek and Cyrillic subsets and the punctuation the languages quote and ask with, and a
 * few whole lines, so a test can check that a line is as wide as its characters (Inter's kerning moves it by little). Widths keep their
 * fractions of a pixel: summed in whole pixels, a name a phone needs 88.5 px for passed as 88.
 *
 * The room the bar leaves its words is not measured here: that is the app's own layout, which needs the app built and served, and the
 * bar's tests and the shots of docs/ui.md's languages check it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const css = new URL('../node_modules/@fontsource-variable/inter/wght.css', import.meta.url);
const inlined = readFileSync(css, 'utf8').replaceAll(
  /url\(\.\/(files\/[^)]+)\)/g,
  (_, file: string) => `url(data:font/woff2;base64,${readFileSync(new URL(file, css)).toString('base64')})`,
);

const range = (from: number, to: number): string[] => Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));
const CHARACTERS = [
  ...range(0x20, 0x7e), // Basic Latin
  ...range(0xa0, 0x24f), // Latin-1 and Latin Extended-A and -B
  ...range(0x370, 0x3ff), // Greek
  ...range(0x400, 0x4ff), // Cyrillic
  ...range(0x2010, 0x203a), // dashes, quotes, the ellipsis
  '\u202f', // the narrow no-break space French sets before "?"
].filter((character) => !/\p{Cn}|\p{Cc}/u.test(character));

/** Each type, where its widths go, and lines measured whole, to see how far the characters' sum is from the page's own width. */
const TYPES = [
  {
    font: '700 22px "Inter Variable"',
    out: 'questionType.json',
    lines: [
      'Which flag does the Democratic Republic of the Congo have?',
      'Vilken flagga har Centralafrikanska republiken?',
      'Βρες τη σημαία: Άγιος Βικέντιος και Γρεναδίνες.',
      'Оцвети знамето: Демократична република Конго.',
      'Kannst du die Flagge von Saint Vincent und die Grenadinen ausmalen?',
      'Fejn hi r-Repubblika Demokratika tal-Kongo?',
    ],
  },
  {
    font: '600 16px "Inter Variable"',
    out: 'cardType.json',
    lines: ['Bosnia and Herzegovina', 'Centralafrikanska republiken', 'Демократична република Конго', 'Άγιος Βικέντιος και Γρεναδίνες', 'Poblacht na hÉireann'],
  },
];

/** How many times as large the type is measured. */
const SCALE = 10;

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(`<style>${inlined}</style>`);
  for (const { font, out, lines } of TYPES) {
    const measured = await page.evaluate(
      async ({ font, characters, lines, SCALE }) => {
        await Promise.all(['A', 'Ā', 'Ω', 'Ж', '„'].map((sample) => document.fonts.load(font, sample)));
        const context = document.createElement('canvas').getContext('2d')!;
        // At a size a screen uses, Chromium's canvas gives each character a whole pixel ("a" 9): measured ten times as large and divided,
        // a width keeps its fraction, as a phone that places text between pixels draws it.
        context.font = font.replace(/(\d+)px/, (_, size: string) => `${Number(size) * SCALE}px`);
        const width = (text: string) => Math.round((context.measureText(text).width / SCALE) * 1000) / 1000;
        return {
          characters: Object.fromEntries(characters.map((character) => [character, width(character)])),
          sentences: Object.fromEntries(lines.map((line) => [line, width(line)])),
        };
      },
      { font, characters: CHARACTERS, lines, SCALE },
    );
    writeFileSync(new URL(`../test/support/${out}`, import.meta.url), `${JSON.stringify({ font, ...measured }, null, 2)}\n`);
    console.log(`${CHARACTERS.length} characters and ${lines.length} lines measured in ${font}`);
  }
} finally {
  await browser.close();
}

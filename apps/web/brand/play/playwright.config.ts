import { defineConfig } from '@playwright/test';
import { CHROMIUM_LAUNCH } from '../../e2e/chromium.ts';

/**
 * Google Play's pictures of the game, run by `../store.sh` (the brand README), never by the e2e suite. It serves the build that store.sh
 * makes, with the test hooks in it, on a port of its own.
 */
const { STORE_APP, STORE_PORT } = process.env;
// store.sh keeps the defaults: the build, its port and the locales come from it, never from here.
if (!STORE_APP) throw new Error('STORE_APP: the build to serve. Run ../store.sh, which makes one.');
if (!STORE_PORT) throw new Error('STORE_PORT: the port to serve it on. Run ../store.sh, which picks it.');

/** A tablet or phone held upright, 9:16 as Play wants it: its width in CSS pixels, and the device pixels per CSS pixel. */
const upright = (width: number, scale: number, isMobile: boolean) => ({
  viewport: { width, height: (width * 16) / 9 },
  deviceScaleFactor: scale,
  isMobile,
  hasTouch: true,
});

export default defineConfig({
  testDir: '.',
  // Each locale's screens are taken one after another in one page; locales and devices run side by side.
  fullyParallel: true,
  workers: 3,
  retries: 0,
  timeout: 120_000,
  // The list as it goes, and a report beside the build that store.sh reads for the locales made in full (finished.ts): each test is
  // tagged with its locale.
  reporter: [['list'], ['json', { outputFile: `${STORE_APP}/../results.json` }]],
  outputDir: `${STORE_APP}/../results`,
  use: {
    baseURL: `http://localhost:${STORE_PORT}`,
    colorScheme: 'light',
    // Nothing moves, so a picture is never taken mid-animation; the end's confetti alone is played and stopped where it stands (screens.ts).
    contextOptions: { reducedMotion: 'reduce' },
    // The build's service worker would keep its own copy between runs.
    serviceWorkers: 'block',
    launchOptions: CHROMIUM_LAUNCH,
  },
  projects: [
    // 414 by 736 CSS pixels, three device pixels each: 1242 by 2208. Only the phone's shots are captioned (`metadata.captioned`, read by
    // screens.ts): Play asks for no text on tablet screenshots beyond the app's own, which its pages may cut off.
    { name: 'phone', testMatch: 'screens.ts', use: upright(414, 3, true), metadata: { captioned: true } },
    // A 7-inch tablet is about 600 CSS pixels wide, a 10-inch one 800: 1206 by 2144, and 1620 by 2880. The screen bare, filling the picture.
    { name: 'tablet-7', testMatch: 'screens.ts', use: upright(603, 2, true) },
    { name: 'tablet-10', testMatch: 'screens.ts', use: upright(810, 2, true) },
    { name: 'feature-graphic', testMatch: 'featureGraphic.ts', use: { viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 } },
  ],
  webServer: {
    command: `pnpm exec vite preview --port ${STORE_PORT} --strictPort --outDir ${STORE_APP}`,
    cwd: '../..',
    url: `http://localhost:${STORE_PORT}`,
    // Another program on the port is never taken for ours.
    reuseExistingServer: false,
  },
});

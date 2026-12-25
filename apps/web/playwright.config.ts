import { defineConfig, devices } from '@playwright/test';
import { E2E_ORIGIN, E2E_PORT } from './e2e/origin.ts';
import { CHROMIUM_LAUNCH } from './e2e/chromium.ts';

const { CI, E2E_PREVIEW } = process.env;

/** End to end against the real build, the map drawn in software. Run by the coordinator alone (skill `flags-e2e`). */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // One retry on CI's loaded runners; a test that needed it is still reported as flaky.
  retries: CI ? 1 : 0,
  reporter: CI ? 'github' : 'list',
  use: {
    baseURL: E2E_ORIGIN,
    trace: 'retain-on-failure',
    // Nothing moves, so what a test looks at is there at once. Players who ask for less motion take the same path.
    contextOptions: { reducedMotion: 'reduce' },
    // The build's service worker would serve what a test routes (`page.route`) from its own copy.
    serviceWorkers: 'block',
    launchOptions: CHROMIUM_LAUNCH,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // One device pixel per CSS pixel: the layout and the touch are the phone's, and software draws the map seven times faster.
    { name: 'mobile', use: { ...devices['Pixel 7'], deviceScaleFactor: 1 } },
  ],
  // E2E_PREVIEW=1 serves a build made for the suite (VITE_TEST_HOOKS=true vite build); else the dev server.
  webServer: {
    command: `pnpm exec vite${E2E_PREVIEW ? ' preview' : ''} --port ${E2E_PORT} --strictPort`,
    url: E2E_ORIGIN,
    reuseExistingServer: !CI,
    env: { VITE_TEST_HOOKS: 'true' },
  },
});

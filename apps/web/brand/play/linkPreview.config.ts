import { defineConfig } from '@playwright/test';
import { SITE } from '../../vite.site.ts';
import play from './playwright.config.ts';

/**
 * The site's link preview (`linkPreview.ts`), run by `../link-preview.sh` (the brand README): Play's setup, its build served on a port
 * of its own, with this one picture for its only project.
 */
export default defineConfig({
  ...play,
  projects: [
    { name: 'link-preview', testMatch: 'linkPreview.ts', use: { viewport: { width: SITE.image.width, height: SITE.image.height }, deviceScaleFactor: 1 } },
  ],
});

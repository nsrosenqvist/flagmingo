import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { offlineCopy } from './vite.offline.ts';
import { ONLINE_ONLY, site } from './vite.site.ts';
import { siteHeaders } from './vite.siteHeaders.ts';
import { TEST_HOOK } from './vite.testHooks.ts';
import '../../vitest.tmpdir.ts'; // puts Vitest's temp folder on disk when /tmp is RAM (see the file)

/** What the e2e suite does through `window` must not ship: the build fails if it is left in one that isn't for the suite. */
function noTestHooks(): Plugin {
  let isForTests = false;
  return {
    name: 'no-test-hooks',
    apply: 'build',
    configResolved: ({ env }) => void (isForTests = env['VITE_TEST_HOOKS'] === 'true'),
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (!isForTests && file.type === 'chunk' && TEST_HOOK.test(file.code)) this.error(`${file.fileName} has a test hook in it`);
      }
    },
  };
}

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    noTestHooks(),
    // The page's description, link preview and structured data, and robots.txt and the sitemap.
    site(),
    // The service worker that keeps the whole build for an installed app to play offline (src/infrastructure/offline).
    offlineCopy('src/infrastructure/offline/sw.ts', ONLINE_ONLY),
    siteHeaders(new URL('./public/_headers', import.meta.url)),
  ],
  // vue-i18n build flags: Composition API only.
  define: { __VUE_I18N_FULL_INSTALL__: true, __VUE_I18N_LEGACY_API__: false, __INTLIFY_PROD_DEVTOOLS__: false },
  // MapLibre's worker is an ES module importing a shared chunk.
  worker: { format: 'es' },
  // `apps/api` serves the Worker on 8887.
  server: { port: 5184, proxy: { '/api': 'http://localhost:8887' } },
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 1500,
    // MapLibre is most of the app and rarely changes: in a file of its own it stays cached across releases.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'maplibre', test: /node_modules[\\/].*maplibre-gl/ }] } } },
  },
  test: {
    environment: 'happy-dom',
    include: ['test/**/*.test.ts'],
    // The languages most tests show, fetched before a test, as the app fetches the player's before it starts (see the file).
    setupFiles: ['test/setup.ts'],
    // Removes the temp folder Vitest leaves behind after each run (see the file).
    globalSetup: ['../../vitest.tmpdir.ts'],
    coverage: {
      include: ['src/**/*.{ts,vue}'],
      // What only starts the app, or the service worker, with what the browser gives them.
      exclude: ['src/main.ts', 'src/infrastructure/offline/sw.ts'],
      thresholds: { lines: 90, functions: 85, branches: 80, statements: 90 },
    },
  },
});

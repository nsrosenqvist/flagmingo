import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The Android app (docs/adr/0001, skill flags-android). The one place for the app's id and name: Gradle reads both from here
 * (android/app/build.gradle), so each stays a plain quoted string on its own line.
 *
 * The id is the domain's, flagmingo.app, turned around (docs/adr/0004-name-and-brand.md). After the first release on Google Play it can
 * never change.
 */
const config: CapacitorConfig = {
  appId: 'app.flagmingo',
  appName: 'Flagmingo',
  webDir: 'dist',
  server: { androidScheme: 'https' },
  // No backgroundColor: the WebView's color until the page is drawn is the page's, light or dark, which MainActivity sets from
  // @color/page (one value here would be the light page's in dark mode too).
  // 'debug' logs in debug builds alone. WebView debugging follows the build too, as long as nothing is set for it here.
  loggingBehavior: 'debug',
  plugins: {
    // The page keeps clear of the system bars itself (env(safe-area-inset-*) in styles.css), drawn under them from the first frame.
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover' },
  },
};

export default config;

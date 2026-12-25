/**
 * Takes the site's own files out of the Android app's copy of the build: the link preview, robots.txt and the sitemap (`ONLINE_ONLY`,
 * vite.site.ts), which only a visitor of the site reads and the app never asks for. Capacitor copies all of `dist` into the app
 * (capacitor.config.ts, `webDir`), so this runs after it, as Capacitor's hooks in package.json:
 *
 *   capacitor:copy:after, capacitor:sync:after   node scripts/appFiles.ts
 *
 * Both, as `cap copy` runs alone and `cap sync` swallows a failed copy hook. It fails when the app's copy has no page, or one of the files
 * can't be removed.
 */
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ONLINE_ONLY } from '../vite.site.ts';

/** Where `cap copy` writes the build in the Android project (Capacitor's default). */
export const ANDROID_WEB_FOLDER = 'android/app/src/main/assets/public';

/** Removes `files` from the app's copy of the build in `folder` (a file it can't remove throws); what is wrong with the folder, one line each. */
export function leaveOut(folder: string, files: readonly string[] = ONLINE_ONLY): string[] {
  if (!existsSync(join(folder, 'index.html'))) return [`${folder} holds no build: run cap copy first`];
  for (const file of files) rmSync(join(folder, file), { force: true });
  return [];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const platform = process.env['CAPACITOR_PLATFORM_NAME'] ?? 'android';
  if (platform !== 'android') throw new Error(`no folder known for the platform ${platform}`);
  const problems = leaveOut(join(fileURLToPath(new URL('..', import.meta.url)), ANDROID_WEB_FOLDER));
  for (const problem of problems) console.error(`✗ ${problem}`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}

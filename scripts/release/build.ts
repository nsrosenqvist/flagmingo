/** What a build for players must be before it is released: free of the e2e suite's hooks, and within Cloudflare's free plan. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { TEST_HOOK } from '../../apps/web/vite.testHooks.ts';

/** Workers Free, https://developers.cloudflare.com/workers/platform/limits/#static-assets (read 2026-12-25). */
export const FREE_PLAN = { files: 20_000, fileBytes: 25 * 1024 * 1024 } as const;
/** What the game can't start or update without, the headers Cloudflare reads, and what a search engine and a shared link read (the old link preview's redirect too). */
const NEEDED = ['index.html', 'sw.js', 'manifest.webmanifest', '_headers', '_redirects', 'robots.txt', 'sitemap.xml', 'og.jpg'];

export interface BuildFile {
  readonly path: string;
  readonly bytes: number;
}

export function filesOf(dist: string): BuildFile[] {
  if (!existsSync(dist)) return [];
  return readdirSync(dist, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => ({ path: relative(dist, path), bytes: statSync(path).size }))
    .toSorted((a, b) => a.path.localeCompare(b.path));
}

/** Why this build can't be released, one line each. */
export function buildProblems(dist: string, files: readonly BuildFile[] = filesOf(dist), limits: { files: number; fileBytes: number } = FREE_PLAN): string[] {
  const problems = NEEDED.filter((needed) => !files.some(({ path }) => path === needed)).map((needed) => `the build has no ${needed}`);
  if (files.length > limits.files) problems.push(`${files.length} files: the free plan takes ${limits.files}`);
  for (const { path, bytes } of files) {
    if (bytes > limits.fileBytes) problems.push(`${path} is ${megabytes(bytes)}: the free plan takes ${megabytes(limits.fileBytes)} a file`);
  }
  return [...problems, ...hookProblems(dist, files)];
}

/** The files of a build that hold the e2e suite's hooks: the site's (above), or the Android app's copy of it (apk.ts). */
export function hookProblems(dist: string, files: readonly BuildFile[]): string[] {
  return files
    .filter(({ path }) => /\.(?:js|html)$/.test(path) && TEST_HOOK.test(readFileSync(join(dist, path), 'utf8')))
    .map(({ path }) => `${path} has a test hook in it`);
}

/** One value for every file's name and content: the same before and after an upload, or something else wrote the build. */
export function digestOf(dist: string): string {
  const digest = createHash('sha256');
  for (const { path } of filesOf(dist))
    digest.update(
      `${path}\0${createHash('sha256')
        .update(readFileSync(join(dist, path)))
        .digest('hex')}\n`,
    );
  return digest.digest('hex');
}

export const megabytes = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

export function buildSummary(files: readonly BuildFile[]): string {
  const largest = files.reduce((a, b) => (b.bytes > a.bytes ? b : a));
  const total = files.reduce((sum, { bytes }) => sum + bytes, 0);
  return `${files.length} files, ${megabytes(total)}; the largest is ${largest.path}, ${megabytes(largest.bytes)}`;
}

// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { leaveOut } from '../scripts/appFiles.ts';
import { ONLINE_ONLY } from '../vite.site.ts';

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'flags-app-files-'));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe('the Android app’s copy of the build', () => {
  it('keeps the game and leaves the site’s own files out', () => {
    for (const file of ['index.html', 'sw.js', 'assets/index-a1.js', ...ONLINE_ONLY]) {
      mkdirSync(join(folder, file, '..'), { recursive: true });
      writeFileSync(join(folder, file), '');
    }
    expect(leaveOut(folder)).toEqual([]);
    expect(ONLINE_ONLY.filter((file) => existsSync(join(folder, file)))).toEqual([]);
    expect(['index.html', 'sw.js', 'assets/index-a1.js'].every((file) => existsSync(join(folder, file)))).toBe(true);
    // Again, with nothing left to take out.
    expect(leaveOut(folder)).toEqual([]);
  });

  it('fails where there is no copy of a build', () => {
    expect(leaveOut(join(folder, 'missing'))).toEqual([`${join(folder, 'missing')} holds no build: run cap copy first`]);
  });

  it('fails when a file can’t be taken out', () => {
    writeFileSync(join(folder, 'index.html'), '');
    mkdirSync(join(folder, 'robots.txt', 'inside'), { recursive: true });
    expect(() => leaveOut(folder, ['robots.txt'])).toThrow('robots.txt');
  });

  it('runs after every copy into the app, `cap sync`’s too', () => {
    const { scripts } = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(scripts['capacitor:copy:after']).toBe('node scripts/appFiles.ts');
    expect(scripts['capacitor:sync:after']).toBe('node scripts/appFiles.ts');
  });
});

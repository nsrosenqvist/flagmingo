import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { diskTmpDir, tmpIsRam } from '../../../vitest.tmpdir.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

const RAM = ['/dev/nvme0n1p2 / btrfs rw,noatime 0 0', 'tmpfs /tmp tmpfs rw,noatime,inode64 0 0', 'tmpfs /run tmpfs rw 0 0'].join('\n');
const DISK = ['/dev/nvme0n1p2 / ext4 rw,noatime 0 0', 'tmpfs /run tmpfs rw 0 0', 'tmpfs /dev/shm tmpfs rw 0 0'].join('\n');

describe('vitest.tmpdir.ts', () => {
  it('moves the temp folder to ~/.cache/vitest-tmp only when none is set and /tmp is RAM, on Linux', () => {
    expect(diskTmpDir({}, 'linux', RAM, '/home/a')).toBe('/home/a/.cache/vitest-tmp');
    expect(diskTmpDir({ TMPDIR: '' }, 'linux', RAM, '/home/a')).toBe('/home/a/.cache/vitest-tmp');
    expect(diskTmpDir({}, 'linux', DISK, '/home/a')).toBeUndefined();
    expect(diskTmpDir({}, 'darwin', RAM, '/Users/a')).toBeUndefined();
    for (const name of ['TMPDIR', 'TMP', 'TEMP']) expect(diskTmpDir({ [name]: '/scratch' }, 'linux', RAM, '/home/a'), name).toBeUndefined();
  });

  it('reads /tmp from the mounts: its own mount, the last one winning, else the root’s', () => {
    expect(tmpIsRam(RAM)).toBe(true);
    expect(tmpIsRam(DISK)).toBe(false);
    expect(tmpIsRam('tmpfs / tmpfs rw 0 0')).toBe(true);
    expect(tmpIsRam(`${RAM}\n/dev/sdb1 /tmp xfs rw 0 0`)).toBe(false);
    expect(tmpIsRam('tmpfs /tmpx tmpfs rw 0 0\n/dev/sda1 / ext4 rw 0 0')).toBe(false);
    expect(tmpIsRam('')).toBe(false);
  });

  it('is every Vitest config’s globalSetup, and imported, so it acts before Vitest picks its temp folder', () => {
    const listing = ['ls-files', '--cached', '--others', '--exclude-standard', '*vitest*.config.ts', '*vite.config.ts'];
    const configs = execFileSync('git', listing, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
    const problems = configs.flatMap((config) => {
      const text = readFileSync(join(root, config), 'utf8');
      const setup = /globalSetup: \[[^\]]*vitest\.tmpdir\.ts'/.test(text);
      const imported = /^import '(?:\.\.\/)+vitest\.tmpdir\.ts';/m.test(text);
      return [...(setup ? [] : [`${config}: no globalSetup`]), ...(imported ? [] : [`${config}: no import`])];
    });
    expect(configs.length).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });
});

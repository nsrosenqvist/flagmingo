// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Script } from 'node:vm';
import type { Rolldown } from 'vite';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { SERVICE_WORKER_FILE } from '../src/infrastructure/offline/offlineProtocol.ts';
import { HOST_FILES, offlineBuild, offlineCopy, workerScript } from '../vite.offline.ts';

const BUILT = new Map<string, string>([
  ['index.html', '<!doctype html>'],
  ['assets/index-a1.js', 'app'],
  ['assets/shapes-b2.js', 'shapes'],
  ['assets/maplibre-gl-worker-c3.js', 'worker'],
  ['assets/right-d4.mp3', 'sound'],
  ['assets/index-a1.js.map', '{}'],
  ...HOST_FILES.map((file): [string, string] => [file, 'for the host']),
]);

describe('the build the service worker keeps', () => {
  it('is every file served: the page at `/`, and not the host’s files or source maps', () => {
    expect(HOST_FILES).toEqual(['_headers', '_redirects', '_routes.json', '.assetsignore']);
    expect(offlineBuild(BUILT, 'sw').files).toEqual([
      '/assets/index-a1.js',
      '/assets/maplibre-gl-worker-c3.js',
      '/assets/right-d4.mp3',
      '/assets/shapes-b2.js',
      '/',
    ]);
  });

  it('has a version that changes with a served file’s contents or the worker’s code, and with nothing else', () => {
    const { version } = offlineBuild(BUILT, 'sw');
    expect(offlineBuild(new Map([...BUILT].toReversed()), 'sw').version).toBe(version);
    expect(offlineBuild(new Map([...BUILT, ['_headers', 'other']]), 'sw').version).toBe(version);
    expect(offlineBuild(new Map([...BUILT, ['index.html', '<!doctype html><title>New</title>']]), 'sw').version).not.toBe(version);
    expect(offlineBuild(new Map([...BUILT, ['icon.svg', '<svg/>']]), 'sw').version).not.toBe(version);
    expect(offlineBuild(BUILT, 'sw2').version).not.toBe(version);
  });

  it('leaves out the files only a visitor online asks for, from the list and the version', () => {
    const online = new Map([...BUILT, ['og.png', 'png'], ['robots.txt', 'User-agent: *']]);
    expect(offlineBuild(online, 'sw', ['og.png', 'robots.txt'])).toEqual(offlineBuild(BUILT, 'sw'));
  });
});

describe('the worker’s script', () => {
  const chunk = (code: string, imports: string[] = [], dynamicImports: string[] = []) =>
    ({ type: 'chunk', code, imports, dynamicImports }) as unknown as Rolldown.OutputChunk;
  const asset = { type: 'asset' } as Rolldown.OutputAsset;

  it('is the one chunk built', () => {
    expect(workerScript([chunk('serveOffline(self,__FLAGS_OFFLINE_BUILD__)'), asset])).toBe('serveOffline(self,__FLAGS_OFFLINE_BUILD__)');
  });

  it.each([
    ['wasn’t built', [asset], 'was built as 0 chunks'],
    ['was split in two', [chunk('__FLAGS_OFFLINE_BUILD__'), chunk('b')], 'was built as 2 chunks'],
    ['imports another chunk', [chunk('__FLAGS_OFFLINE_BUILD__', ['a.js'])], 'imports a.js'],
    ['loads one later', [chunk('__FLAGS_OFFLINE_BUILD__', [], ['b.js'])], 'imports b.js'],
    ['has no place for the build', [chunk('serveOffline(self)')], 'has 0 places'],
    ['has two', [chunk('__FLAGS_OFFLINE_BUILD__;__FLAGS_OFFLINE_BUILD__')], 'has 2 places'],
  ])('fails where the worker %s, which a browser can’t load as a service worker', (_case, output, message) => {
    expect(() => workerScript(output)).toThrow(message);
  });
});

describe('the plugin', () => {
  const publicDir = mkdtempSync(join(tmpdir(), 'offline-public-'));
  mkdirSync(join(publicDir, 'icons'));
  writeFileSync(join(publicDir, 'manifest.webmanifest'), '{}');
  writeFileSync(join(publicDir, 'icons', 'icon-192.png'), 'png');
  writeFileSync(join(publicDir, '_headers'), '/*');
  afterAll(() => rmSync(publicDir, { recursive: true }));

  const BUNDLE = {
    'index.html': { type: 'asset', fileName: 'index.html', source: '<!doctype html>' },
    'assets/index-a1.js': { type: 'chunk', fileName: 'assets/index-a1.js', code: 'app' },
    'assets/maplibre-gl-worker-c3.js': { type: 'asset', fileName: 'assets/maplibre-gl-worker-c3.js', source: 'worker' },
  };
  type Context = { error(message: string): never; emitFile(file: { type: string; fileName: string; source: string }): void };
  type Handler = (this: Context, options: unknown, bundle: Record<string, unknown>) => Promise<void>;
  const generate = async (worker: string, bundle: Record<string, unknown> = BUNDLE, online: readonly string[] = []) => {
    const plugin = offlineCopy(worker, online);
    (plugin.configResolved as (config: { root: string; publicDir: string }) => void)({ root: join(import.meta.dirname, '..'), publicDir });
    const context = {
      error: vi.fn((message: string) => {
        throw new Error(message);
      }) as Context['error'],
      emitFile: vi.fn<Context['emitFile']>(),
    };
    await (plugin.generateBundle as { handler: Handler }).handler.call(context, {}, bundle);
    return context.emitFile;
  };

  it('adds the worker at the root, as one classic script with what Vite emitted and what `public` holds written in', async () => {
    const emitFile = await generate('src/infrastructure/offline/sw.ts');
    expect(emitFile).toHaveBeenCalledOnce();
    const [{ type, fileName, source }] = emitFile.mock.calls[0]!;
    expect({ type, fileName }).toEqual({ type: 'asset', fileName: SERVICE_WORKER_FILE });
    expect(() => new Script(source)).not.toThrow();
    const build = JSON.parse(/\{"version":"[0-9a-f]{16}","files":\[[^\]]*\]\}/.exec(source)![0]) as { files: string[] };
    expect(build.files).toEqual(['/assets/index-a1.js', '/assets/maplibre-gl-worker-c3.js', '/icons/icon-192.png', '/', '/manifest.webmanifest']);
  }, 30_000);

  it('keeps no copy of the files it is told the game never asks for', async () => {
    const bundle = { ...BUNDLE, 'robots.txt': { type: 'asset', fileName: 'robots.txt', source: 'User-agent: *' } };
    const emitFile = await generate('src/infrastructure/offline/sw.ts', bundle, ['robots.txt', 'manifest.webmanifest']);
    const build = JSON.parse(/\{"version":"[0-9a-f]{16}","files":\[[^\]]*\]\}/.exec(emitFile.mock.calls[0]![0].source)![0]) as { files: string[] };
    expect(build.files).toEqual(['/assets/index-a1.js', '/assets/maplibre-gl-worker-c3.js', '/icons/icon-192.png', '/']);
  }, 30_000);

  it('fails the build where the worker can’t be built', async () => {
    await expect(generate('src/infrastructure/offline/missing.ts')).rejects.toThrow(/missing\.ts/);
  }, 30_000);

  it('fails the build where the app already has a file of the worker’s name', async () => {
    const bundle = { ...BUNDLE, [SERVICE_WORKER_FILE]: { type: 'chunk', fileName: SERVICE_WORKER_FILE, code: 'other' } };
    await expect(generate('src/infrastructure/offline/sw.ts', bundle)).rejects.toThrow(`${SERVICE_WORKER_FILE} is already a file of the build`);
  }, 30_000);
});

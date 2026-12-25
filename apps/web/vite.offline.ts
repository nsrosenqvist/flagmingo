import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { build, type Plugin, type Rolldown } from 'vite';
import { SERVICE_WORKER_FILE, type OfflineBuild } from './src/infrastructure/offline/offlineProtocol.ts';

/** Written in the worker's code in place of the build (`src/infrastructure/offline/sw.ts`). */
const PLACEHOLDER = '__FLAGS_OFFLINE_BUILD__';
/** In the build's folder for Cloudflare, which reads them itself and never serves them. */
export const HOST_FILES: readonly string[] = ['_headers', '_redirects', '_routes.json', '.assetsignore'];
/** Source maps are for a developer, and the host's files aren't served. */
const isServed = (file: string): boolean => !HOST_FILES.includes(file) && !file.endsWith('.map');

/**
 * What the worker keeps of a build's files (their paths in the build's folder): every one served but those only a visitor online asks
 * for (`online`: the link preview, robots.txt), and a version from their contents and the worker's own code, so that a change to either
 * is a new cache.
 */
export function offlineBuild(files: ReadonlyMap<string, string | Uint8Array>, worker: string, online: readonly string[] = []): OfflineBuild {
  const names = [...files.keys()].filter((file) => isServed(file) && !online.includes(file)).toSorted();
  const version = createHash('sha256').update(`${worker}\0`);
  for (const name of names) version.update(`${name}\0${createHash('sha256').update(files.get(name)!).digest('hex')}\n`);
  return { version: version.digest('hex').slice(0, 16), files: names.map((name) => (name === 'index.html' ? '/' : `/${name}`)) };
}

/** The worker's code, or why a browser couldn't load it: a service worker is one classic script, which imports nothing. */
export function workerScript(output: readonly (Rolldown.OutputChunk | Rolldown.OutputAsset)[]): string {
  const [chunk, ...more] = output.filter((file) => file.type === 'chunk');
  if (chunk === undefined || more.length > 0)
    throw new Error(`${SERVICE_WORKER_FILE} was built as ${more.length + Number(chunk !== undefined)} chunks, not one`);
  const { code, imports, dynamicImports } = chunk;
  const imported = [...imports, ...dynamicImports];
  if (imported.length > 0) throw new Error(`${SERVICE_WORKER_FILE} imports ${imported.join(', ')}`);
  const places = code.split(PLACEHOLDER).length - 1;
  if (places !== 1) throw new Error(`${SERVICE_WORKER_FILE} has ${places} places for the build, not one`);
  return code;
}

/**
 * Bundles the worker on its own, apart from the app's graph, so that it shares no chunk with the page. It takes none of the app's config
 * (`configFile: false`): no aliases, no `define`, no plugins, so the worker imports only its own folder's modules by relative path.
 */
async function bundleWorker(root: string, entry: string): Promise<string> {
  const result = await build({
    configFile: false,
    root,
    mode: 'production',
    logLevel: 'warn',
    publicDir: false,
    build: { write: false, emptyOutDir: false, rolldownOptions: { input: entry, output: { format: 'iife', entryFileNames: SERVICE_WORKER_FILE } } },
  });
  return workerScript((Array.isArray(result) ? result : [result as Rolldown.RolldownOutput]).flatMap(({ output }) => output));
}

/** Every file under `folder`, by its path from there. */
function filesUnder(folder: string, under = ''): [string, Buffer][] {
  return readdirSync(join(folder, under)).flatMap((name) => {
    const path = join(under, name);
    return statSync(join(folder, path)).isDirectory() ? filesUnder(folder, path) : [[path, readFileSync(join(folder, path))] as [string, Buffer]];
  });
}

/**
 * Adds the service worker at `/sw.js`, with the rest of the build written into it: everything Vite emitted (chunks, MapLibre's worker,
 * flags, sounds, fonts, the page) and everything copied from `public`, but the files in `online`, which the game never asks for. A new
 * release changes its bytes, and so the browser downloads it.
 */
export function offlineCopy(worker: string, online: readonly string[] = []): Plugin {
  let root = '';
  let publicDir: string | false = false;
  return {
    name: 'offline-copy',
    apply: 'build',
    enforce: 'post',
    /** What it leaves out, for the config's test to read. */
    api: { online },
    configResolved(config) {
      root = config.root;
      publicDir = config.publicDir === '' ? false : config.publicDir;
    },
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const script = await bundleWorker(root, worker).catch((error: Error) => this.error(error.message));
        const files = new Map<string, string | Uint8Array>(publicDir === false ? [] : filesUnder(publicDir));
        for (const file of Object.values(bundle)) files.set(file.fileName, file.type === 'chunk' ? file.code : file.source);
        if (files.has(SERVICE_WORKER_FILE)) return this.error(`${SERVICE_WORKER_FILE} is already a file of the build`);
        const [before, after] = script.split(PLACEHOLDER);
        this.emitFile({ type: 'asset', fileName: SERVICE_WORKER_FILE, source: before + JSON.stringify(offlineBuild(files, script, online)) + after });
      },
    },
  };
}

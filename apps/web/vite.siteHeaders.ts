import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** A rule of Cloudflare's `_headers`: a path and the headers it adds. */
export interface HeaderRule {
  readonly path: string;
  readonly headers: readonly (readonly [name: string, value: string])[];
}

/**
 * The rules of a `_headers` file, in the part of Cloudflare's syntax it may use here: a path (`/sw.js`) or a folder (`/assets/*`, `/*`
 * for every file), each followed by indented `Name: value` lines. A splat elsewhere, a `:placeholder`, a whole URL or a `! Name` that
 * removes a header would be read differently here than by Cloudflare, so it fails rather than mislead.
 */
export function headerRules(text: string): HeaderRule[] {
  const rules: { path: string; headers: [string, string][] }[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      const path = line.trim();
      if (!path.startsWith('/') || path.includes(':') || path.slice(0, -2).includes('*') || (path.endsWith('*') && !path.endsWith('/*'))) {
        throw new Error(`_headers: the dev server can't match ${path} as Cloudflare does`);
      }
      rules.push({ path, headers: [] });
      continue;
    }
    const colon = line.indexOf(':');
    const name = line.slice(0, colon).trim();
    if (colon < 0 || name.startsWith('!')) throw new Error(`_headers: the dev server can't apply "${line.trim()}" as Cloudflare does`);
    rules.at(-1)?.headers.push([name, line.slice(colon + 1).trim()]);
  }
  return rules;
}

const matches = (rule: string, path: string): boolean => (rule.endsWith('/*') ? path.startsWith(rule.slice(0, -1)) : path === rule);

/** The headers Cloudflare sends with `path`: those of every rule that matches it, a header two rules set joined with a comma. */
export function headersFor(rules: readonly HeaderRule[], path: string): Map<string, string> {
  const headers = new Map<string, string>();
  for (const [name, value] of rules.filter((rule) => matches(rule.path, path)).flatMap((rule) => rule.headers)) {
    const key = [...headers.keys()].find((known) => known.toLowerCase() === name.toLowerCase()) ?? name;
    headers.set(key, headers.has(key) ? `${headers.get(key)}, ${value}` : value);
  }
  return headers;
}

interface Server {
  readonly middlewares: {
    use(handler: (request: { readonly url?: string }, response: { setHeader(name: string, value: string): unknown }, next: () => void) => void): unknown;
  };
}

/** The dev and preview servers send what Cloudflare will from `file` (read at each request), so a blocked request shows here first. */
export function siteHeaders(file: URL): Plugin {
  const apply = (server: Server) => {
    server.middlewares.use((request, response, next) => {
      const rules = headerRules(readFileSync(file, 'utf8'));
      for (const [name, value] of headersFor(rules, new URL(request.url ?? '/', 'http://localhost').pathname)) response.setHeader(name, value);
      next();
    });
  };
  return { name: 'site-headers', configureServer: apply, configurePreviewServer: apply };
}

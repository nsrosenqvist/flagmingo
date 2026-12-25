import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Gh } from '../../../scripts/release/publish.ts';

/** GitHub as `gh` shows it to the release's scripts: its tags and releases, kept in `state`. What the scripts don't use, it refuses. */

export interface FakeRelease {
  id: number;
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  draft: boolean;
  published_at: string | null;
  files: Record<string, string>;
}
export interface FakeState {
  tags: Record<string, { commit: string; message: string }>;
  releases: FakeRelease[];
  /** The tag that /releases/latest leads to. */
  latest?: string | undefined;
  /** The start of a call that GitHub fails, with its answer. */
  broken?: { call: string; stderr: string } | undefined;
  /** Uploads arrive as other files. */
  isCutShort?: boolean;
  calls: string[];
}

export const sha256 = (text: string | Buffer): string => createHash('sha256').update(text).digest('hex');
export const emptyState = (): FakeState => ({ tags: {}, releases: [], calls: [] });

export function fakeGitHub(state: FakeState): Gh {
  const says = (value: unknown) => ({ status: 0, stdout: typeof value === 'string' ? value : JSON.stringify(value), stderr: '' });
  const fails = (stderr: string) => ({ status: 1, stdout: '', stderr });
  const shown = ({ files, ...release }: FakeRelease) => ({
    ...release,
    assets: Object.entries(files).map(([name, text]) => ({ name, digest: `sha256:${sha256(text)}` })),
  });

  function api(args: readonly string[]) {
    const fields: Record<string, string> = {};
    let path = '';
    let method: string | undefined;
    for (let i = 0; i < args.length; i++) {
      const arg = args[i]!;
      if (arg === '-f' || arg === '-F') {
        const [, name, value] = /^(\w+)=(.*)$/s.exec(args[++i]!)!;
        fields[name!] = value!;
      } else if (arg === '--method') method = args[++i];
      else if (!arg.startsWith('--')) path = arg.replace('repos/{owner}/{repo}/', '');
    }
    method ??= Object.keys(fields).length === 0 ? 'GET' : 'POST';
    const [what, id] = [path.replace(/[?/][^?/]*$/, ''), path.split('/').at(-1)!];
    const paged = args.includes('--slurp');

    if (path === 'graphql' && paged && fields['query']!.includes('refs(refPrefix: "refs/tags/"')) {
      const nodes = Object.entries(state.tags).map(([name, { commit, message }]) => ({
        name,
        target: { oid: `object-${name}`, message, target: { oid: commit } },
      }));
      return says([{ data: { repository: { refs: { nodes, pageInfo: { hasNextPage: false } } } } }]);
    }

    if (method === 'GET' && path === 'releases?per_page=100' && paged) return says([state.releases.map(shown)]);
    if (method === 'GET' && what === 'commits')
      return state.tags[id] === undefined ? fails('gh: No commit found (HTTP 422)') : says({ sha: state.tags[id].commit });
    if (method === 'GET' && what === 'releases') return says(shown(state.releases.find((each) => String(each.id) === id)!));
    if (method === 'POST' && path === 'git/tags') return says({ sha: `${fields['object']}\n${fields['message']}` });
    if (method === 'POST' && path === 'git/refs') {
      const [commit, ...message] = fields['sha']!.split('\n');
      state.tags[fields['ref']!.replace('refs/tags/', '')] = { commit: commit!, message: message.join('\n') };
      return says('');
    }
    if (method === 'POST' && path === 'releases') {
      const { tag_name: tag = '', name = '', body = '', draft } = fields;
      const next = {
        id: state.releases.length + 1,
        tag_name: tag,
        name,
        body,
        html_url: `https://github.com/o/r/releases/tag/${tag}`,
        published_at: null,
        files: {},
      };
      state.releases.push({ ...next, draft: draft === 'true' });
      return says(shown(state.releases.at(-1)!));
    }
    if (method === 'PATCH' && what === 'releases') {
      const release = state.releases.find((each) => String(each.id) === id)!;
      Object.assign(release, { name: fields['name'], body: fields['body'], draft: fields['draft'] === 'true' });
      release.published_at = new Date(Date.UTC(2026, 11, 26, 0, state.releases.filter(({ draft }) => !draft).length)).toISOString();
      if (fields['make_latest'] === 'true') state.latest = release.tag_name;
      return says(shown(release));
    }
    return fails(`the stand-in knows no ${method} ${path}`);
  }

  return (...args) => {
    const call = args.join(' ');
    state.calls.push(call.split('\n')[0]!);
    const release = state.releases.find(({ tag_name: tag }) => tag === args[2]);
    const { broken } = state;
    if (broken !== undefined && call.startsWith(broken.call)) {
      // What GitHub does when the second file fails: the first is there.
      if (args[1] === 'upload') release!.files[basename(args[3]!)] = readFileSync(args[3]!, 'utf8');
      return fails(broken.stderr);
    }
    if (args[0] === 'api') return api(args.slice(1));
    if (args[0] !== 'release' || release === undefined) return fails('release not found');
    if (args[1] === 'download') {
      const [file, to] = [release.files[args[args.indexOf('--pattern') + 1]!], args[args.indexOf('--output') + 1]!];
      if (file === undefined) return fails('no assets match the file pattern');
      if (to === '-') return says(file);
      writeFileSync(to, file);
      return says('');
    }
    if (args[1] === 'upload' && args.at(-1) === '--clobber') {
      for (const path of args.slice(3, -1)) release.files[basename(path)] = `${readFileSync(path, 'utf8')}${state.isCutShort ? '…' : ''}`;
      return says('');
    }
    return fails(`the stand-in knows no ${call}`);
  };
}

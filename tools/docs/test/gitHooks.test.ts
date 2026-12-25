import { execFile, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { commitMessageProblem } from '../../../scripts/git-hooks/commitMessage.ts';
import { FORMATTED, formatStaged, parseStagedEntries } from '../../../scripts/git-hooks/formatStaged.ts';
import { isTemporaryIndex, PENDING } from '../../../scripts/git-hooks/onlyCommit.ts';
import { shouldInstall } from '../../../scripts/git-hooks/install.ts';
import {
  activeRuns,
  GUARDED_WORKFLOW_FILES,
  pushedRefs,
  pushesToMain,
  pushVerdict,
  refsOfOtherHistory,
  tagsOffMain,
  type Run,
} from '../../../scripts/git-hooks/pushGuard.ts';

/** The hooks in scripts/git-hooks, which the root package's `prepare` installs (`core.hooksPath`). */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const dir = mkdtempSync(join(tmpdir(), 'git-hooks-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const TRAILERS = 'Co-Authored-By: Someone <someone@example.com>\nClaude-Session: https://example.com/session';

describe('commitMessageProblem', () => {
  it.each([
    ['a subject, a blank line and a body', 'Flag quiz: the hint row\n\nThe row moved under the answers, where a thumb reaches it.\n'],
    ['a body before trailers', `Flag quiz: the hint row\n\nThe row moved.\n\n${TRAILERS}\n`],
    ['blank lines before the subject', '\n\nSubject\n\nBody.\n'],
    ['a revert, as git words it', 'Revert "Flag quiz: the hint row"\n\nThis reverts commit abc.\n'],
    ['a fixup', 'fixup! Flag quiz: the hint row\n'],
    ['a squash', 'squash! Flag quiz: the hint row\n'],
    ['an empty message (git aborts it)', '# Please enter the commit message\n'],
  ])('accepts %s', (_, message) => {
    expect(commitMessageProblem(message)).toBeUndefined();
  });

  it.each([
    ['a subject alone', 'Flag quiz: the hint row\n', /no body/],
    ['a subject and trailers', `Flag quiz: the hint row\n\n${TRAILERS}\n`, /no body/],
    ['a subject and only comments', 'Subject\n\n# Please enter the commit message\n# Lines starting with # are ignored\n', /no body/],
    ['a subject running on into a second line', 'Flag quiz\nthe hint row\n', /blank line/],
    ['a merge subject outside a merge', "Merge branch 'worktree-agent-x' into main\n", /no body/],
    ['a revert subject alone', 'Revert "Flag quiz: the hint row"\n', /no body/],
    ['a body only in the verbose diff', 'Subject\n# ------------------------ >8 ------------------------\ndiff --git a/x b/x\n', /no body/],
  ])('refuses %s', (_, message, problem) => {
    expect(commitMessageProblem(message)).toMatch(problem);
  });

  it('lets a merge’s commit through, known by MERGE_HEAD', () => {
    expect(commitMessageProblem("Merge branch 'worktree-agent-x' into main\n", true)).toBeUndefined();
  });

  it('is what the commit-msg hook runs', () => {
    const hook = join(root, 'scripts/git-hooks/commit-msg');
    const run = (message: string) => {
      const file = join(dir, 'COMMIT_EDITMSG');
      writeFileSync(file, message);
      return spawnSync(hook, [file], { encoding: 'utf8' });
    };
    expect(run('Subject\n\nBody.\n').status).toBe(0);
    const refused = run('Subject\n');
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/no body/);
  });
});

describe('pushVerdict', () => {
  const running: Run = { workflowName: 'CI', status: 'in_progress', url: 'https://github.com/o/r/actions/runs/1' };
  const queued: Run = { workflowName: 'CI', status: 'queued', url: 'https://github.com/o/r/actions/runs/2' };
  const done: Run = { workflowName: 'CI', status: 'completed', url: 'https://github.com/o/r/actions/runs/3' };
  const data: Run = { workflowName: 'Nightly data', status: 'in_progress', url: 'https://github.com/o/r/actions/runs/4' };
  const main = { remote: 'origin', remoteRefs: ['refs/heads/main'], strayTags: [], strayRefs: [], override: false };

  it('names each guarded workflow as its file does', () => {
    for (const [file, name] of Object.entries(GUARDED_WORKFLOW_FILES)) {
      const declared = /^name:\s*(.+)$/m
        .exec(readFileSync(join(root, '.github/workflows', file), 'utf8'))?.[1]
        ?.trim()
        .replace(/^(['"])(.*)\1$/, '$2');
      expect(declared, file).toBe(name);
    }
  });

  it('guards only a push to origin main', () => {
    expect(pushesToMain('origin', ['refs/heads/main'])).toBe(true);
    expect(pushesToMain('origin', ['refs/heads/feature', 'refs/heads/main'])).toBe(true);
    expect(pushesToMain('origin', ['refs/heads/feature'])).toBe(false);
    expect(pushesToMain('fork', ['refs/heads/main'])).toBe(false);
    expect(pushVerdict({ ...main, remoteRefs: ['refs/heads/feature'], runs: [running] })).toEqual({ kind: 'allow' });
  });

  it('counts only unfinished runs of the guarded workflows', () => {
    expect(activeRuns([running, queued, done, data])).toEqual([running, queued]);
  });

  it('refuses while one runs, naming each run and its address', () => {
    const verdict = pushVerdict({ ...main, runs: [running, queued, done, data] });
    expect(verdict.kind).toBe('refuse');
    const message = verdict.kind === 'allow' ? '' : verdict.message;
    expect(message).toContain('CI (in_progress): https://github.com/o/r/actions/runs/1');
    expect(message).toContain('CI (queued): https://github.com/o/r/actions/runs/2');
    expect(message).not.toContain('runs/3');
    expect(message).not.toContain('Nightly data');
    expect(message).toContain('ALLOW_PUSH_DURING_CI=1');
  });

  it('allows when nothing runs, or with the override', () => {
    expect(pushVerdict({ ...main, runs: [done, data] })).toEqual({ kind: 'allow' });
    expect(pushVerdict({ ...main, override: true, runs: [running] })).toEqual({ kind: 'allow' });
  });

  it('warns and lets the push through without gh', () => {
    const verdict = pushVerdict({ ...main, runs: undefined });
    expect(verdict.kind).toBe('warn');
  });
});

describe('what a push would publish', () => {
  const ZEROS = '0'.repeat(40);
  let count = 0;
  /** A clone whose origin/main holds `pushed`; `later` is a commit after it, and `apart` one of another history. */
  function clone(hasMain: boolean) {
    const repoDir = join(dir, `tags-${count++}`);
    mkdirSync(repoDir);
    const git = (...args: string[]) => {
      const result = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: repoDir, encoding: 'utf8' });
      if (result.status !== 0) throw new Error(result.stderr);
      return result.stdout.trim();
    };
    // Each with a subject of its own: two alike in the same second would be the same commit.
    const commit = (subject: string) => {
      git('commit', '-q', '--no-verify', '--allow-empty', '-m', subject, '-m', 'A commit.');
      return git('rev-parse', 'HEAD');
    };
    git('init', '-q', '-b', 'main');
    commit('First');
    const pushed = commit('Pushed');
    if (hasMain) git('update-ref', 'refs/remotes/origin/main', pushed);
    const later = commit('Later');
    git('checkout', '-q', '--orphan', 'apart');
    const apart = commit('Apart');
    const annotated = (name: string, at: string) => {
      git('tag', '-a', name, '-m', 'Released', at);
      return git('rev-parse', `refs/tags/${name}`);
    };
    const hook = (...lines: string[]) =>
      spawnSync(join(root, 'scripts/git-hooks/pre-push'), ['origin', 'git@example.com:o/r.git'], {
        cwd: repoDir,
        input: lines.map((line) => `${line}\n`).join(''),
        encoding: 'utf8',
        env: { ...process.env, ALLOW_PUSH_DURING_CI: '1' },
      });
    return { repoDir, git, pushed, later, apart, annotated, hook };
  }
  const tag = (name: string, sha: string) => ({ sha, remoteRef: `refs/tags/${name}` });

  it('reads what git writes to the hook', () => {
    expect(pushedRefs('refs/tags/a 12 refs/tags/b 00\n(delete) 00 refs/heads/c 34\n\n')).toEqual([
      { sha: '12', remoteRef: 'refs/tags/b' },
      { sha: '00', remoteRef: 'refs/heads/c' },
    ]);
  });

  it('takes a tag for a commit on origin’s main alone, tagged with a message or without', () => {
    const { repoDir, git, pushed, later, apart, annotated } = clone(true);
    const older = git('rev-parse', `${pushed}^`);
    expect(tagsOffMain(repoDir, [tag('light', pushed), tag('older', older), tag('noted', annotated('noted', pushed))])).toEqual([]);
    expect(tagsOffMain(repoDir, [tag('later', later), tag('apart', apart), tag('noted-apart', annotated('noted-apart', apart))])).toEqual([
      'later',
      'apart',
      'noted-apart',
    ]);
    // What has no commit, or isn't there, can't be on main.
    expect(tagsOffMain(repoDir, [tag('tree', git('rev-parse', `${pushed}^{tree}`)), tag('gone', 'f'.repeat(40))])).toEqual(['tree', 'gone']);
  });

  it('lets the hook through for a push elsewhere without asking gh', () => {
    const { repoDir, pushed, later } = clone(true);
    const hook = spawnSync(join(root, 'scripts/git-hooks/pre-push'), ['fork', 'git@example.com:fork.git'], {
      cwd: repoDir,
      input: `refs/heads/main ${later} refs/heads/main ${pushed}\n`,
      encoding: 'utf8',
    });
    expect(hook).toMatchObject({ status: 0, stderr: '' });
  });

  it('looks for tags alone there, and lets one be deleted', () => {
    const { repoDir, apart } = clone(true);
    expect(tagsOffMain(repoDir, [{ sha: apart, remoteRef: 'refs/heads/feature' }, tag('old', ZEROS)])).toEqual([]);
  });

  it('refuses every tag while origin has no main', () => {
    const { repoDir, pushed, annotated } = clone(false);
    expect(tagsOffMain(repoDir, [tag('light', pushed), tag('noted', annotated('noted', pushed))])).toEqual(['light', 'noted']);
  });

  it('stops a private tag, which nothing overrides', () => {
    const { pushed, apart, annotated, hook } = clone(true);
    const line = (name: string, sha: string) => `refs/tags/${name} ${sha} refs/tags/${name} ${ZEROS}`;
    expect(hook(line('good', annotated('good', pushed)))).toMatchObject({ status: 0, stderr: '' });
    const refused = hook(line('good', pushed), line('private', annotated('private', apart)));
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/refusing to push these tags, whose commits aren't on origin's main:\n {2}private\n/);
  });

  const branch = (name: string, sha: string) => ({ sha, remoteRef: `refs/heads/${name}` });

  it('takes a branch only when its history begins where origin’s main does', () => {
    const { repoDir, git, pushed, later, apart } = clone(true);
    expect(refsOfOtherHistory(repoDir, [branch('main', later), branch('same', pushed), branch('gone', ZEROS), tag('apart', apart)])).toEqual([]);
    git('merge', '-q', '--no-verify', '--allow-unrelated-histories', '-m', 'Both', later);
    const both = git('rev-parse', 'HEAD');
    expect(
      refsOfOtherHistory(repoDir, [branch('main', apart), branch('both', both), { sha: apart, remoteRef: 'refs/notes/a' }, branch('lost', 'f'.repeat(40))]),
    ).toEqual(['refs/heads/main', 'refs/heads/both', 'refs/notes/a', 'refs/heads/lost']);
  });

  it('takes any branch while origin has no main, for the first push', () => {
    const { repoDir, later, apart } = clone(false);
    expect(refsOfOtherHistory(repoDir, [branch('main', later), branch('apart', apart)])).toEqual([]);
  });

  it('stops a private main, which nothing overrides', () => {
    const { later, apart, hook } = clone(true);
    expect(hook(`refs/heads/main ${later} refs/heads/main ${ZEROS}`)).toMatchObject({ status: 0, stderr: '' });
    const refused = hook(`refs/heads/main ${apart} refs/heads/main ${ZEROS}`);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/history doesn't begin where origin's main does:\n {2}refs\/heads\/main\n/);
  });

  it('refuses a tag without Node to check it, where a branch goes ahead with a warning', () => {
    const { pushed } = clone(true);
    const bin = join(dir, 'no-node');
    mkdirSync(bin, { recursive: true });
    if (!existsSync(join(bin, 'grep'))) symlinkSync(spawnSync('sh', ['-c', 'command -v grep'], { encoding: 'utf8' }).stdout.trim(), join(bin, 'grep'));
    const hook = (ref: string) =>
      spawnSync('/bin/sh', [join(root, 'scripts/git-hooks/pre-push'), 'origin', 'x'], {
        input: `${ref} ${pushed} ${ref} ${ZEROS}\n`,
        encoding: 'utf8',
        env: { PATH: bin },
      });
    expect(hook('refs/tags/a')).toMatchObject({ status: 1, stderr: expect.stringContaining('refusing to push a tag') });
    expect(hook('refs/heads/a')).toMatchObject({ status: 0, stderr: expect.stringContaining('neither running CI nor whose history this is was checked') });
  });
});

describe('shouldInstall', () => {
  it('installs in a git checkout outside CI', () => {
    expect(shouldInstall({}, true)).toBe(true);
    expect(shouldInstall({ CI: '' }, true)).toBe(true);
    expect(shouldInstall({ CI: 'true' }, true)).toBe(false);
    expect(shouldInstall({}, false)).toBe(false);
  });
});

describe('formatStaged', () => {
  const oxfmt = join(root, 'node_modules/.bin/oxfmt');
  let count = 0;
  /** A fresh repository with the root's oxfmt config and one commit. */
  function repo() {
    const repoDir = join(dir, `repo-${count++}`);
    mkdirSync(repoDir);
    const git = (...args: string[]) => {
      const result = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: repoDir, encoding: 'utf8' });
      if (result.status !== 0) throw new Error(result.stderr);
      return result.stdout;
    };
    git('init', '-q', '-b', 'main');
    copyFileSync(join(root, '.oxfmtrc.json'), join(repoDir, '.oxfmtrc.json'));
    git('add', '.oxfmtrc.json');
    git('commit', '-q', '--no-verify', '-m', 'Config', '-m', 'The formatter config.');
    const write = (path: string, text: string) => {
      mkdirSync(dirname(join(repoDir, path)), { recursive: true });
      writeFileSync(join(repoDir, path), text);
    };
    const read = (path: string) => readFileSync(join(repoDir, path), 'utf8');
    const staged = (path: string) => git('show', `:${path}`);
    return { repoDir, git, write, read, staged };
  }

  it('formats a file staged whole, in the index and the working tree', () => {
    const { repoDir, git, write, read, staged } = repo();
    write('src/a.ts', 'const a = {b:1}\n');
    git('add', 'src/a.ts');
    const result = formatStaged(repoDir, oxfmt);
    expect(result.kind === 'ok' ? result.formatted.map((entry) => entry.path) : result).toEqual(['src/a.ts']);
    expect(staged('src/a.ts')).toBe('const a = { b: 1 };\n');
    expect(read('src/a.ts')).toBe('const a = { b: 1 };\n');
    expect(git('status', '--porcelain')).toBe('A  src/a.ts\n');
  });

  it('commits only the staged part of a partly staged file, and keeps the rest in the working tree', () => {
    const { repoDir, git, write, read, staged } = repo();
    write('a.ts', 'const a = 1;\nconst b = 2;\n');
    git('add', 'a.ts');
    git('commit', '-q', '--no-verify', '-m', 'A', '-m', 'Body.');
    // As `git add -p` would leave it: the first change staged, the second not.
    write('a.ts', 'const a = {x:1}\nconst b = 2;\n');
    git('add', 'a.ts');
    write('a.ts', 'const a = {x:1}\nconst b = {y:2}\n');
    expect(formatStaged(repoDir, oxfmt).kind).toBe('ok');
    expect(staged('a.ts')).toBe('const a = { x: 1 };\nconst b = 2;\n');
    expect(read('a.ts')).toBe('const a = { x: 1 };\nconst b = { y: 2 };\n');
  });

  it('leaves what it does not format, or what the config ignores', () => {
    const { repoDir, git, write, staged } = repo();
    write('notes.md', '*one*\n');
    write('data.bin', 'const a = {b:1}\n');
    write('apps/web/src/presentation/map/libertyStyle.json', '{"a":1}\n');
    write('fine.ts', 'export const a = 1;\n');
    git('add', '.');
    expect(formatStaged(repoDir, oxfmt)).toEqual({ kind: 'ok', formatted: [] });
    expect(staged('notes.md')).toBe('*one*\n');
    expect(staged('apps/web/src/presentation/map/libertyStyle.json')).toBe('{"a":1}\n');
  });

  it('refuses a file oxfmt cannot parse, leaving the index as it was', () => {
    const { repoDir, git, write, staged } = repo();
    write('bad.ts', 'const a = {\n');
    write('good.ts', 'const a = {b:1}\n');
    git('add', '.');
    const result = formatStaged(repoDir, oxfmt);
    expect(result.kind).toBe('failed');
    expect(staged('good.ts')).toBe('const a = {b:1}\n');
  });

  it('skips, with a reason, where oxfmt is not installed', () => {
    const { repoDir, git, write } = repo();
    write('a.ts', 'const a = {b:1}\n');
    git('add', 'a.ts');
    expect(formatStaged(repoDir, join(repoDir, 'node_modules/.bin/oxfmt')).kind).toBe('skipped');
  });

  it('is what the pre-commit hook runs on git commit', () => {
    const { git, write, staged } = repo();
    write('a.vue', '<template><div   class="a">x</div></template>\n<script setup lang="ts">\nconst a = {b:1}\n</script>\n');
    git('add', 'a.vue');
    git('-c', `core.hooksPath=${join(root, 'scripts/git-hooks')}`, 'commit', '-q', '-m', 'A view', '-m', 'Formatted on the way in.');
    expect(staged('a.vue')).toContain('const a = { b: 1 };');
    expect(git('show', 'HEAD:a.vue')).toContain('const a = { b: 1 };');
    expect(git('status', '--porcelain')).toBe('');
  });

  it('formats a commit of named paths, and leaves the index as the commit has it', () => {
    const { git, write, read, staged } = repo();
    const hooks = `core.hooksPath=${join(root, 'scripts/git-hooks')}`;
    write('a.ts', 'export const a = 1;\n');
    write('b.ts', 'export const b = 1;\n');
    git('add', '.');
    git('commit', '-q', '--no-verify', '-m', 'A', '-m', 'Body.');
    write('a.ts', 'export const a = {x:1}\n');
    write('b.ts', 'export const b = {y:1}\n');
    // `git commit <paths>` commits from a temporary index; b.ts stays out of it, unstaged.
    git('-c', hooks, 'commit', '-q', '-m', 'Only a', '-m', 'Formatted on the way in.', 'a.ts');
    expect(git('show', 'HEAD:a.ts')).toBe('export const a = { x: 1 };\n');
    expect(read('a.ts')).toBe('export const a = { x: 1 };\n');
    expect(staged('a.ts')).toBe('export const a = { x: 1 };\n');
    expect(git('status', '--porcelain')).toBe(' M b.ts\n');
    // And `-a`, which uses the real index's lock: nothing left over either.
    git('-c', hooks, 'commit', '-q', '-a', '-m', 'All', '-m', 'Formatted on the way in.');
    expect(git('show', 'HEAD:b.ts')).toBe('export const b = { y: 1 };\n');
    expect(git('status', '--porcelain')).toBe('');
  });

  it('lets git merge commit without a body, and checks a plain commit', () => {
    const { git, write } = repo();
    const hooks = `core.hooksPath=${join(root, 'scripts/git-hooks')}`;
    git('checkout', '-q', '-b', 'side');
    write('side.ts', 'export const side = 1;\n');
    git('add', '.');
    git('commit', '-q', '--no-verify', '-m', 'Side', '-m', 'Body.');
    git('checkout', '-q', 'main');
    write('main.ts', 'export const main = 1;\n');
    git('add', '.');
    git('commit', '-q', '--no-verify', '-m', 'Main', '-m', 'Body.');
    git('-c', hooks, 'merge', '-q', '--no-edit', 'side');
    expect(git('log', '-1', '--format=%s')).toBe("Merge branch 'side'\n");
    expect(() => git('-c', hooks, 'commit', '-q', '--allow-empty', '-m', "Merge branch 'side'")).toThrow(/no body/);
  });

  it('tells a temporary index from the real one and its lock', () => {
    expect(isTemporaryIndex(undefined, '/r/.git/index')).toBe(false);
    expect(isTemporaryIndex('/r/.git/index', '/r/.git/index')).toBe(false);
    expect(isTemporaryIndex('/r/.git/index.lock', '/r/.git/index')).toBe(false);
    expect(isTemporaryIndex('/r/.git/next-index-42.lock', '/r/.git/index')).toBe(true);
  });

  it('has post-commit look for the record pre-commit leaves before it starts Node', () => {
    // The shim exits early when the file isn't there: a renamed record would leave the real index unformatted in silence.
    const shim = readFileSync(join(root, 'scripts/git-hooks/post-commit'), 'utf8');
    expect(shim).toContain(`git rev-parse --git-path ${PENDING}`);
  });

  it('formats with the editor settings oxfmt reads beside its config', () => {
    const { repoDir, git, write, staged } = repo();
    write('.editorconfig', 'root = true\n[*]\nindent_style = space\nindent_size = 4\n');
    write('a.ts', 'function f() {\nreturn 1;\n}\n');
    git('add', 'a.ts');
    formatStaged(repoDir, oxfmt);
    expect(staged('a.ts')).toBe('function f() {\n    return 1;\n}\n');
  });

  it('formats until oxfmt settles where one pass leaves a file it would change again', () => {
    const { repoDir, git, write, staged } = repo();
    // oxfmt splits this chain over lines on one pass and joins it on the next.
    const chain = [
      'export const sources = {',
      '  kept: (query: string) =>',
      '    places',
      '      .matching(query)',
      "      .map((p): Place => ({ id: `${PREFIX}${p.id}`, name: p.name, context: t(`places.kind.${p.kind}`), coordinate: { lat: p.lat, lon: p.lon }, kind: 'saved' })),",
      '};',
      '',
    ].join('\n');
    write('a.ts', chain);
    git('add', 'a.ts');
    formatStaged(repoDir, oxfmt);
    write('b.ts', staged('a.ts'));
    expect(spawnSync(oxfmt, ['--check', 'b.ts'], { cwd: repoDir }).status).toBe(0);
  });

  it('picks exactly the kinds of file in the repository that oxfmt formats', async () => {
    const kinds = join(dir, 'kinds');
    mkdirSync(kinds);
    writeFileSync(join(kinds, '.oxfmtrc.json'), '{}');
    const tracked = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
      .stdout.split('\0')
      .filter((path) => path !== '');
    // One file of each kind: `a.<extension>`, or the name itself where it has none (`.npmrc`, `Dockerfile`).
    const names = [...new Set(tracked.map((path) => basename(path)).map((name) => (/^[^.].*\.([^.]+)$/.exec(name) ? `a.${name.split('.').pop()}` : name)))];
    // The configs themselves stay as they are: the scratch folder's own config is `{}`.
    // One oxfmt per kind, side by side: one after another takes seconds on a busy machine.
    const checked = await Promise.all(
      names
        .filter((name) => name !== '.oxfmtrc.json' && name !== '.editorconfig')
        .map(async (name) => {
          writeFileSync(join(kinds, name), 'x\n');
          const output = await new Promise<string>((done) => {
            execFile(oxfmt, ['--check', name], { cwd: kinds, encoding: 'utf8' }, (_error, stdout, stderr) => done(`${stdout}${stderr}`));
          });
          const formats = !/Expected at least one target file/.test(output);
          return formats !== FORMATTED.test(name) ? [name] : [];
        }),
    );
    expect(checked.flat()).toEqual([]);
  });

  it('reads only regular files at stage 0', () => {
    const sha = 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391';
    const listing = [
      `100644 ${sha} 0\ta.ts`,
      `120000 ${sha} 0\tlink.ts`,
      `160000 ${sha} 0\tsub`,
      `100644 ${sha} 2\tconflict.ts`,
      `100755 ${sha} 0\tb.mjs`,
      `100644 ${sha} 0\tc.png`,
    ];
    expect(parseStagedEntries(listing.join('\0') + '\0').map((entry) => entry.path)).toEqual(['a.ts', 'b.mjs']);
  });
});

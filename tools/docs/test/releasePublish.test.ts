import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { APP_FILES, type LastApp } from '../../../scripts/release/apk.ts';
import { releaseMessage } from '../../../scripts/release/history.ts';
import { releaseName, releaseText } from '../../../scripts/release/notes.ts';
import { lastApp, publish, tagRelease } from '../../../scripts/release/publish.ts';
import { emptyState, fakeGitHub, sha256, type FakeState } from './fakeGitHub.ts';

/** The tag and the release that a run of the release workflow leaves on GitHub (scripts/release/publish.ts). */

let folder: string;
let state: FakeState;
/** Three commits on main. */
let commits: string[];
const git = (...args: string[]) => {
  const run = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: folder, encoding: 'utf8' });
  if (run.status !== 0) throw new Error(run.stderr);
  return run.stdout.trim();
};
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'flags-publish-'));
  state = emptyState();
  git('init', '-q', '-b', 'main');
  commits = ['One', 'Two: a_b by @someone', 'Three'].map((subject) => {
    git('commit', '-q', '--no-verify', '--allow-empty', '-m', subject, '-m', 'A body.\n\nA-Trailer: https://example.com/session');
    return git('rev-parse', 'HEAD');
  });
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const nameOf = (index: number) => `web-2026122${index + 5}-1430-${commits[index]!.slice(0, 7)}`;
/** The folder with the APK that run `run` built of a commit. */
function built(index: number, run: number, apk = `APK ${run}`): string {
  const app: LastApp = { commit: commits[index]!, versionCode: 100 + run, versionName: '0.1.0', certificate: 'a'.repeat(64), sha256: sha256(apk) };
  const there = join(folder, `app-${run}`);
  mkdirSync(there, { recursive: true });
  writeFileSync(join(there, APP_FILES.apk), apk);
  writeFileSync(join(there, APP_FILES.record), JSON.stringify(app));
  return there;
}
const tagged = (index: number, run: number, change: { isNew?: boolean; buildsApp?: boolean; tag?: string } = {}) =>
  tagRelease({ commit: commits[index]!, run, tag: nameOf(index), version: 'v1', isNew: true, buildsApp: false, ...change }, fakeGitHub(state));
/** What a run does at its end; the checkout has the tags there are. A run started again finds its own tag there. */
function released(index: number, run: number, app?: string) {
  const { tag } = tagged(index, run, { buildsApp: app !== undefined });
  git('tag', '--force', '-a', tag, '-m', 'Released', commits[index]!);
  return publish({ commit: commits[index]!, run, tag, folder: app }, fakeGitHub(state), folder);
}
const writes = () => state.calls.filter((call) => / -[fF] |^release upload/.test(call) && !call.startsWith('api graphql'));

describe('the release of a run', () => {
  it('is the first, with a text of its own', () => {
    expect(released(0, 1, built(0, 1))).toEqual({ kind: 'published', url: `https://github.com/o/r/releases/tag/${nameOf(0)}` });
    const [release] = state.releases;
    expect(release).toMatchObject({ draft: false, name: 'Flagmingo 2026-12-25, app version 101', files: { [APP_FILES.apk]: 'APK 1' } });
    expect(release!.body).toMatch(/^The first release of Flagmingo.*\n\n\*\*For Android:\*\* open `flagmingo\.apk` below/);
    expect(release!.body).not.toContain('What changed');
    expect(state.latest).toBe(nameOf(0));
    expect(lastApp(fakeGitHub(state))).toMatchObject({ versionCode: 101, commit: commits[0] });
  });

  it('has the new app and what changed, and is the latest', () => {
    released(0, 1, built(0, 1));
    released(2, 2, built(2, 2));
    expect(state.releases[1]!.body).toContain('## What changed\n\n- `Three`\n- `Two: a_b by @someone`\n');
    expect(state.releases[1]!.body).not.toMatch(/Trailer|session|- One/);
    expect(state.latest).toBe(nameOf(2));
    expect(lastApp(fakeGitHub(state))?.versionCode).toBe(102);
  });

  it('has no files without a new app, says where the current one is, and leaves the latest alone', () => {
    released(0, 1, built(0, 1));
    released(1, 2);
    expect(state.releases[1]).toMatchObject({ draft: false, name: 'Flagmingo 2026-12-26', files: {} });
    expect(state.releases[1]!.body).toContain(
      `the current one is version 101, in [Flagmingo 2026-12-25, app version 101](https://github.com/o/r/releases/tag/${nameOf(0)})`,
    );
    expect(state.latest).toBe(nameOf(0));
    // The last app is that of the release before it, not "none".
    expect(lastApp(fakeGitHub(state))?.versionCode).toBe(101);
  });

  it('stays a draft until its files are there, and is finished by the run started again', () => {
    released(0, 1, built(0, 1));
    state.broken = { call: 'release upload', stderr: 'HTTP 500' };
    expect(() => released(1, 2, built(1, 2))).toThrow(/couldn't upload the app .*"Re-run failed jobs" finishes it: HTTP 500/);
    expect(state.releases[1]).toMatchObject({ draft: true });
    expect(state.latest).toBe(nameOf(0));
    // Another release meanwhile reads the last one that is whole.
    expect(lastApp(fakeGitHub(state))?.versionCode).toBe(101);
    state.broken = undefined;
    expect(released(1, 2, built(1, 2)).kind).toBe('published');
    expect(state.releases).toHaveLength(2);
    expect(state.releases[1]).toMatchObject({ draft: false, files: { [APP_FILES.apk]: 'APK 2' } });
  });

  it('is left alone once it is published, also when the app was built again', () => {
    released(0, 1, built(0, 1));
    state.calls = [];
    expect(released(0, 1, built(0, 1, 'the same app, other bytes')).kind).toBe('there already');
    expect(writes()).toEqual([]);
    expect(state.releases).toHaveLength(1);
  });

  /** Run 2, whose app failed to be handed out, left its tag; run 3 released something after it. */
  function overtakenRun(app3?: string) {
    released(0, 1, built(0, 1));
    tagged(1, 2, { buildsApp: true });
    released(2, 3, app3);
  }

  it('never has the app of a run that another came after, also when that one built none: it may have taken the app’s change back', () => {
    overtakenRun();
    expect(() => released(1, 2, built(1, 2))).toThrow(/this app isn't handed out: \w{7} was released by run 3 after this run \(2\)/);
    expect(state.releases).toHaveLength(2);
    expect(state.latest).toBe(nameOf(0));
  });

  it('never has it after the newer app’s release was deleted either: its tag says that phones may have that one', () => {
    overtakenRun(built(2, 3));
    state.releases.pop();
    expect(() => released(1, 2, built(1, 2))).toThrow('was released by run 3 after this run (2)');
    expect(state.releases).toHaveLength(1);
  });

  it('never has an app below the one that is handed out, even where the tags don’t tell', () => {
    overtakenRun(built(2, 3));
    delete state.tags[nameOf(2)];
    expect(() => released(1, 2, built(1, 2))).toThrow("this app isn't handed out: its version code 102 isn't above the last APK's, 103");
  });

  it('counts a tag made by hand, which names no run, when it is of later', () => {
    released(0, 1, built(0, 1));
    const byHand = (day: number) => (state.tags[`web-202612${day}-0900-${commits[2]!.slice(0, 7)}`] = { commit: commits[2]!, message: releaseMessage('v9') });
    byHand(24);
    expect(released(1, 2, built(1, 2)).kind).toBe('published');
    byHand(28);
    expect(() => released(2, 3, built(2, 3))).toThrow(/was released by hand after this run \(3\)/);
  });

  it('looks again right before it is published', () => {
    released(0, 1, built(0, 1));
    const ask = fakeGitHub(state);
    const { tag } = tagged(1, 2, { buildsApp: true });
    const meanwhile: typeof ask = (...args) => {
      if (args[1] === 'upload') tagged(2, 3);
      return ask(...args);
    };
    expect(() => publish({ commit: commits[1]!, run: 2, tag, folder: built(1, 2) }, meanwhile, folder)).toThrow('was released by run 3');
    expect(state.releases[1]).toMatchObject({ draft: true });
  });

  it('is left out, and nothing fails, for an older run without an app: the later release lists its changes', () => {
    released(0, 1, built(0, 1));
    tagged(1, 2);
    released(2, 3);
    state.calls = [];
    expect(released(1, 2)).toEqual({ kind: 'left out', why: expect.stringContaining('was released by run 3') });
    expect(writes()).toEqual([]);
    expect(state.releases[1]!.body).toContain('Two:');
  });

  it('has only the app that was checked, of its own commit', () => {
    const app = built(0, 1);
    expect(() => released(1, 1, app)).toThrow(`the app is of ${commits[0]}, not of the release's commit ${commits[1]}`);
    writeFileSync(join(app, APP_FILES.apk), 'cut short');
    expect(() => released(0, 1, app)).toThrow("flagmingo.apk isn't the one its record is of");
    expect(state.releases).toEqual([]);
  });

  it('isn’t published with files that aren’t the app’s', () => {
    state.isCutShort = true;
    expect(() => released(0, 1, built(0, 1))).toThrow('its flagmingo.apk arrived as another file');
    expect(state.releases[0]!.draft).toBe(true);
  });

  it('says how to go on where an earlier run of the commit left its app on the draft', () => {
    const app = built(0, 1);
    state.broken = { call: 'api --method PATCH', stderr: 'HTTP 500' };
    expect(() => released(0, 1, app)).toThrow('HTTP 500');
    state.broken = undefined;
    // Run 2 of the same commit, which builds no app, goes by run 1's tag.
    const { tag } = tagged(0, 2, { isNew: false });
    expect(tag).toBe(nameOf(0));
    expect(() => publish({ commit: commits[0]!, run: 2, tag, folder: undefined }, fakeGitHub(state), folder)).toThrow(
      /it has flagmingo\.apk and flagmingo\.json, which run 1 left there: "Re-run failed jobs" on that run publishes them, or delete the draft/,
    );
    expect(released(0, 1, app).kind).toBe('published');
  });

  it('is only made on a tag that is there, of its commit', () => {
    const at = (tag: string) => () => publish({ commit: commits[0]!, run: 1, tag, folder: undefined }, fakeGitHub(state), folder);
    expect(at(nameOf(0))).toThrow("couldn't read the commit of the tag");
    tagged(1, 1);
    expect(at(nameOf(1))).toThrow(`is of ${commits[1]}, not of the release's commit ${commits[0]}`);
    expect(state.releases).toEqual([]);
  });

  it.each([
    ['the draft', 'api repos/{owner}/{repo}/releases -f', "couldn't make the release"],
    ['the publishing', 'api --method PATCH', "couldn't publish the release"],
  ])('says what to do when GitHub refuses %s', (_, call, why) => {
    state.broken = { call, stderr: 'gh: Not Found (HTTP 404)' };
    expect(() => released(0, 1)).toThrow(why);
    expect(() => released(0, 1)).toThrow(/changes a workflow.*"Re-run failed jobs".*HTTP 404/);
    expect(state.latest).toBeUndefined();
  });
});

describe('the tag of what went live', () => {
  it('is an annotated one that names the version and the run', () => {
    expect(tagged(0, 1)).toEqual({ tag: nameOf(0), isMade: true });
    expect(state.tags).toEqual({ [nameOf(0)]: { commit: commits[0], message: releaseMessage('v1', 1) } });
  });

  it('is the run’s own when it is started again, whatever the time in the new name', () => {
    tagged(0, 1);
    for (const isNew of [true, false])
      expect(tagged(0, 1, { isNew, buildsApp: true, tag: `web-20270101-0000-${commits[0]!.slice(0, 7)}` })).toEqual({ tag: nameOf(0), isMade: false });
    expect(Object.keys(state.tags)).toHaveLength(1);
  });

  it('is another’s when that released the commit and this run changes nothing', () => {
    tagged(0, 1);
    const later = { tag: `web-20270101-0000-${commits[0]!.slice(0, 7)}`, isNew: false };
    expect(tagged(0, 2, later)).toEqual({ tag: nameOf(0), isMade: false });
    // With an app it has something to release, which a published release can't take in.
    expect(tagged(0, 2, { ...later, buildsApp: true })).toEqual({ tag: later.tag, isMade: true });
  });

  it('is made when the commit went live without one', () => {
    expect(tagged(0, 1, { isNew: false }).isMade).toBe(true);
  });

  it('has a command to make it by hand when GitHub refuses it', () => {
    state.broken = { call: 'api repos/{owner}/{repo}/git/refs', stderr: 'HTTP 403' };
    expect(() => tagged(0, 7)).toThrow(`git tag -a ${nameOf(0)} ${commits[0]} -m "Run 7" && git push origin ${nameOf(0)}: HTTP 403`);
  });
});

describe('the last app', () => {
  const ask =
    (stdout: string, status = 0, stderr = '') =>
    () => ({ status, stdout, stderr });

  it('is none only when GitHub lists no release with one', () => {
    expect(lastApp(fakeGitHub(state))).toBeUndefined();
    released(0, 1);
    expect(lastApp(fakeGitHub(state))).toBeUndefined();
  });

  it.each([
    ['fails', ask('', 1, 'gh: HTTP 502'), "couldn't read the repository's releases: gh: HTTP 502"],
    ['finds nothing at the address', ask('{"message":"Not Found"}', 1, 'gh: Not Found (HTTP 404)'), 'Not Found'],
    ['answers no JSON', ask('<html>'), 'GitHub answered no JSON'],
    ['answers nothing', ask(''), 'GitHub answered no JSON'],
    ['answers an error', ask('{"message":"API rate limit exceeded"}'), 'something else than a list'],
    ['answers an error as a page', ask('[{"message":"API rate limit exceeded"}]'), 'something else than a list'],
  ])('is refused when GitHub %s', (_, gh, why) => {
    expect(() => lastApp(gh)).toThrow(why);
  });

  it.each([
    ['has no record', (files: Record<string, string>) => delete files[APP_FILES.record], 'has no flagmingo.json beside'],
    ['has no APK', (files: Record<string, string>) => delete files[APP_FILES.apk], 'has no flagmingo.apk beside'],
    ['has a broken record', (files: Record<string, string>) => (files[APP_FILES.record] = '{}'), "doesn't say which app it is: {}"],
    ['has another APK', (files: Record<string, string>) => (files[APP_FILES.apk] = 'other'), 'flagmingo.json of the release web-20261226-1430-'],
  ])('is refused when the newest release with one %s, rather than read from an older', (_, change, why) => {
    released(0, 1, built(0, 1));
    released(1, 2, built(1, 2));
    change(state.releases[1]!.files);
    expect(() => lastApp(fakeGitHub(state))).toThrow(why);
  });
});

describe('the text of a release', () => {
  it.each([
    ['1. Fix #12 & <b> of @someone, see https://example.com', '`1. Fix #12 & <b> of @someone, see https://example.com`'],
    ['- [a](b) *c* + _d_', '`- [a](b) *c* + _d_`'],
    ['Call `play()` twice', '`` Call `play()` twice ``'],
    ['`', '`` ` ``'],
    ['A ``b`` c', '``` A ``b`` c ```'],
  ])('shows a subject as it was written, as code: %s', (subject, shown) => {
    expect(releaseText({ day: '2026-12-25', app: undefined, current: undefined, changes: [subject] })).toContain(`\n- ${shown}\n`);
  });

  it('counts the changes it doesn’t list', () => {
    const text = releaseText({ day: '2026-12-25', app: undefined, current: undefined, changes: Array.from({ length: 53 }, (_, i) => `Change ${i}`) });
    expect(text.match(/^- `Change/gm)).toHaveLength(50);
    expect(text).toContain('- … and 3 more\n');
    expect(releaseText({ day: '2026-12-25', app: undefined, current: undefined, changes: [] })).toContain('No changes since the release before it.');
    expect(releaseName({ day: '2026-12-25', app: undefined })).toBe('Flagmingo 2026-12-25');
  });
});

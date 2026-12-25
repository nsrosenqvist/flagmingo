/**
 * What a run of the release workflow leaves on GitHub, a step a call: a tag for what went live, then one release on that tag, with the
 * Android app if the run built it.
 *
 *   node scripts/release/publish.ts tag                 COMMIT, TAG, VERSION, IS_NEW and BUILDS_APP say what went live
 *   node scripts/release/publish.ts release [<folder>]  COMMIT and TAG name it; the folder has the APK and its record
 *
 * The releases are also where the next one reads what the last app was (pick.ts): the newest that has one. A release is a draft, which only
 * the repository's writers see, until its files are there. So a published one is whole, and is never changed again.
 *
 * "Re-run failed jobs" does these steps long after their run began: the tag names its run, so the run finds its own again and finishes that
 * tag's release, unless another release came after it. One run releases at a time, so nothing comes between.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gh, output, runNumber, step, summary } from './actions.ts';
import { APP_FILES, parseLastApp, sha256Of, versionProblem, type LastApp } from './apk.ts';
import { dayOf, releaseMessage, runOf, subjectsSince, timeOf } from './history.ts';
import { releaseName, releaseText } from './notes.ts';
import { Refusal } from './site.ts';
import { repository } from './smoke.ts';
import { overtaken } from './target.ts';

/** Runs `gh` and gives what it printed; a test has its own. */
export type Gh = (...args: string[]) => { readonly status: number | null; readonly stdout: string; readonly stderr: string };

const said = (answer: ReturnType<Gh>, what: string): string => {
  if (answer.status !== 0) throw new Refusal(`${what}: ${answer.stderr.trim()}`);
  return answer.stdout.trim();
};

/** `gh` puts the checkout's repository in for the braces. */
const REPO = 'repos/{owner}/{repo}';

function json<T>(answer: ReturnType<Gh>, what: string): T {
  const text = said(answer, what);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Refusal(`${what}: GitHub answered no JSON`);
  }
}

/** Everything in a list of GitHub's, which comes in pages. An answer of another form is refused: it must never read as "there are none". */
function all<T>(answer: ReturnType<Gh>, what: string, listIn: (page: unknown) => unknown = (page) => page): T[] {
  const pages = json<unknown>(answer, what);
  const lists = Array.isArray(pages) ? pages.map(listIn) : [undefined];
  if (!lists.every(Array.isArray)) throw new Refusal(`${what}: GitHub answered something else than a list`);
  return lists.flat() as T[];
}

/** A release as GitHub's API gives it. */
export interface Release {
  readonly id: number;
  readonly tag_name: string;
  readonly name: string | null;
  readonly html_url: string;
  readonly draft: boolean;
  readonly published_at: string | null;
  readonly assets: readonly { readonly name: string; readonly digest?: string | null }[];
}

/** Every release; the drafts too, for a token that may write. */
const releasesThere = (ask: Gh): Release[] =>
  all(ask('api', '--paginate', '--slurp', `${REPO}/releases?per_page=100`), "couldn't read the repository's releases");

/** A release's tag: what went live, by which run (undefined: by hand, or it doesn't say) and when. */
interface ReleaseTag {
  readonly name: string;
  readonly commit: string;
  readonly run: number | undefined;
  readonly at: number;
}

/** The names, commits and messages of all tags, a hundred a call. */
const TAGS_QUERY = `query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    refs(refPrefix: "refs/tags/", first: 100, after: $endCursor) {
      nodes { name target { oid ... on Tag { message target { oid } } } }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

/** The tags of every release so far, the newest first. A release that was deleted still has its tag. */
function tagsThere(ask: Gh): ReleaseTag[] {
  type Node = { readonly name: string; readonly target: { readonly oid: string; readonly message?: string; readonly target?: { readonly oid: string } } };
  type Page = { readonly data?: { readonly repository?: { readonly refs?: { readonly nodes?: unknown } } } } | null;
  const answer = ask('api', 'graphql', '--paginate', '--slurp', '-f', `query=${TAGS_QUERY}`, '-F', 'owner={owner}', '-F', 'name={repo}');
  return all<Node>(answer, "couldn't read the repository's tags", (page) => (page as Page)?.data?.repository?.refs?.nodes)
    .flatMap(({ name, target }) => {
      const at = timeOf(name);
      return at === undefined ? [] : [{ name, commit: target.target?.oid ?? target.oid, run: runOf(target.message ?? ''), at }];
    })
    .toSorted((a, b) => b.at - a.at);
}

/** The published ones, the newest first. */
const published = (releases: readonly Release[]): Release[] =>
  releases.filter(({ draft }) => !draft).toSorted((a, b) => Date.parse(b.published_at ?? '') - Date.parse(a.published_at ?? ''));

const has = ({ assets }: Release, file: string) => assets.some(({ name }) => name === file);
const hasApp = (release: Release) => has(release, APP_FILES.apk) || has(release, APP_FILES.record);

function recordIn(release: Release, ask: Gh): LastApp {
  const text = ask('release', 'download', release.tag_name, '--pattern', APP_FILES.record, '--output', '-');
  return parseLastApp(said(text, `couldn't download ${APP_FILES.record} of the release ${release.tag_name}`), `the release ${release.tag_name}`);
}

/** The SHA-256 of the APK that a release hands out. */
function apkIn({ tag_name: tag }: Release, ask: Gh): string {
  const folder = mkdtempSync(join(tmpdir(), 'flags-last-app-'));
  try {
    const file = join(folder, APP_FILES.apk);
    said(ask('release', 'download', tag, '--pattern', APP_FILES.apk, '--output', file), `couldn't download ${APP_FILES.apk} of the release ${tag}`);
    return sha256Of(file);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * The newest published release with an app, and that app; undefined: none was handed out yet. Files that don't belong together, or one
 * without the other, are refused: a release of ours is published whole, so somebody changed it.
 */
function newestApp(releases: readonly Release[], ask: Gh): { readonly release: Release; readonly app: LastApp } | undefined {
  const release = published(releases).find(hasApp);
  if (release === undefined) return undefined;
  const mend = 'put its own files back, or delete that release, and the one before it counts';
  const missing = [APP_FILES.apk, APP_FILES.record].find((file) => !has(release, file));
  if (missing !== undefined) throw new Refusal(`the release ${release.tag_name} has no ${missing} beside the app's other file: ${mend}`);
  const app = recordIn(release, ask);
  if (apkIn(release, ask) !== app.sha256) {
    throw new Refusal(`${APP_FILES.record} of the release ${release.tag_name} isn't of the ${APP_FILES.apk} beside it: ${mend}`);
  }
  return { release, app };
}

/** What the app is that is handed out now. */
export const lastApp = (ask: Gh = gh): LastApp | undefined => newestApp(releasesThere(ask), ask)?.app;

export interface WentLive {
  readonly commit: string;
  readonly run: number;
  /** The tag's name, if this run makes one. */
  readonly tag: string;
  /** Cloudflare's version. */
  readonly version: string;
  /** This attempt put it live; otherwise it was live already, by an earlier attempt or by another release. */
  readonly isNew: boolean;
  readonly buildsApp: boolean;
}

/**
 * The tag of what went live, made unless it is there: an annotated one, as release.ts makes. Each run has one of its own, with its number in
 * the message. Only a run that changes nothing, of a commit that another has released, goes by that one's tag.
 */
export function tagRelease({ commit, run, tag, version, isNew, buildsApp }: WentLive, ask: Gh = gh): { readonly tag: string; readonly isMade: boolean } {
  const there = tagsThere(ask).filter((each) => each.commit === commit);
  const own = there.find((each) => each.run === run);
  if (own !== undefined) return { tag: own.name, isMade: false };
  const [newest] = there;
  if (newest !== undefined && !isNew && !buildsApp) return { tag: newest.name, isMade: false };

  const byHand = `The site is live. Make the tag by hand, then "Re-run failed jobs": git fetch && git tag -a ${tag} ${commit} -m "Run ${run}" && git push origin ${tag}`;
  const refused = `GitHub refused the tag ${tag}. ${byHand}`;
  const fields = ['-f', `tag=${tag}`, '-f', `message=${releaseMessage(version, run)}`, '-f', `object=${commit}`, '-f', 'type=commit'];
  const { sha } = json<{ sha: string }>(ask('api', `${REPO}/git/tags`, ...fields), refused);
  said(ask('api', `${REPO}/git/refs`, '-f', `ref=refs/tags/${tag}`, '-f', `sha=${sha}`, '--silent'), refused);
  return { tag, isMade: true };
}

export interface Publication {
  readonly commit: string;
  readonly run: number;
  readonly tag: string;
  /** Where the APK and its record are; undefined: this run built none. */
  readonly folder: string | undefined;
}

/**
 * GitHub's docs: a token without the right to change workflows, which this job's can't have, may not make or change a release whose target
 * changes a workflow file. The target isn't named here, so it is main; the tag is what the release is of.
 */
const REFUSED =
  'If GitHub says "Not Found" or "Resource not accessible", main\'s newest commit may be one that changes a workflow, which this token may not release beside. Then "Re-run failed jobs" once a commit that changes none is on main';

export type Outcome =
  | { readonly kind: 'published' | 'there already'; readonly url: string }
  /** Nothing is wrong: a later release lists what this one would have. */
  | { readonly kind: 'left out'; readonly why: string };

/** The app in the folder, as it was checked (apk.ts), of the commit that is released. */
function appOf(folder: string, commit: string): LastApp {
  const app = parseLastApp(readFileSync(join(folder, APP_FILES.record), 'utf8'), folder);
  if (app.commit !== commit) throw new Refusal(`the app is of ${app.commit}, not of the release's commit ${commit}`);
  if (sha256Of(join(folder, APP_FILES.apk)) !== app.sha256) throw new Refusal(`${folder}: ${APP_FILES.apk} isn't the one its record is of`);
  return app;
}

/**
 * The release of this tag, published, with its app; what an earlier attempt left of it is finished. Once another release came after this run,
 * its app isn't handed out: that one may have taken back what is in it, or phones may have a newer one, also where its release is gone. Without
 * an app there is no release then: its text would count from a later one, and that lists its changes already.
 */
export function publish({ commit, run, tag, folder }: Publication, ask: Gh = gh, root = repository): Outcome {
  // Publishing would make a tag that isn't there, on main's newest commit.
  const tagged = json<{ sha: string }>(ask('api', `${REPO}/commits/${tag}`), `couldn't read the commit of the tag ${tag}`).sha;
  if (tagged !== commit) throw new Refusal(`the tag ${tag} is of ${tagged}, not of the release's commit ${commit}`);

  const releases = releasesThere(ask);
  const app = folder === undefined ? undefined : appOf(folder, commit);
  const done = published(releases).find(({ tag_name: name }) => name === tag);
  if (done !== undefined) {
    const its = hasApp(done) ? recordIn(done, ask) : undefined;
    if (app !== undefined && (its?.commit !== app.commit || its.versionCode !== app.versionCode)) {
      throw new Refusal(`the release ${tag} is published already, without this app: start a new release`);
    }
    return { kind: 'there already', url: done.html_url };
  }

  const day = dayOf(tag);
  const newer = () => {
    const why = overtaken(tagsThere(ask), { run, pickedAt: timeOf(tag)! });
    if (why !== undefined && app !== undefined) throw new Refusal(`this app isn't handed out: ${why}`);
    return why;
  };
  const why = newer();
  if (why !== undefined) return { kind: 'left out', why };
  const newest = newestApp(releases, ask);
  const old = app === undefined ? undefined : versionProblem(newest?.app, app);
  if (old !== undefined) throw new Refusal(`this app isn't handed out: ${old}`);

  const [before] = published(releases);
  const current = newest === undefined ? undefined : { app: newest.app, name: newest.release.name || newest.release.tag_name, url: newest.release.html_url };
  const changes = before === undefined ? undefined : subjectsSince(root, before.tag_name, commit);
  const text = ['-f', `name=${releaseName({ day, app })}`, '-f', `body=${releaseText({ day, app, current, changes })}`];

  const draft =
    releases.find(({ tag_name: name }) => name === tag) ??
    json<Release>(ask('api', `${REPO}/releases`, '-f', `tag_name=${tag}`, ...text, '-F', 'draft=true'), `couldn't make the release ${tag}. ${REFUSED}`);
  if (folder !== undefined && app !== undefined) {
    const files = [APP_FILES.record, APP_FILES.apk].map((name) => join(folder, name));
    said(ask('release', 'upload', tag, ...files, '--clobber'), `couldn't upload the app to the draft of ${tag}: "Re-run failed jobs" finishes it`);
  }
  const filled = json<Release>(ask('api', `${REPO}/releases/${draft.id}`), `couldn't read the draft of ${tag}`);
  const problem = fileProblem(filled, app, () => tagsThere(ask).find(({ name }) => name === tag)?.run);
  if (problem !== undefined) throw new Refusal(`the draft of ${tag} isn't published: ${problem}`);
  const whyNow = newer();
  if (whyNow !== undefined) return { kind: 'left out', why: whyNow };

  const latest = `make_latest=${app !== undefined}`;
  const answer = ask('api', '--method', 'PATCH', `${REPO}/releases/${draft.id}`, ...text, '-F', 'draft=false', '-F', 'prerelease=false', '-f', latest);
  return { kind: 'published', url: json<Release>(answer, `couldn't publish the release ${tag}. ${REFUSED}`).html_url };
}

/** Why a draft's files aren't what the release should have: the app's two, or none. */
function fileProblem(draft: Release, app: LastApp | undefined, runOfTag: () => number | undefined): string | undefined {
  const names = draft.assets.map(({ name }) => name).toSorted();
  const wanted = app === undefined ? [] : [APP_FILES.apk, APP_FILES.record].toSorted();
  if (app === undefined && names.length > 0) {
    const run = runOfTag();
    return `it has ${names.join(' and ')}, which ${run === undefined ? 'an earlier run' : `run ${run}`} left there: "Re-run failed jobs" on that run publishes them, or delete the draft, and "Re-run failed jobs" here makes one without the app`;
  }
  if (names.join() !== wanted.join())
    return `it has ${names.join(' and ') || 'no files'}, not ${wanted.join(' and ')}: delete the draft, then "Re-run failed jobs"`;
  // GitHub gives a digest of what it received; its docs allow that there is none.
  const digest = draft.assets.find(({ name }) => name === APP_FILES.apk)?.digest ?? undefined;
  return app === undefined || digest === undefined || digest === `sha256:${app.sha256}`
    ? undefined
    : `its ${APP_FILES.apk} arrived as another file: "Re-run failed jobs" uploads it again`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await step(() => {
    const [command, folder, ...more] = process.argv.slice(2);
    const { COMMIT: commit = '', TAG: tag = '', VERSION: version = '', IS_NEW: isNew, BUILDS_APP: buildsApp } = process.env;
    if (!/^[0-9a-f]{40}$/.test(commit) || tag === '') throw new Refusal('COMMIT and TAG must name what is released');
    if (command === 'tag' && folder === undefined) {
      const live = { commit, run: runNumber(process.env), tag, version, isNew: isNew === 'true', buildsApp: buildsApp === 'true' };
      const recorded = tagRelease(live);
      output({ tag: recorded.tag });
      summary(`${recorded.isMade ? 'Recorded as' : 'Recorded already, as'} the tag \`${recorded.tag}\`.`);
    } else if (command === 'release' && more.length === 0) {
      const done = publish({ commit, run: runNumber(process.env), tag, folder });
      if (done.kind === 'left out') summary(`No release of its own on GitHub, since a later one lists its changes: ${done.why}.`);
      else summary(`${done.kind === 'published' ? 'Published' : 'Published already'}: ${done.url}`);
    } else throw new Refusal('usage: node scripts/release/publish.ts tag | release [<folder with the APK and its record>]');
  });
}

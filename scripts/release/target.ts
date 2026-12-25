/**
 * Where a release may go, and nowhere else: Flagmingo's own Worker and hostname. Another project runs in the same Cloudflare account, so
 * the release checks what wrangler would deploy against this, not only what the config file seems to say.
 */
import { resolve4, resolve6, resolveCname } from 'node:dns/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { HOSTNAME, ORIGIN } from '../../apps/web/vite.site.ts';

/** The hostname is the site's own (apps/web/vite.site.ts), the address its page names as its one. */
export const TARGET = { worker: 'flagmingo', environment: 'production', hostname: HOSTNAME } as const;
export { ORIGIN };

/** What wrangler resolves an environment to: what the environment says, what it inherits, and its defaults. */
export type ResolvedConfig = Readonly<Record<string, unknown>>;

/**
 * What a static site with a small API needs. Every other key is a binding or a feature: a database, a container, a queue. Some cost money
 * and some belong to another project, so one that says anything stops the release until it is added here on purpose.
 */
const PLAIN = new Set(
  // The target and what it serves; then how wrangler bundles and runs it on this machine.
  `configPath userConfigPath topLevelName definedEnvironments targetEnvironment name main routes workers_dev preview_urls
   compatibility_date compatibility_flags assets observability send_metrics
   jsx_factory jsx_fragment rules build dev python_modules $schema`.split(/\s+/),
);

const says = (value: unknown): boolean =>
  typeof value === 'object' && value !== null ? Object.values(value).some(says) : value !== undefined && value !== null && value !== false;

/** Why this config isn't Flagmingo's production, one line each; none: it is. */
export function targetProblems(config: ResolvedConfig): string[] {
  const problems: string[] = [];
  const must = (key: string, wanted: unknown) => {
    if (JSON.stringify(config[key]) !== JSON.stringify(wanted)) problems.push(`${key} is ${JSON.stringify(config[key])}, not ${JSON.stringify(wanted)}`);
  };
  must('targetEnvironment', TARGET.environment);
  must('name', TARGET.worker);
  must('routes', [{ pattern: TARGET.hostname, custom_domain: true }]);
  must('workers_dev', false);
  must('preview_urls', false);
  must('observability', { enabled: false });
  // The game's files must never run the Worker's code (static assets are free, the Worker's requests are counted), and a missing one must
  // reach it (it answers 404, where Cloudflare would send the page as that script).
  const assets = config['assets'] as Record<string, unknown> | undefined;
  if (JSON.stringify(assets?.['run_worker_first']) !== '["/api/*"]') problems.push('assets.run_worker_first is not only "/api/*"');
  if (assets?.['not_found_handling'] !== 'none') problems.push('assets.not_found_handling is not "none"');
  if (config['route'] !== undefined) problems.push('it has a route besides its routes');
  if (config['account_id'] !== undefined) problems.push('it names an account: the repository is public, so CLOUDFLARE_ACCOUNT_ID does');
  for (const [key, value] of Object.entries(config)) {
    if (!PLAIN.has(key) && key !== 'route' && key !== 'account_id' && says(value)) problems.push(`it asks for ${key}, which this release doesn't know`);
  }
  return problems;
}

/** The config as wrangler itself reads it for this environment, by the wrangler apps/api deploys with. */
export function resolvedConfig(root: string, environment: string = TARGET.environment): ResolvedConfig {
  const api = join(root, 'apps/api');
  const wrangler = createRequire(join(api, 'package.json'))('wrangler') as {
    unstable_readConfig(args: { config: string; env: string }, options?: { hideWarnings?: boolean }): ResolvedConfig;
  };
  return wrangler.unstable_readConfig({ config: join(api, 'wrangler.jsonc'), env: environment }, { hideWarnings: true });
}

/** The folder wrangler uploads, and so the one to build and check. */
export function assetsFolder(root: string, config: ResolvedConfig): string {
  const { directory } = config['assets'] as { readonly directory: string };
  return resolve(root, 'apps/api', directory);
}

/** How a release marks its versions on Cloudflare, so the next one knows the Worker for its own. */
const VERSION_MESSAGE = 'Flagmingo release';

/** What a release writes on its version: the commit, and the number of the workflow's run, which a release by hand has none of. */
export const versionMessage = (commit: string, run?: number): string => `${VERSION_MESSAGE} ${commit}${run === undefined ? '' : ` run ${run}`}`;

interface Version {
  readonly id?: string;
  readonly annotations?: Readonly<Record<string, string>>;
  readonly metadata?: { readonly created_on?: string };
}

/** What `wrangler versions list --json` came to. */
export interface VersionsAnswer {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

export type Ownership = { readonly kind: 'ours' | 'new' } | { readonly kind: 'refuse'; readonly why: string };

/**
 * Whether the Worker of this name in the account is ours to replace: `wrangler deploy` overwrites whatever holds the name. One that no
 * release made is somebody else's; and where releases are recorded but no Worker exists, this is another account.
 */
export function ownership(answer: VersionsAnswer, hasReleased: boolean): Ownership {
  if (answer.status !== 0) {
    // Cloudflare's codes for a Worker the account doesn't have, as wrangler itself reads them (isWorkerNotFoundError).
    if (!/\bcode: (?:10007|10090)\b/.test(answer.stderr + answer.stdout)) {
      return { kind: 'refuse', why: `couldn't ask Cloudflare which Worker holds the name ${TARGET.worker}:\n${(answer.stderr || answer.stdout).trim()}` };
    }
    return hasReleased
      ? { kind: 'refuse', why: `there are releases, but this account has no Worker ${TARGET.worker}: is CLOUDFLARE_ACCOUNT_ID another account?` }
      : { kind: 'new' };
  }
  let versions: unknown;
  try {
    versions = JSON.parse(answer.stdout);
  } catch {
    versions = undefined;
  }
  if (!Array.isArray(versions)) {
    return { kind: 'refuse', why: `couldn't read the versions of ${TARGET.worker} that wrangler listed` };
  }
  return (versions as readonly Version[]).some((version) => version.annotations?.['workers/message']?.startsWith(VERSION_MESSAGE))
    ? { kind: 'ours' }
    : { kind: 'refuse', why: `this account has a Worker ${TARGET.worker} that no release made: deploying would overwrite it` };
}

/** A version that a release uploaded. */
export interface Released {
  readonly version: string;
  readonly commit: string;
  /** The workflow's run; undefined: by hand. */
  readonly run: number | undefined;
  /** When it was uploaded, in milliseconds. */
  readonly at: number;
}

/** The releases among what `wrangler versions list --json` answers, its ten newest versions at most; the newest first. */
export function releasedVersions(list: string): Released[] {
  const message = new RegExp(`^${VERSION_MESSAGE} ([0-9a-f]{7,40})(?: run (\\d+))?$`);
  return (JSON.parse(list) as readonly Version[])
    .flatMap(({ id, annotations, metadata }) => {
      const [, commit, run] = message.exec(annotations?.['workers/message'] ?? '') ?? [];
      const at = Date.parse(metadata?.created_on ?? '');
      return id === undefined || commit === undefined || Number.isNaN(at)
        ? []
        : [{ version: id, commit, run: run === undefined ? undefined : Number(run), at }];
    })
    .toSorted((a, b) => b.at - a.at);
}

/**
 * Why this run of the workflow may not put its commit live (ci.ts, by Cloudflare's versions) or hand out its app (publish.ts, by the
 * repository's tags): something newer was released since, which it would take back. "Re-run failed jobs" goes on with the commit picked back then, however long ago. A run released later has a higher number; a release by hand has none, and is
 * newer when it came after the pick.
 */
export function overtaken(
  released: readonly Pick<Released, 'commit' | 'run' | 'at'>[],
  { run, pickedAt }: { readonly run: number; readonly pickedAt: number },
): string | undefined {
  const newer = released.find((each) => (each.run === undefined ? each.at > pickedAt : each.run > run));
  if (newer === undefined) return undefined;
  const by = newer.run === undefined ? 'by hand' : `by run ${newer.run}`;
  return `${newer.commit.slice(0, 7)} was released ${by} after this run (${run}) picked its commit: start a new release instead of this run again`;
}

/** The version to roll back to from `live`: the newest one before it that isn't of the same commit. */
export function versionBefore(released: readonly Released[], live: Released): string | undefined {
  return released.find(({ at, commit }) => at < live.at && commit !== live.commit)?.version;
}

/** Where `hostname` leads in public DNS now. A name that isn't there, or has no such record, leads nowhere; DNS that can't be asked throws. */
export async function addressesOf(hostname: string): Promise<string[]> {
  const asked = [resolve4, resolve6, resolveCname].map((ask) =>
    ask(hostname).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENODATA' || error.code === 'ENOTFOUND') return [];
      throw error;
    }),
  );
  return (await Promise.all(asked)).flat();
}

/** A command that asks Cloudflare what the Worker's hostname and addresses are, beside what the config says; `--dry-run` changes nothing. */
export const TRIGGERS_QUESTION = ['triggers', 'deploy', '--dry-run', '--show-diff'] as const;

/** Whether Cloudflare answered that they are what the config says: the hostname is this Worker's, also while its site is down. */
export const holdsHostname = ({ status, stdout }: Pick<VersionsAnswer, 'status' | 'stdout'>): boolean =>
  status === 0 && stdout.includes('No changes detected to routes, custom domains');

/**
 * Why the hostname can't be taken, asked while no release is tagged in this clone: wrangler would ask whether to take it over with yes as the
 * answer Enter gives. It is ours when the Worker is (ownership) and either the site there is, or Cloudflare says that the Worker holds it: a
 * site that is down must not stop the release that mends it.
 */
export function hostnameProblem(owner: 'ours' | 'new', addresses: readonly string[], isOurs: boolean): string | undefined {
  if (addresses.length === 0 || (owner === 'ours' && isOurs)) return undefined;
  const why = owner === 'new' ? 'no release put it there' : "neither the site there nor Cloudflare says that it is our Worker's";
  return `${TARGET.hostname} already leads somewhere (${addresses.join(', ')}), and ${why}: find out what holds it, and remove that first`;
}

export type Deployment =
  | { readonly kind: 'deployed'; readonly version: string }
  /** The person said no to wrangler, which then puts nothing live and exits with 0. */
  | { readonly kind: 'declined' }
  /** The record doesn't say, so it may be live or not. */
  | { readonly kind: 'unknown' }
  /** It went live, but not (only) as Flagmingo's site. */
  | { readonly kind: 'elsewhere'; readonly why: string };

/**
 * What a `wrangler deploy` that ended well did, from the record it writes (WRANGLER_OUTPUT_FILE_PATH), a JSON object a line. Told no at
 * "Would you like to continue?" it writes a deployment whose version is null, and only that is a no. A record without the fields read here
 * may be another wrangler's way of saying that the site is live, so it is unknown; so is a no to replacing a split deployment, of which
 * wrangler writes nothing.
 */
export function deployment(record: string): Deployment {
  let deployed: Readonly<Record<string, unknown>> | undefined;
  try {
    deployed = record
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line) as Readonly<Record<string, unknown>>)
      .find(({ type }) => type === 'deploy');
  } catch {
    return { kind: 'unknown' };
  }
  const { worker_name: worker, version_id: version, targets } = deployed ?? {};
  if (version === null) return { kind: 'declined' };
  if (typeof worker !== 'string' || typeof version !== 'string' || !Array.isArray(targets)) return { kind: 'unknown' };
  // "flagmingo.app (custom domain)"
  const isOurs = worker === TARGET.worker && targets.length === 1 && String(targets[0]).split(' ')[0] === TARGET.hostname;
  return isOurs
    ? { kind: 'deployed', version }
    : { kind: 'elsewhere', why: `the Worker ${worker}, version ${version}, to ${targets.join(', ') || 'no address'}` };
}

/** The versions that are live, from `wrangler deployments status --json`; none where the answer names none. */
export function liveVersions(status: string): string[] {
  try {
    const { versions = [] } = JSON.parse(status) as { versions?: { version_id?: string }[] };
    return versions.flatMap(({ version_id: version }) => version ?? []);
  } catch {
    return [];
  }
}

/** The version a `wrangler versions upload` made, from the record it writes; undefined where that names no version of our Worker. */
export function uploadedVersion(record: string): string | undefined {
  try {
    const uploaded = record
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line) as Readonly<Record<string, unknown>>)
      .find(({ type }) => type === 'version-upload');
    const version = uploaded?.['version_id'];
    return uploaded?.['worker_name'] === TARGET.worker && typeof version === 'string' ? version : undefined;
  } catch {
    return undefined;
  }
}

# 0006 · Hosted as one Cloudflare Worker's static files, released from the owner's machine

Status: accepted, 2026-12-25, for the first deployment. The owner chose Cloudflare's free plan; nothing is live until the owner says so.
Releases from GitHub came later the same day: ADR 0008.

## Context

ADR 0001 left the release script to the first deployment. The repository isn't on GitHub yet, so no workflow can release. The game is some 220
files that need no server. Its players are children: no analytics, no third party (AGENTS.md), and Cloudflare turns some of both on by itself
on a free domain. The owner's account also runs another project, so a release that went astray could replace something that matters.

## Decision

- **One Worker, `flagmingo`, on the custom domain flagmingo.app** (`env.production` in `apps/api/wrangler.jsonc`), with no `workers.dev`
  address and no preview addresses, so there is one place the game can be reached. Local development keeps the config's top level.
- **The game stays off the Worker's code.** Static files are free and unlimited; the Worker's requests are counted. Only `/api/*` and an address no
  file has run it, and the release refuses any other setup.
- **A missing file is a 404 that nothing keeps**, from the Worker: an address whose last part has an extension. Any other unknown address opens
  the app. Cloudflare's own fallback for a single-page app would answer for a missing script with the page and that folder's year-long cache. An open page asks for
  the last release's files, and for some seconds after a release a new page may ask a place that doesn't have it yet, so a child's browser, or
  the offline copy, would have kept the page as that file.
- **Designed for the free plan's limits** whatever plan the account has: no binding or paid feature, so the site could move to a free
  account. The release refuses one it doesn't know.
- **A release is `scripts/release/release.ts`, on the owner's machine**, a dry run unless told otherwise. It is held to Flagmingo's own Worker and
  hostname by what wrangler resolves, not by what the file seems to say. Until a release is recorded it also refuses if the hostname leads
  anywhere, since wrangler offers to take a hostname over with yes as its default. The account's id comes from the environment, never from the
  repository, which will be public.
- **It checks, builds and uploads in a worktree of its own**, at the commit main was at. The main checkout is shared: an Android build there
  empties and refills the same `dist`, and a merge changes the Worker's code. What went live is read from the record wrangler writes, and only
  a version of our Worker on our hostname is recorded as a release.
- **No log of requests** (`observability` off): it would hold players' addresses.
- **The page is sent with `Cache-Control: no-transform`.** By its docs Cloudflare then adds none of its analytics beacon, email decoder and bot script. It
  also leaves out compression, so only the page has it (under 1 KB), never the code under `/assets`.
- **The Worker sends the site's headers itself** (`apps/api/src/siteHeaders.ts`), since Cloudflare applies `_headers` to static files only.
- **Settings Cloudflare keeps** (network error reports, analytics and the like) are the owner's checklist in `scripts/release/README.md`. The smoke check
  names the setting behind each header it finds.

## Left out

- A workflow that releases: it comes when the repository is on GitHub (it did: ADR 0008).
- A staging site: the smoke check runs against `wrangler dev` with the production environment.
- Retrying or rolling back by itself: a person looks first.

## Consequences

- Releases are recorded as tags on one machine until there is a remote to push them to.
- A new binding or feature has to be allowed in `scripts/release/target.ts` as well as put in the config.
- Cloudflare can add a feature that changes pages. The smoke check compares the page byte for byte, but from one place in the world: what is on
  only elsewhere shows in the settings alone.

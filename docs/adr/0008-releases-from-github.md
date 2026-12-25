# 0008 · Releases from GitHub, started by hand

Status: accepted, 2026-12-25; amended the same day (below). Adds to ADR 0006, which stays true for the hosting and for a release by hand.

## Context

ADR 0006 released from the owner's machine because the repository had no remote. It has one now, public, and the owner asked for releases and
Android builds from there. Everything such a workflow prints or keeps is read by strangers. The Cloudflare account also runs another project.
The Android app was handed out as debug APKs built by hand, signed with one machine's debug key.

## Decision

- **A person starts a release; a push never does.** `.github/workflows/release.yml` has `workflow_dispatch` alone, on `main`, behind the variable
  `DEPLOY_ENABLED`. It takes main's newest commit with green CI, or one that is named, on `main` with green CI.
- **The end-to-end suite runs first, in the release**, not on each push: it is the slowest check, and a push deploys nothing.
- **One implementation of the refusals and of the live check**, `scripts/release/site.ts`, for both ways. What each has of its own: by hand, a
  worktree, a lock, `pnpm check` and a terminal to ask in; in the workflow, the run's own conditions, and the digest of the build carried from
  the step that made it, without secrets, to the step that uploads it.
- **The workflow uploads a version and has the Worker serve it** (`wrangler versions upload`, then `versions deploy`), and never runs `wrangler
  deploy`. Without a terminal that command sends its hostnames with "override what is there" set, whoever holds them; the versions commands don't
  know hostnames. What they leave out (routes, `workers.dev`, preview addresses) is held to one value by `target.ts`, so nothing is missed. Making
  the Worker and taking the hostname stay with the first release, by hand, where a person is asked.
- **A run that is started again never takes a newer release back.** The version's message on Cloudflare has the commit and the run's number. A
  release is refused when a later run released something, or when a person did after this run picked its commit (a release by hand has no
  number). Where its commit is live already it uploads nothing, so that the version to roll back to stays the one before it. The app's version
  code is held to the last app's before the site is touched, and again right before the APK is handed out: "Re-run failed jobs" on a run whose
  site went live does only that part, however much later, and what was handed out when the run began says nothing by then.
- **A rollback isn't a release**, so the workflow doesn't know of it: started again, the run that was rolled back puts its commit live again.
  The README says so.
- **Whose the Worker is, its version's message says, not a tag**, by hand and in the workflow alike. A tag is for people: what changed since.
  The first release was made before the repository was public, of a commit whose history stays private, so its tag is never pushed: a tag
  publishes everything behind its commit. The pre-push hook refuses a tag whose commit isn't on origin's `main`, and any other ref whose history
  doesn't begin there. Whose the hostname is, a release by
  hand asks Cloudflare where it has no tag, so that a site that is down doesn't stop the release that mends it.
- **The token may edit one Worker, and no domain.** That is all these commands need. `wrangler deploy` would also need the domain's Workers Routes.
  What the token can still reach is in the README's checklist.
- **The Android app follows the site**, from the same commit, when something it is built from changed since the last one. What changed is judged by
  paths, and a path that isn't known to stay out counts. The last app's commit, version code, certificate and digest are in `flagmingo.json`, beside the
  APK on its release: the workflow keeps no other state.
- **The signed files are what is checked**, not what Gradle was told: the signature and its key, the id, the version code, that it isn't a
  debug build, the permissions, the test hooks. The certificate must be the last one's, and the one written down in `apk.ts`, since a phone refuses
  an update signed by another. While none is written down, no APK is handed out.
- **Each secret reaches one step.** The account's id is one of them, since GitHub prints a variable in the log. They belong to the
  environment `production`, limited to `main`. The jobs that write to the repository (the tag, the release) are others, with no secret, and
  no install of a package.

## Amendment: a release on GitHub for each run

First the APK was to replace the one on a standing pre-release, which the owner had to make by hand. The owner chose a release of its own for each
run instead: a history of versions with what changed in each, and nothing to set up by hand.

- **One release for a run, on the tag of what it put live.** With a new app it has the APK and its record, and is marked as the latest, so that one
  address always leads to the newest app. Without one it isn't, and says where the current app is.
- **A draft first, published once its files are there, and never changed after.** Nobody sees half a release, and GitHub's immutable releases can
  be on. A run started again finds its tag by the run's number in the tag's message, and finishes the draft on it. A run that builds the app
  for a commit that is released already gets a tag of its own, since the published release can't take the app in.
- **The last app is on the newest published release that has one**, not on GitHub's "latest", which a person can move. No such release means that
  this is the first app. An answer that isn't a list of releases, one file without the other, a record that can't be read, or an APK that isn't
  the record's stops the run.
- **An old run hands out no app once a later one released anything.** The tags name the runs, and the rule is the site's (`overtaken` in
  `target.ts`). Comparing version codes isn't enough: the later run may have built no app because it took the app's change back, or its release
  may have been deleted. An old run without an app ends green without a release: its text would count from a later one, which lists its
  changes already. A by-hand release's tag names no run and counts by its time, but stays on the owner's machine: the README says not to re-run
  an older run after one.
- **No release while the live site fails its check**, or the app that was to be built isn't there: the tag alone says what is live. "Re-run
  failed jobs" makes the release.

## Left out

- Uploading to Google Play: the bundle is kept with the run for when it comes.
- Rolling back by itself, and a staging site: as in ADR 0006.
- Skipping the end-to-end suite for a commit it already passed for: "Re-run failed jobs" covers the common case.

## What the first run showed

The first whole run was run 2, on 2026-12-25. Run 1 ended at its first step: setup-node caches by itself for the package manager that
`package.json` names, and that job has no pnpm. The jobs without it now say `package-manager-cache: false`.

- A token for one Worker is enough to list, upload and deploy versions and to read what is live.
- GitHub lets the workflow's token make the tag, and make and publish the release, with a newest commit on main that changes no workflow file.
  By GitHub's docs it is refused when the target "adds or modifies" a workflow file "relative to the repository's default branch", and a target
  that isn't named is that branch's newest commit, which can't differ from itself. A release right after a workflow change is still to be seen.
- `releases/latest/download/flagmingo.apk` leads to the new app.
- Cloudflare keeps counting the Worker as deployed by wrangler after a `versions deploy`: run 3 uploaded with `--strict`.
- For some seconds after a deployment the old version still answers for some addresses. Run 3's check saw the new service worker, asked for it
  again and got the old one. The whole check is now made again, for five minutes at most, until everything is right.

Still to be seen:

- That `releases/latest/download/flagmingo.apk` still leads to the app after a release without one.
- That Cloudflare answers a login as the tests' stand-in does when a release by hand asks whose the hostname is. If it doesn't, the release is
  refused, as it would be for a hostname that isn't ours.
- That a job canceled during the live check still passes its outputs on, so that the release is recorded. GitHub's docs say that outputs are
  evaluated at the end of each job, and nothing about a canceled one; its runner's source does it then too.
- That the build in the workflow is byte for byte the one made by hand of the same commit, with another version of Node. Only matters when a
  commit released by hand is released again from GitHub: the check would then find another build.

## Consequences

- The first release, a new hostname, and any change to routes or addresses are by-hand releases.
- Phones with a debug APK have to uninstall it once, which loses what it saved.
- A lost Android key can't be replaced, and the backup is the owner's.

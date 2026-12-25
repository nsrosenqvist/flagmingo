<!-- Loaded into every session and subagent: keep each line something Claude can't find by reading the code, or wouldn't
go and look for. Runbooks live in their folder's README, how-tos for one area in a skill, area rules in .claude/rules/. -->

# What this is
- A country quiz for kids, about maps and flags, inspired by Seterra. A web app on Cloudflare that also builds for Android (Capacitor).
- Its shape: `docs/adr/0001-stack-and-way-of-working.md`. What is next: `docs/roadmap.md`. A file named here that doesn't exist yet is a place to put it, not something you lost.

# Language
- Write American English in all code, comments, tests, docs, and commit messages ("color", "center", "neighbor", "favorite").
- Visible UI text lives only in `apps/web/src/presentation/i18n/locales/<locale>/<namespace>.json` (vue-i18n), never hard-coded in components or stores. en-US is the source; a new key gets every other locale's translation in the same change (`.claude/rules/i18n.md`).
- Country names are data, from `packages/countries`: one name per locale, and the form used in a sentence where it differs ("the Netherlands"); never typed in a message or a component.
- The locale is the player's setting; the device's language is only its default.
- The Worker sends codes and data, not sentences. The client words them.

# Commands
- `pnpm check`: lint (oxlint) + oxfmt's format check + typecheck + all unit tests. The coordinator's batch merge runs it; an agent runs its own area's checks (`flags-builder`).
- `pnpm exec vitest run <file>` inside a package runs one file. `pnpm coverage`: everything is unit-tested; keep it so.
- Web typecheck goes through the package's script, `pnpm --filter @flags/web typecheck` (bare `vue-tsc` checks nothing).
- Unit tests run on UTC's clock, as CI's do (`vitest.tmpdir.ts` sets `TZ`); `TEST_TZ=America/New_York` tries another zone.
- e2e (Playwright, `apps/web/e2e`) runs only in the coordinator's batches (skill `flags-e2e`).
- Ports on the owner's machine: web 5184, Worker 8887. Other software on it uses 5174, 5176, 5190–5239, 8787 and 8790+: stay off those.
- Play's store images and the link preview (`apps/web/brand/store.sh`, `link-preview.sh`, never at once) serve on 5185.

# Code style
- oxfmt formats (`.oxfmtrc.json`: single quotes, width 160; Markdown left alone): the pre-commit hook formats staged files, `pnpm check` checks. Git hooks: `scripts/git-hooks`.
- Where code goes (domain rule, use case and port, store): skill `flags-architecture`.
- UI: `docs/ui.md` (skill `flags-ui`, `.claude/rules/web.md`).
- Where to write:
  - A user-visible change updates its area's `docs/features/<area>.md`, in the present tense, replacing outdated text, not appending history.
  - Decisions and their history go in an ADR in `docs/adr`.
  - Data sources and their licenses go in `docs/data-sources.md` (the only sources table).
  - The roadmap is `docs/roadmap.md`; its status rows are the coordinator's, written as batches merge.
  - The README changes only when a headline feature is added or removed.
  - A folder's runbook goes in its README; a how-to for one area in a skill or `.claude/rules/`, not here.

# Workflow
- Agents commit to their worktree branch; the coordinator merges and pushes. No pull requests.
- Builders are the `flags-builder` agent: its rules replace a brief's boilerplate. How the coordinator merges and ships: skill `flags-coordinator`.
- Reviewers check a diff against `docs/review-checklist.md`, read from main; `scripts/guard-diff.sh <base> <branch>` lists its changes to checks.
- Push in batches, a few a day at most. Never push while CI runs: a push cancels it (the pre-push hook refuses). A push runs CI only; only a release deploys.
- This repository will be public. Never name the owner's other projects in it: not in a file, a comment, a branch or a commit message. Say "another project", and
  give the reason itself instead of pointing there.
- Commit messages have a descriptive subject and a body (the commit-msg hook refuses a message without one).
- On the owner's machine:
  - `/tmp` is RAM: with no `TMPDIR`, tests use a folder under `~/.cache` (`vitest.tmpdir.ts`). Point `TMPDIR` at disk for other heavy commands.
  - Many unrelated ENOSPC or timeout failures with `df` showing space: btrfs metadata is full (`btrfs filesystem usage /home`); delete idle worktrees' `node_modules`.

# Product rules
- The players are children. Collect no personal data, show no ads, send nothing to a third party that the game doesn't need to draw. Ask the owner before adding an account, analytics, or a link out of the app.
- Every mode comes in levels (`docs/adr/0002-game-modes-in-three-levels.md`). Easy is for a child who can't read: playable by ear and pictures alone. Medium and hard may ask for reading, typing and panning the map.
- A wrong answer teaches: show where the country is or whose flag it was, in neutral words. No lost lives, no shaming sounds, no streak that punishes a day off.
- A country must be reachable by a small finger: the tiny states (Vatican City, Tuvalu, Malta…) need a larger target than their shape.
- Never give the answer away: country labels are hidden while a question is open.
- Keep the UI native-feeling and uncluttered: Inter, Lucide icons, options behind a press, no hint pills.
- The map attribution is shown in full on desktop (license requirements). On mobile it may collapse into an ⓘ button whose panel shows it in full. Never hide it without the ⓘ.
- Flags are drawn at their true proportions, never cropped or stretched to a common shape.

# Gotchas
- Workers cancel a request's unfinished I/O when its response is sent. A module-level promise or lock that such I/O leaves pending then hangs every later request in the isolate. In-flight promises belong to the request; background work goes to `waitUntil`.
- The map is MapLibre with our own offline style and country shapes (ADR 0002). Liberty, for later modes, has borders and labels but no country polygons.
- `vitest` (watch) in one package sees no edit under `packages/`: use `vitest run` after domain changes.

---
name: flags-coordinator
description: How the coordinator (the parent session) gets agents' work to production in the flag quiz — designing with the owner, briefing flags-builder agents in worktrees, the reviews before a merge, merging reviewed branches in batches with scripts/coord/batch.sh (one check run per batch, failures back to their owners), the roadmap's status rows, e2e once per push batch, pushes and their limits, watching work overnight, and the machine's rules for long and heavy jobs and disk. Use when delegating a change, merging agents' branches, updating the roadmap after a merge, pushing or releasing, or leaving work running unattended.
---

# Getting agents' work to production

The coordinator designs with the owner, briefs, reviews, merges, pushes and releases; agents build. One loop: brief → build →
review → batch merge → roadmap → e2e → push → release → verify. The scripts are in `scripts/coord/` (its README); run them from
a copy in `~/.cache/flags-coord/run`, never from a tree a merge may change:

```sh
install -Dt ~/.cache/flags-coord/run scripts/coord/*.sh
```

## Designing with the owner

- The game's design is made together. How a mode plays, what it teaches, what it's called and how it looks is the owner's to
  decide: propose with a recommendation, show a mock-up or a playable page when words won't do, then build what was agreed.
- A decision that shapes later work goes in an ADR the same day, with what was turned down.

## Briefing builders

- Every code or docs change goes to the `flags-builder` agent with worktree isolation. Its definition carries the
  boilerplate (checks, never e2e, reports): the brief carries the goal, what is ruled out, the files to read and the scope.
- A worktree starts from a commit, so whatever a brief relies on must be committed on main first.
- A brief starts "First: `git merge --ff-only main`", so the agent builds on today's main.
- A gap or follow-up found along the way gets its agent in the same turn, never just "a follow-up".
- UI briefs point at `docs/ui.md`, skill `flags-ui` and the ui-reviewer.
- An agent hands back at most 200 words with its branch head, "ready for e2e" or "ready for verification", and what its
  roadmap row should say. Corrections mid-task go by SendMessage to the same agent.

## Reviews before a merge

- **structure-reviewer** on every feature branch; **ui-reviewer** for a `.vue` template, a visible string or the map's look.
- Reviewers read `docs/review-checklist.md` from main (`git show main:…`), never from the branch.
- Spawn non-isolated agents (the reviewers) with the main checkout as the working directory, never from inside a worktree.
  Briefs never ask anyone to check out or switch in another tree.
- A blocking finding goes back to the builder. Three review rounds on the same finding, then the owner decides.
- What holds a merge: a blocking finding, and any known bug, whatever the reviewer classed it, a pre-existing one in the
  code the branch touches included. Structural should-fixes and nits don't hold it: the branch goes into the next batch and
  they go to the same builder at once as a follow-up from main, named in the roadmap row or the follow-up's brief until they
  merge. A pre-existing bug elsewhere gets its own agent the same turn.

## Merging: in batches

Branches reach main in batches, never one at a time: merge several, run the full check once, send each failure to its owner.

```sh
~/.cache/flags-coord/run/batch.sh <name> <branch>…   # in the background; watch ~/.cache/flags-coord/batch/<name>/status
```

- `batch.sh` merges the reviewed branches in a batch tree. A conflict in the roadmap, an ADR or a features doc keeps both
  sides and is printed: tidy those lines on main afterwards. A branch with any other conflict is `LEFT OUT`: its agent
  merges main and it joins the next batch.
- Then every check runs once, in two or three heavyq jobs side by side: the web app's coverage; lint, the format check, typecheck
  and the other packages' tests and coverage, one after another; and the Android checks. Each has its own status line and log. The
  Android checks (the Kotlin unit tests, both merged manifests and their permissions, as CI's `Android unit tests` job runs on
  every push) run when the batch changes `apps/web/android`, `capacitor.config.ts` or the web app's dependencies
  (`logs/android-gate.log` says why, and whether it copied or synced); a failed `android-permissions` is a library asking for a
  permission: strip it in the manifest, or get the owner's yes. All green fast-forwards main. A `guard-diff` line names a branch
  that changes a check: look at each.
- A failure leaves main as it was and prints each failing check with its first lines and the branches that touched those
  files. Send each failure to its agent (log path, test name). When one branch's failure is clear, rerun without it:
  `batch.sh --drop <branch> <name>`. Nothing bisects by itself; `--remove <name>` clears a kept tree.
- Nothing is committed to main while a batch is testing: the fast-forward would fail. Queue your own commits for after it.
- `verify.sh <worktree> <label>` checks one branch on its own, for a branch that must be judged before its batch.

## The roadmap

`docs/roadmap.md`'s status rows are the coordinator's. Builders say in the hand-back what the row should say. Write the rows
after each batch merges, in one commit. Keep 2–4 steps of the architecture backlog in flight once it has any.

## e2e

Only the coordinator runs it, once per push batch, on main with the batch merged, before pushing (skill `flags-e2e`). Check
`uptime` first: with the load well above 20, e2e fails for the machine's sake. Hold agents' heavy jobs, and confirm a red spec
with a `SPECS` rerun.

## Pushes and releases

- The owner decides when the repository gets a remote and when the first push, deploy or release goes out. After that,
  batched pushes of main, about four a day at most. Never while CI runs: a push cancels it.
- Chain the checks and the push with `&&`, never `;`: a push has gone out after a failing test that way.
- Check that a CI run appears after the push. `gh run list --commit` needs the full 40-character SHA; a short one matches
  nothing. Give every watcher loop a timeout.
- Read each job's conclusion (`gh run view <id> --json jobs`), not only the run's: lint, unit tests, and Android unit tests. The
  Android job has never run (no remote yet): on the first push, read its log through, and expect its first run to be the slow,
  uncached one.
- After a release, verify the change on production in a browser before saying it works.

## Watching work

- A Monitor on each batch's `status` file (`ALL DONE` ends it) and the agents' hand-backs, and a recurring check-in cron
  while work is in flight: a monitor expires and a systemd job never notifies, so nothing may idle overnight. Crons are
  session-only: re-create the check-in after a restart.
- The owner asleep: never block on a question. Take the reversible recommended option and list the rest for the morning.
- The owner is often remote: send screenshots and mock-ups with SendUserFile, not as paths.

## The machine

- It is shared with other projects' agents. heavyq's slots and the Playwright locks are common to all of them
  (`~/.cache/coord-locks`), so a wait may be another project's job: leave its processes, locks, containers and emulator alone.
- A unit starts in `$HOME`, not your shell's directory: give `systemd-run` `--working-directory=` the main checkout.
- Long-lived jobs run under `systemd-run --user`, never `setsid`: a session crash kills its setsid children.
- Heavy jobs (coverage, full vitest runs, gradle, Playwright, data builds) go through `heavyq.sh` with `TMPDIR` under
  `~/.cache` (`/tmp` is RAM). `memwait.sh` before the emulator or another heavy step heavyq doesn't run.
- ENOSPC or many unrelated timeouts while `df` shows free space: btrfs metadata is full (`btrfs filesystem usage /home`).
  Delete this project's idle worktrees' `node_modules`; that frees space and keeps the agent resumable.
- Remove an agent's worktree only once its work is verified: its batch's e2e green, pushed, and checked on production. Until
  then the agent can be resumed, with its context, to fix what broke.

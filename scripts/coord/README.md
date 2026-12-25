# Coordinator scripts

The parent session's tools for running heavy jobs on one machine and merging agent branches into `main`.
Agents use `heavyq.sh` and `memwait.sh` only (`.claude/agents/flags-builder.md`).

| Script | What it does |
| --- | --- |
| `heavyq.sh <cmd…>` | Runs a heavy job (Playwright, coverage, a full vitest run, gradle, a data build) in a slot. Each slot is its own systemd user scope, capped at `MEMMAX` and pinned to its CPUs. `--slots` shows this machine's slots and which are free. |
| `memwait.sh [GB]` | Waits until that much memory is available (default 6). Use it before the emulator, which heavyq doesn't run. |
| `verify.sh <worktree> <label>` | The coordinator's check of one branch: lint, format, typecheck and coverage of the changed packages and their dependents, and gradle when Android changed. Writes `~/.cache/flags-coord/verify/<label>/summary.txt`. |
| `batch.sh <name> <branch>…` | Merges reviewed branches into `main` as one batch: below. |

`lib.sh` is sourced by the others. It finds the main checkout from `git worktree list`, so nothing names a path.

heavyq's slots and the Playwright locks are shared with the machine's other projects on purpose, so that together they don't overload it.
`heavyq.sh` and `memwait.sh` should stay the same in all of them.

## Merging a batch

```sh
~/.cache/flags-coord/run/batch.sh <name> <branch>…          # merge, check, fast-forward main
~/.cache/flags-coord/run/batch.sh --drop <branch> <name>    # the same batch again without a branch whose failure it is
~/.cache/flags-coord/run/batch.sh --no-checks <name> <b>…   # only the merging, to see the conflicts
~/.cache/flags-coord/run/batch.sh --remove <name>           # the kept tree and its branch go (logs stay)
tail -f ~/.cache/flags-coord/batch/<name>/status            # one line a merge and a check, then ALL DONE
```

- It merges each branch, in order, into `batch-<name>` (a worktree from `main`).
- A conflict confined to `docs/roadmap.md`, `docs/adr/*.md` and `docs/features/*.md` keeps both sides; in the roadmap, the incoming
  branch's row replaces ours. It prints the lines it wrote: tidy them on `main` afterwards. Any other conflict leaves that branch out
  (`LEFT OUT`), for its agent to merge `main` into it.
- Then every check, once, in two heavyq jobs side by side: the web app's coverage, and lint, the format check, typecheck and the other
  packages' tests and coverage one after another. Each check has its own line in `status` and its own log, `<name>/logs/<check>.log`; one that
  fails doesn't stop the next. If the shared job itself ends early, the checks it didn't finish fail, and `logs/small.log` has its output.
- The Android app is built when the batch changes `apps/web/android`, `apps/web/capacitor.config.ts` or the web app's dependencies.
  `androidGate.ts check` decides how, and says why in `logs/android-gate.log`: a change to the config or the dependencies syncs
  (`android:sync` writes Capacitor's generated files from the batch's own plugins); a change to the module alone copies the main
  checkout's generated files, if they name the tree's plugins, Gradle projects and config, and syncs otherwise. Then
  `:app:testDebugUnitTest` (the Kotlin unit tests, as CI runs them) and both merged manifests, and `android-permissions` fails on
  any permission of either beyond `apps/web/android/permissions.allow.json`. CI's Android job runs the same on every push, always
  syncing: a fresh checkout has no main checkout to copy from.
- Each merged branch also gets `scripts/guard-diff.sh` (`logs/guard-<branch>.txt`); a branch that changes a check is printed: look at each.
- All green: `main` fast-forwards in the main checkout (on `main` and clean, or it refuses) and the tree goes.
- A failure: `main` stays, the tree stays, and each failing check is printed with its first failing lines and the branches that touched the
  files they name. Send each to its agent; when one branch's failure is clear, `--drop` it.

The whole procedure: skill `flags-coordinator`.

## heavyq's queue

A waiting job holds a ticket in `heavyq-queue/` under `COORD_LOCK_DIR`. A project's batch and e2e go first; then the next free slot goes to
the project that holds the fewest, and within a project to the job that came first. The project is the repository of the folder the job is
started in, a worktree counting as its repository. Whatever a job leaves running (a daemon, a server) is stopped when its command ends, and
its gradle builds use no shared daemon. `scripts/coord/test/heavyq.sh` tries all this with `sleep` jobs, in about 20 seconds: run it after
changing the script.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `COORD_LOCK_DIR` | `~/.cache/coord-locks` | Locks: `heavy-N.lock`, `playwright.lock` and `playwright-2.lock` (shared with other projects), `flags-merge.lock` (one batch at a time, ours). |
| `COORD_TMP` | `~/.cache/coord-tmp` | Logs and `TMPDIR`s. On disk, since `/tmp` may be RAM. |
| `COORD_REPO` | from `git worktree list` | Any directory inside the repository, when the scripts run from a copy outside it. |
| `COORD_BATCH_DIR` | `~/.cache/flags-coord/batch` | `batch.sh`'s trees, logs and status files. |
| `COORD_SLOT_CPUS`, `COORD_SLOTS` | 5; from the CPUs and memory | heavyq's CPUs a slot and its slot count. |
| `COORD_PRIORITY` | unset | `1`: the job goes before every job without it. It counts only under `batch.sh` or `e2e-batch.sh` as they are on `main`; anywhere else heavyq says so and queues the job as usual. |
| `COORD_PROJECT` | the repository's folder | The project of a job started outside a repository. |
| `COORD_JOB_CPUS` | one slot's | The CPUs one heavyq job takes, in whole slots, all free at the same time. |
| `MEMMAX`, `CPUQ` | `8G`, the slot's CPUs | One heavyq job's memory cap and CPU quota. |
| `HEAVYQ` | this folder's `heavyq.sh` | What `batch.sh` runs its checks through (a stub to try the script without them). |

## Running them

Run them from a copy:

```sh
install -Dt ~/.cache/flags-coord/run scripts/coord/*.sh
COORD_REPO=<repository> ~/.cache/flags-coord/run/batch.sh <name> <branch>…
```

Never edit a script that a running unit reads. Bash reads a script as it runs, so an edit, a checkout or a merge that changes the file
breaks the run. Copy again once nothing runs.

---
name: flags-e2e
description: Run the flag quiz's end-to-end (Playwright) suite in a controlled way — only the coordinator (the parent session) runs it, once per push batch on main with the batch merged, before pushing, and hands failures back to the agent that owns them. Use before pushing a batch that changes a game mode, the map, a screen or a menu; whenever an agent's work needs e2e; and when briefing an agent (to tell it NOT to run e2e).
---

# End-to-end tests: the coordinator runs them, in batches

Browser tests run in the parent session, once per push batch, so they can be controlled and batched. Agents who each run
the suite queue for hours behind one lock and collide on a port. Agents do every other check.

The suite and `apps/web` don't exist yet. The first web scaffold gives it `apps/web/e2e`, a config that reads `E2E_PORT`, `E2E_PREVIEW`
and `CHROMIUM_PATH`, a `desktop` and a `mobile` project, and a build flag `VITE_TEST_HOOKS` for the map's test hooks: that is what
`e2e-batch.sh` expects.

## Who does what

**Agents** never run the suite or an existing spec. They run their area's checks; `npx playwright test --list` in `apps/web` when they
touch code e2e imports; and, for screenshots, a throwaway spec of their own on `E2E_PORT=$((5290 + RANDOM % 50))`, deleted afterwards.
They end their report with "ready for e2e" and the specs most likely affected.

**The coordinator** runs every e2e pass with `e2e-batch.sh` (next to this file), and only that.

## The loop

1. **Merge** the reviewed branches with `scripts/coord/batch.sh` (its README).
2. **Run one batch** on main as it will be pushed, in the background:
   ```
   .claude/skills/flags-e2e/e2e-batch.sh <name>
   ```
   Branches named after the name are merged on top in the batch's own tree, for a fix that isn't merged yet. A few specs only:
   `SPECS="e2e/findIt.spec.ts" e2e-batch.sh <name>`. Before a targeted run, grep `apps/web/e2e` for every testid and old string the batch
   changes and add each hit's spec. A change to a shared component or the map runs the full suite.
3. **Read `~/.cache/flags-coord/e2e/<name>/summary.txt`.**
   - All green: push.
   - `CONFLICT <branch>`: that agent merges main; run the batch without it.
   - `FAILED …`: find whose it is (the spec's area, `git log <last pushed>..main -- <files>`, the trace). Rerun just that spec to tell a
     real failure from a flaky one. Don't push a red main: the fix goes through the merge gate, or the merge is reverted.
   - `FLAKY …` (passed on retry): its owner finds the root cause, or deletes the test and writes down why. Never an added wait, a raised
     timeout or more retries.
   - The same finding after three fix rounds: decide it yourself or ask the owner.
4. **Hand back** to the owning agent with SendMessage: the test's name, the log path, the trace folder and what you saw.

## Machine rules

- At most two Playwright runs on the machine, other projects' included: slot 1 is `playwright.lock` in `~/.cache/coord-locks`, slot 2
  `playwright-2.lock`, taken only when load allows. The ports are this project's own (5184, 5186). A wait may be another project's run: never
  clear its lock, never take another port to get round one.
- 5185 is the store images' and the link preview's scripts (`apps/web/brand/store.sh`, `link-preview.sh`), not e2e.
- `TMPDIR` under `~/.cache`, never `/tmp` (RAM).
- After a `VITE_TEST_HOOKS` build of your own, `pnpm build` again: the Worker serves `dist`. The script needn't: it builds in its own
  tree, which goes when it ends.

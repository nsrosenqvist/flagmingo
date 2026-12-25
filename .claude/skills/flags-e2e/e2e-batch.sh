#!/usr/bin/env bash
# Runs the end-to-end suite the release way on main plus the given branches merged together, once, in one of the
# machine's two Playwright run slots. Only the coordinator (the parent session) runs it. See SKILL.md.
#
#   e2e-batch.sh <name> <branch>...           whole suite: the desktop project, then mobile
#   SPECS="e2e/findIt.spec.ts:30" e2e-batch.sh <name> <branch>...   only those specs, both projects
#
# The slots: each a lock and the port its run serves the app on (E2E_PORT, apps/web/e2e/origin.ts).
# The locks are the machine's, shared with its other projects; the ports are this one's.
#   1: playwright.lock in COORD_LOCK_DIR (~/.cache/coord-locks; PLAYWRIGHT_LOCK), port 5184: always.
#   2: playwright-2.lock there (PLAYWRIGHT_LOCK_2), port 5186: only while more than 12 GB of memory is
#      available and the 1-minute load average is under 14, when it's taken; else the batch waits for whichever slot it can take.
# Nothing two batches run writes to a shared path: each has its own tree (its checkout, node_modules, the build in dist),
# TMPDIR, Playwright results and logs under ~/.cache/flags-coord/e2e/<name>/, and its own port.
#
# Writes everything under ~/.cache/flags-coord/e2e/<name>/: summary.txt (one line a shard, then the failed tests), shard logs,
# Playwright's results (traces of failures). Exit 0 when every shard passed, 1 when a test failed, 3 on a merge conflict.
set -uo pipefail

name=${1:?usage: e2e-batch.sh <name> <branch>...}
shift
coord=$(cd "$(dirname "$0")/../../../scripts/coord" && pwd)
# shellcheck source=../../../scripts/coord/lib.sh
. "$coord/lib.sh"
repo=${COORD_REPO:-$(coord_main_checkout)} || exit 2
# heavyq from the coordinator's running copy (scripts/coord/README.md), else the repository's.
heavyq=${HEAVYQ:-$HOME/.cache/flags-coord/run/heavyq.sh}
[ -x "$heavyq" ] || heavyq=$coord/heavyq.sh
locks=([1]="${PLAYWRIGHT_LOCK:-$COORD_LOCK_DIR/playwright.lock}" [2]="${PLAYWRIGHT_LOCK_2:-$COORD_LOCK_DIR/playwright-2.lock}")
ports=([1]=5184 [2]=5186)
out=$HOME/.cache/flags-coord/e2e/$name
tree=$out/tree
summary=$out/summary.txt

mkdir -p "$out/tmp"
export TMPDIR=$out/tmp TZ=UTC CI=1 CHROMIUM_PATH=${CHROMIUM_PATH:-/usr/bin/chromium}

# A fresh worktree on main with each branch merged in: the batch is tested as it will land.
if [ ! -d "$tree" ]; then git -C "$repo" worktree add --detach "$tree" main >/dev/null || exit 2; fi
# The tree (a checkout and its node_modules) goes when the batch ends, however it ends: trees left behind fill the disk's
# btrfs metadata. Logs, summary and Playwright's results stay.
# KEEP_TREE=1 keeps it to look into a failure.
cleanup() {
  cd "$HOME" || return
  [ "${KEEP_TREE:-0}" = 1 ] && return
  git -C "$repo" worktree remove --force "$tree" >/dev/null 2>&1 || rm -rf "$tree"
  git -C "$repo" worktree prune
  rm -rf "$out/tmp"
}
trap cleanup EXIT
cd "$tree" || exit 2
git checkout -q --detach main && git reset -q --hard main
for b in "$@"; do
  if ! git merge -q --no-ff --no-edit "$b" >>"$out/merge.log" 2>&1; then
    git merge --abort 2>/dev/null
    echo "CONFLICT $b (see $out/merge.log)" | tee "$summary"
    exit 3
  fi
done
{ echo "batch $name on $(git rev-parse --short main): $*"; echo "head $(git rev-parse --short HEAD)"; } >"$summary"

pnpm install --frozen-lockfile --prefer-offline >"$out/install.log" 2>&1 || { echo "install failed" >>"$summary"; exit 2; }

run() {
  cd "$tree/apps/web" || return 2
  # vite alone, without the build script's typecheck: the batch's checks and CI typecheck. The app without its test hooks is what CI
  # and a release build, and both check that the hooks are gone.
  timeout 1800 env VITE_TEST_HOOKS=true pnpm exec vite build >"$out/build-hooks.log" 2>&1 || { echo "build failed" >>"$summary"; return 2; }
  local rc=0
  if [ -n "${SPECS:-}" ]; then
    for p in desktop mobile; do
      # A spec not tagged for a project finds no tests there: that isn't a failure.
      timeout 1800 env E2E_PREVIEW=1 npx playwright test $SPECS --project=$p --workers=2 --reporter=line --pass-with-no-tests \
        --output="$out/results-$p" >"$out/$p-specs.log" 2>&1 || rc=1
      echo "$p specs: $(grep -E '^ +[0-9]+ (passed|failed|flaky|skipped)' "$out/$p-specs.log" | tr -s ' ' | paste -sd, -)" >>"$summary"
    done
  else
    for p in desktop mobile; do
      timeout 3600 env E2E_PREVIEW=1 npx playwright test --project=$p --workers=2 --reporter=line \
        --output="$out/results-$p" >"$out/$p.log" 2>&1 || rc=1
      echo "$p: $(grep -E '^ +[0-9]+ (passed|failed|flaky|skipped)' "$out/$p.log" | tr -s ' ' | paste -sd, -)" >>"$summary"
    done
  fi
  grep -hE '^\s+[0-9]+\) \[' "$out"/*.log 2>/dev/null | sed 's/^ *//' | sort -u | sed 's/^/FAILED /' >>"$summary"
  # Passed only on a retry: listed too (their traces stay in results-*).
  awk '/^ +[0-9]+ flaky/{f=1;next} f&&/^ +\[/{sub(/^ +/,"");print;next} {f=0}' "$out"/*.log 2>/dev/null | sort -u | sed 's/^/FLAKY /' >>"$summary"
  return $rc
}
export -f run
export tree out summary SPECS

# Room for a second run beside the first: more than 12 GB available and a 1-minute load average under 14.
room_for_second() {
  awk '/^MemAvailable:/ { exit !($2 > 12 * 1048576) }' /proc/meminfo && awk '{ exit !($1 < 14) }' /proc/loadavg
}
# Takes slot 1, else slot 2 when there's room for it, else waits and tries again: sets slot and holds its lock on lock_fd
# until the script ends.
take_slot() {
  while :; do
    for slot in 1 2; do
      if [ "$slot" = 2 ] && ! room_for_second; then continue; fi
      exec {lock_fd}>>"${locks[$slot]}"
      flock -n "$lock_fd" && return
      exec {lock_fd}>&-
    done
    sleep 15
  done
}
take_slot
export E2E_PORT=${ports[$slot]}
echo "slot $slot, port $E2E_PORT" >>"$summary"

# The run doesn't inherit the lock's descriptor: a process it leaves behind can't keep the slot taken.
COORD_PRIORITY=1 "$heavyq" bash -c run {lock_fd}>&-
rc=$?
echo "done rc=$rc" >>"$summary"
cat "$summary"
exit $rc

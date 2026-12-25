#!/usr/bin/env bash
# The coordinator's verification run for one agent branch: agents run only the tests they touch while they
# work; this runs the whole check once, at the branch head, through heavyq's slots, and writes a summary the coordinator
# sends back to the agent.
#   lint and format:check (whole repo, cheap) · typecheck and coverage (which runs the tests) of the packages changed since
#   main and their dependents · the app module's gradle tests and lint when apps/web/android changed.
# Usage: verify.sh <worktree> <label>   → ~/.cache/flags-coord/verify/<label>/summary.txt (one line "done rc=N" at the end)
set -uo pipefail
case "${1:-}" in '' | -h | --help) sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;; esac
wt=$1; label=${2:?usage: verify.sh <worktree> <label>}
S=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=lib.sh
. "$S/lib.sh"
out=$HOME/.cache/flags-coord/verify/$label; rm -rf "$out"; mkdir -p "$out"
export TMPDIR=$COORD_TMP/flags-verify-$label; mkdir -p "$TMPDIR"
sum=$out/summary.txt
cd "$wt" || { echo "no worktree $wt" > "$sum"; echo "done rc=2" >> "$sum"; exit 2; }
head=$(git rev-parse --short HEAD); base=$(git merge-base main HEAD)
echo "verify $label at $head (base $(git rev-parse --short "$base")), $(date +%H:%M)" > "$sum"
[ -n "$(git status --porcelain --untracked-files=no)" ] && echo "note: uncommitted changes in the worktree are included" >> "$sum"
pnpm install --frozen-lockfile --offline > "$out/install.log" 2>&1 || echo "install: failed (see install.log)" >> "$sum"
# pnpm's "[ref]" filter finds no project inside a worktree (it diffs from the outer repository), so the changed packages are listed here and filtered by directory.
changed=$(git diff --name-only "$base" HEAD)
if echo "$changed" | grep -qvE '^(packages|apps|tools)/[^/]+/|^docs/|^\.claude/|^\.github/|\.md$'; then
  filters=(--filter './**')   # a root file changed (lockfile, tsconfig, workspace): everything
else
  filters=(); for d in $(echo "$changed" | grep -oE '^(packages|apps|tools)/[^/]+' | sort -u); do [ -f "$d/package.json" ] && filters+=(--filter "...{./$d}"); done
fi
# The tools' guards and checks read every package's sources but depend on none, so pnpm's dependents never include them:
# always run them.
filters+=(--filter './tools/*')
echo "packages: ${filters[*]:-none}" >> "$sum"
nonempty() { [ ${#filters[@]} -gt 0 ] || { echo "(no package changed)"; return 0; }; "$@"; }
rc=0
step() { # step <name> <command…>
  local name=$1; shift
  if "$@" > "$out/$name.log" 2>&1 && ! grep -q "No projects matched" "$out/$name.log"; then echo "$name: ok" >> "$sum"
  else rc=1; echo "$name: FAILED (log: $out/$name.log)" >> "$sum"
    grep -E "FAIL |×|Error:|error TS|ERROR: Coverage|AssertionError|timed out|✗|FAILED" "$out/$name.log" | grep -v "^\s*$" | head -12 | sed 's/^/    /' >> "$sum"
  fi
}
step lint "$S/heavyq.sh" timeout 900 pnpm lint
step format timeout 600 pnpm format:check
step typecheck nonempty "$S/heavyq.sh" timeout 1800 pnpm -r "${filters[@]}" run --if-present typecheck
step coverage nonempty "$S/heavyq.sh" timeout 3600 pnpm -r "${filters[@]}" --workspace-concurrency=1 run --if-present coverage
grep -hE "Test Files|ERROR: Coverage" "$out/coverage.log" | sed 's/^/    /' >> "$sum"
if [ -f apps/web/android/gradlew ] && grep -q '^apps/web/android/' <<< "$changed"; then
  # A worktree has no git-ignored local.properties (sdk.dir): take the main checkout's.
  main=$(coord_main_checkout "$wt")
  [ -f apps/web/android/local.properties ] || cp "$main/apps/web/android/local.properties" apps/web/android/local.properties
  # The app module needs Capacitor's generated files (android:sync: a web build and cap sync) once per worktree.
  if [ ! -f apps/web/android/capacitor-cordova-android-plugins/cordova.variables.gradle ]; then
    step android-sync "$S/heavyq.sh" timeout 1800 pnpm --filter @flags/web run android:sync
  fi
  step android-app bash -c "cd apps/web/android && \"$S/heavyq.sh\" timeout 2400 ./gradlew :app:testDebugUnitTest :app:lintDebug --console=plain"
fi
echo "done rc=$rc $(date +%H:%M)" >> "$sum"
exit $rc

#!/usr/bin/env bash
# Merges reviewed agent branches into main as one batch: every branch merged into a batch tree, the whole
# check run once for all of them, main fast-forwarded only when everything passes. One batch at a time (flags-merge.lock).
#
#   batch.sh [--no-checks] <name> <branch>...     a new batch from main
#   batch.sh --drop <branch> [--drop …] <name>     the same batch again without those branches (rebuilt, every check rerun)
#   batch.sh --remove <name>                        removes a kept batch tree and its branch (logs stay)
#
# Merging: each branch in order, as a merge commit on branch batch-<name> in ~/.cache/flags-coord/batch/<name>/tree (COORD_BATCH_DIR).
# A conflict only in docs/roadmap.md, docs/adr/*.md or docs/features/*.md is resolved by keeping both sides; in the roadmap the
# incoming branch's table row or bold-titled item wins over ours. Printed as "resolved", for the coordinator to tidy. Any other
# conflict leaves that branch out ("LEFT OUT"); the batch goes on.
# Checks, in heavyq slots side by side: the web app's coverage; in one job, one after another, lint, format:check, typecheck, the
# coverage of api, domain and contracts (those that exist) and the other packages' tests; and the Android app when the batch changes
# it, its config or the web app's dependencies: :app:testDebugUnitTest (the Kotlin unit tests, as CI runs them) and the debug and
# release merged manifests, their permissions against an allow-list.
# Writes <dir>/status: "merge <branch> ok|resolved <files>|LEFT-OUT <files>", then "<check> <exit code>" as each ends, then
# "main <commit>|unchanged" and "ALL DONE". Logs in <dir>/logs. Exit 0 merged (or --no-checks), 1 a check failed, 2 an error.
# All green: main fast-forwards in the main checkout (it must be on main and clean) and the tree goes. A failure: main stays,
# each failing check is printed with its first failing lines and the batch's branches that touched those files; the tree stays.
# A merged branch that changes a check (scripts/guard-diff.sh) is named, with its list in <dir>/logs/guard-<branch>.txt.
set -uo pipefail
usage() { sed -n '2,21p' "$0" | sed 's/^# \{0,1\}//'; }
S=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=lib.sh
. "$S/lib.sh"

checks=1 remove=0 drops=()
while [ $# -gt 0 ]; do
  case "$1" in
    -h | --help) usage; exit 0 ;;
    --no-checks) checks=0; shift ;;
    --drop) drops+=("${2:?--drop needs a branch}"); shift 2 ;;
    --remove) remove=1; shift ;;
    --*) echo "unknown option $1" >&2; usage >&2; exit 2 ;;
    *) break ;;
  esac
done
name=${1:-}; [ -n "$name" ] || { usage >&2; exit 2; }
shift
case "$name" in *[!A-Za-z0-9._-]*) echo "a batch name is letters, digits, '.', '_' and '-'" >&2; exit 2 ;; esac
main=$(coord_main_checkout "$PWD") || exit 2
out=${COORD_BATCH_DIR:-$HOME/.cache/flags-coord/batch}/$name
tree=$out/tree
bbranch=batch-$name

remove_tree() {
  cd "$HOME" || return
  git -C "$main" worktree remove --force "$tree" >/dev/null 2>&1 || rm -rf "$tree"
  git -C "$main" worktree prune
  git -C "$main" branch -q -D "$bbranch" 2>/dev/null
  rm -rf "$out/tmp"
}
if [ "$remove" = 1 ]; then remove_tree; echo "removed $tree and $bbranch (logs kept in $out)"; exit 0; fi

# The branches: those given, else the batch's last list (for --drop); minus the dropped ones.
if [ $# -eq 0 ]; then
  [ -f "$out/branches" ] || { echo "no branches given, and no earlier batch $name to take them from" >&2; exit 2; }
  mapfile -t given < "$out/branches"
else given=("$@"); fi
branches=()
for b in "${given[@]}"; do
  keep=1; for d in "${drops[@]}"; do [ "$b" = "$d" ] && keep=0; done
  if [ "$keep" = 1 ]; then branches+=("$b"); else echo "dropped $b"; fi
done
[ ${#branches[@]} -gt 0 ] || { echo "no branches left in the batch" >&2; exit 2; }

# One batch of this repository at a time: two would both move main. The lock is this repository's own, since other projects on
# the machine share COORD_LOCK_DIR for heavyq's slots.
exec 9>"$COORD_LOCK_DIR/flags-merge.lock"
flock -n 9 || { echo "waiting for another batch ($COORD_LOCK_DIR/flags-merge.lock)"; flock 9; }

mkdir -p "$out/logs" "$out/tmp"
rm -f "$out"/logs/* "$out/status" "$out"/resolved-*.txt "$out"/files-*.txt
printf '%s\n' "${branches[@]}" > "$out/branches"
status=$out/status
note() { echo "$*" >> "$status"; }

if [ -n "$(git -C "$main" status --porcelain --untracked-files=no)" ] || [ "$(git -C "$main" rev-parse --abbrev-ref HEAD)" != main ]; then
  echo "note: the main checkout is not on main or not clean: the batch can't fast-forward it until it is"
fi

# The tree: kept from an earlier run of this batch (its node_modules and Android files with it), else a new worktree.
base=$(git -C "$main" rev-parse main) || exit 2
if [ -d "$tree/.git" ] || [ -f "$tree/.git" ]; then
  git -C "$tree" merge --abort >/dev/null 2>&1
  git -C "$tree" checkout -q -f -B "$bbranch" "$base" || exit 2
  git -C "$tree" reset -q --hard "$base"
else
  git -C "$main" worktree add -q -f -B "$bbranch" "$tree" "$base" || exit 2
fi
cd "$tree" || exit 2
echo "batch $name on main $(git rev-parse --short "$base"): ${branches[*]}"

# A conflict hunk's resolution, in place: both sides kept (ours, then the incoming side), as `git merge-file --union` would, a
# non-empty line both sides have only once, and a blank line before an incoming heading that follows a paragraph of ours.
# In the roadmap ($2 = roadmap) an ours line that is a table row or a "- **Title**" item the incoming side also has, by its
# first cell or title, is dropped: the incoming side's wins. Writes what it did to $3 (one line a hunk).
resolve_union() {
  local file=$1 mode=$2 report=$3 tmp
  tmp=$(mktemp "$out/tmp/resolve.XXXXXX")
  awk -v mode="$mode" -v report="$report" -v file="$file" '
    function key(l,  s) {
      if (mode != "roadmap") return "line:" l
      if (l ~ /^\|/) { s = l; sub(/^\|[ \t]*/, "", s); sub(/[ \t]*\|.*$/, "", s); return "row:" s }
      if (l ~ /^- \*\*/) { s = l; sub(/^- \*\*/, "", s); sub(/\*\*.*$/, "", s); return "item:" s }
      return "line:" l
    }
    function flush(  i, k, dropped, start) {
      split("", tk)
      for (i = 1; i <= nt; i++) tk[key(T[i])] = 1
      start = out + 1; dropped = ""
      for (i = 1; i <= no; i++) {
        k = key(O[i])
        # The same row or item on both sides: the incoming one. The same non-empty line: once.
        if (O[i] != "" && (k in tk)) { if (k ~ /^(row|item):/) dropped = dropped " [" substr(k, index(k, ":") + 1) "]"; continue }
        print O[i]; out++; prev = O[i]
      }
      # A heading the incoming side adds after a paragraph of ours (both appended a section) gets its blank line.
      if (nt > 0 && T[1] ~ /^#/ && prev != "") { print ""; out++ }
      for (i = 1; i <= nt; i++) { print T[i]; out++; prev = T[i] }
      printf "%s: lines %d-%d%s\n", file, start, out, (dropped == "" ? "" : ", ours dropped for the incoming:" dropped) >> report
    }
    state == 0 && /^<<<<<<<( |$)/ { state = 1; no = 0; nt = 0; next }
    state == 1 && /^\|\|\|\|\|\|\|( |$)/ { state = 3; next }
    (state == 1 || state == 3) && /^=======$/ { state = 2; next }
    state == 2 && /^>>>>>>>( |$)/ { flush(); state = 0; next }
    state == 1 { O[++no] = $0; next }
    state == 2 { T[++nt] = $0; next }
    state == 3 { next }
    { print; out++; prev = $0 }
    END { if (state != 0) exit 1 }
  ' "$file" > "$tmp" && mv "$tmp" "$file"
}

is_doc() { case "$1" in docs/roadmap.md | docs/adr/*.md | docs/features/*.md) return 0 ;; esac; return 1; }

merged=()
for b in "${branches[@]}"; do
  if ! git rev-parse -q --verify "$b^{commit}" >/dev/null; then echo "LEFT OUT $b: no such branch"; note "merge $b LEFT-OUT no-such-branch"; continue; fi
  subjects=$(git log --format='- %s' "HEAD..$b" | head -20)
  if git merge -q --no-ff --no-commit "$b" > "$out/logs/merge-$(echo "$b" | tr / -).log" 2>&1; then
    if ! git rev-parse -q --verify MERGE_HEAD >/dev/null; then echo "$b: already merged"; note "merge $b already-merged"; continue; fi
    git commit -q -m "Merge $b (batch $name)" -m "$subjects" || { git merge --abort; echo "LEFT OUT $b: commit failed"; continue; }
    echo "merged $b"; note "merge $b ok"; merged+=("$b"); continue
  fi
  mapfile -t conflicted < <(git diff --name-only --diff-filter=U)
  bad=() report="$out/resolved-$(echo "$b" | tr / -).txt"
  [ ${#conflicted[@]} -gt 0 ] || bad=("(no conflicted file: see $out/logs/merge-$(echo "$b" | tr / -).log)")
  for f in "${conflicted[@]}"; do
    # Both sides must have the file (no modify/delete conflict), and the resolution must leave no marker.
    stages=$(git ls-files -u -- "$f" | awk '{ print $3 }' | sort -u | tr -d '\n')
    if is_doc "$f" && [[ $stages == *2*3* ]] && resolve_union "$f" "$([ "$f" = docs/roadmap.md ] && echo roadmap || echo union)" "$report" \
      && ! grep -qE '^(<<<<<<<|>>>>>>>)( |$)' "$f"; then git add -- "$f"
    else bad+=("$f"); fi
  done
  if [ ${#bad[@]} -gt 0 ]; then
    git merge --abort; git reset -q --hard HEAD
    echo "LEFT OUT $b: conflict in ${bad[*]}"; note "merge $b LEFT-OUT ${bad[*]}"; rm -f "$report"; continue
  fi
  git commit -q -m "Merge $b (batch $name)" -m "$subjects" -m "Docs conflicts resolved by keeping both sides (batch.sh): ${conflicted[*]}" \
    || { git merge --abort; echo "LEFT OUT $b: commit failed"; continue; }
  echo "merged $b, resolved ${conflicted[*]}:"; sed 's/^/    /' "$report"
  note "merge $b resolved ${conflicted[*]}"; merged+=("$b")
done
[ ${#merged[@]} -gt 0 ] || { echo "nothing merged"; note "main unchanged"; note "ALL DONE"; exit 2; }
# Each merged branch's own files, for naming who touched a failing file; and its changes to checks (the merge gate's
# guard-diff, docs/review-checklist.md), for a look on purpose.
for b in "${merged[@]}"; do
  f=$(echo "$b" | tr / -)
  git diff --name-only "$base...$b" > "$out/files-$f.txt"
  [ -x scripts/guard-diff.sh ] && scripts/guard-diff.sh "$base" "$b" > "$out/logs/guard-$f.txt" 2>&1
  [ -s "$out/logs/guard-$f.txt" ] && echo "guard-diff $b: changes to checks, look at each ($out/logs/guard-$f.txt)"
done
touched=$(cat "$out"/files-*.txt | sort -u)

if [ "$checks" = 0 ]; then
  echo "--no-checks: stopped before the checks; batch head $(git rev-parse --short HEAD), main unchanged (remove: batch.sh --remove $name)"
  note "main unchanged"; note "ALL DONE"; exit 0
fi

export TMPDIR=$out/tmp
pnpm install --frozen-lockfile --prefer-offline > "$out/logs/install.log" 2>&1 || { echo "install failed (log: $out/logs/install.log)"; note "install 1"; note "main unchanged"; note "ALL DONE"; exit 2; }

# check <name> <directory in the tree> <command…>: runs it, logs it, and adds "<name> <exit code>" to the status.
check() {
  local n=$1 dir=$2 rc=0; shift 2
  (cd "$tree/$dir" && "$@") > "$out/logs/$n.log" 2>&1 || rc=$?
  ((rc == 0)) && grep -q "No projects matched" "$out/logs/$n.log" && rc=3
  note "$n $rc"
  return "$rc"
}
# With priority: the batch takes the next free slot before any builder's job (heavyq.sh).
hq=(env COORD_PRIORITY=1 "${HEAVYQ:-$S/heavyq.sh}")
check coverage-web apps/web "${hq[@]}" timeout 3600 pnpm exec vitest run --coverage --reporter=minimal --coverage.reporter=text-summary &
# The rest take seconds each and share one job, one after another: a job for each spent most of the batch waiting for slots.
# Each still has its own log and its own line in the status, and one that fails doesn't stop the next.
small=(lint format typecheck)
small_checks() {
  local p others=(--filter '!./apps/web')
  check lint . timeout 900 pnpm lint
  check format . timeout 600 pnpm format:check
  check typecheck . timeout 1800 pnpm typecheck
  for p in "$@"; do
    others+=(--filter "!./$p")
    check "coverage-${p##*/}" "$p" timeout 3600 pnpm exec vitest run --coverage --reporter=minimal --coverage.reporter=text-summary
  done
  check tests . timeout 2400 pnpm -r "${others[@]}" run test
  return 0
}
# The packages whose coverage is measured. The other packages' tests leave these out: only the ones that exist, since a filter
# that names no package reads as a check that ran nothing (check, above).
measured=()
for p in apps/api packages/domain packages/contracts; do
  [ -f "$p/package.json" ] && measured+=("$p") && small+=("coverage-${p##*/}")
done
small+=(tests)
export tree out status
export -f note check small_checks
(
  rc=0
  "${hq[@]}" bash -c 'set -uo pipefail; small_checks "$@"' small_checks "${measured[@]}" > "$out/logs/small.log" 2>&1 || rc=$?
  # A job that ends early (out of memory, a slot it never got) leaves checks without a line: each of those failed.
  for n in "${small[@]}"; do
    grep -q "^$n [0-9]" "$status" && continue
    echo "Error: $n didn't finish: the job it shares with the other small checks ended with $rc ($out/logs/small.log)" >> "$out/logs/$n.log"
    note "$n $((rc == 0 ? 1 : rc))"
  done
) &
# The Android app, once the project exists and the batch changes what it builds. scripts/coord/androidGate.ts, the batch's own, decides
# and says why (logs/android-gate.log): "sync" when the web app's dependencies or capacitor.config.ts change, since a Capacitor plugin
# brings an Android library and its permissions; "copy" when only the module changes and the main checkout's generated files fit.
android=
if [ -f apps/web/android/gradlew ] && [ -f scripts/coord/androidGate.ts ]; then
  android=$(node scripts/coord/androidGate.ts check "$base" HEAD --main "$main" 2> "$out/logs/android-gate.log") || note "android-gate $?"
fi
if [ -n "$android" ]; then
  (
    # A worktree has none of Capacitor's git-ignored generated files: copied from the main checkout, or written by android:sync.
    if [ "$android" = copy ]; then
      check android-copy . node scripts/coord/androidGate.ts copy --main "$main" || exit
    else
      check android-sync . "${hq[@]}" timeout 1800 pnpm --filter @flags/web run android:sync || exit
    fi
    # The SDK and JDK of the flags-android skill (local.properties is git-ignored, so the tree has none).
    export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}" JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-21-openjdk}"
    check android-app apps/web/android "${hq[@]}" timeout 2400 ./gradlew :app:testDebugUnitTest :app:processDebugManifest :app:processReleaseManifest --console=plain || exit
    # What the debug and release builds ask for, the libraries' permissions included, against apps/web/android/permissions.allow.json.
    check android-permissions . node scripts/coord/androidGate.ts permissions
  ) &
fi
wait

failed=$(awk 'NF == 2 && $1 != "merge" && $1 != "main" && $2 != 0 { print $1 }' "$status")
if [ -z "$failed" ]; then
  cd "$main" || exit 2
  if [ "$(git rev-parse --abbrev-ref HEAD)" != main ] || [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "NOT MERGED: every check passed, but the main checkout is not on main or not clean; merge with: git merge --ff-only $bbranch"
    note "main unchanged"; note "ALL DONE"; exit 2
  fi
  if ! git merge -q --ff-only "$bbranch"; then
    echo "NOT MERGED: every check passed, but main moved since the batch began; run the batch again"
    note "main unchanged"; note "ALL DONE"; exit 2
  fi
  echo "main $(git rev-parse --short HEAD): merged ${merged[*]}"; git diff --stat "$base..HEAD" | tail -1
  note "main $(git rev-parse --short HEAD)"; note "ALL DONE"
  remove_tree
  exit 0
fi

echo "NOT MERGED: main unchanged; the tree stays for a rerun (batch.sh --drop <branch> $name)"
for n in $failed; do
  log=$out/logs/$n.log
  echo "FAILED $n (log: $log)"
  lines=$(grep -E " FAIL |×|Error:|error TS|ERROR: Coverage|AssertionError|timed out|✗|FAILED|\[[^]]+:[0-9]+:[0-9]+\]" "$log" | head -4)
  [ -n "$lines" ] || lines=$(grep -v '^\s*$' "$log" | tail -3)
  # shellcheck disable=SC2001 # each line of several
  sed 's/^/    /' <<< "$lines"
  # The batch's branches that touched a file the failure names (paths in packages are matched by their tail).
  owners=$(grep -oE '[A-Za-z0-9_@.-]+(/[A-Za-z0-9_@.-]+)+\.(ts|tsx|vue|js|mjs|kt|kts|json|md)' <<< "$lines" | sort -u | while read -r f; do
    for b in "${merged[@]}"; do grep -qE "(^|/)${f//./\\.}$" "$out/files-$(echo "$b" | tr / -).txt" && echo "$b"; done
  done | sort -u | paste -sd' ')
  echo "    touched by: ${owners:-none of the batch's branches by those files' names}"
done
note "main unchanged"; note "ALL DONE"
exit 1

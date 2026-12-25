#!/usr/bin/env bash
# heavyq's queue, with sleep jobs in a lock folder of its own and two small repositories as the projects "one" and "two". Run it
# by hand after changing heavyq.sh (about 20 seconds). No step counts on a time: jobs hold their slot until they are released.
#   scripts/coord/test/heavyq.sh
set -euo pipefail
coord=$(cd "$(dirname "$0")/.." && pwd)
hq=$coord/heavyq.sh
work=$(mktemp -d "$HOME/.cache/heavyq-test.XXXXXX")
trap 'kill $(jobs -p) 2>/dev/null || true; rm -rf "${work:?}"' EXIT
export COORD_TMP=$work/tmp COORD_SLOT_CPUS=1 MEMMAX=256M
unset COORD_PRIORITY COORD_PROJECT COORD_JOB_CPUS GRADLE_OPTS
order=$work/order
# Plenty of memory, whatever the machine has now: every slot is open.
export COORD_MEMINFO=$work/meminfo
printf 'MemTotal: 67108864 kB\nMemAvailable: 67108864 kB\n' >"$COORD_MEMINFO"

# The two projects; each has a batch.sh on main that runs a job with priority.
for p in one two; do
  mkdir -p "$work/$p/scripts"
  printf '#!/usr/bin/env bash\nCOORD_PRIORITY=1 "$@"\nexit $?\n' >"$work/$p/scripts/batch.sh"
  git -C "$work/$p" init -q -b main
  git -C "$work/$p" add .
  git -C "$work/$p" -c user.name=test -c user.email=test@example.com -c core.hooksPath=/dev/null commit -qm batch
done
git -C "$work/one" worktree add -q --detach "$work/one-worktree"
mkdir "$work/copy" "$work/edited" "$work/one-worktree/package"
cp "$work/one/scripts/batch.sh" "$work/copy/batch.sh"
{ cat "$work/one/scripts/batch.sh"; echo '# edited'; } >"$work/edited/batch.sh"

fail() { echo "FAIL: $*"; exit 1; }
tickets() { find "$COORD_LOCK_DIR/heavyq-queue" -name '[01]-*' ! -name '*.project' 2>/dev/null | wc -l; }
await_tickets() { # waits (up to a minute) until the queue holds $1 tickets
  for _ in $(seq 600); do (($(tickets) == $1)) && return; sleep 0.1; done
  fail "expected $1 waiting, saw $(tickets)"
}
declare -A pids
start() { # start <slots>: a new machine with that many slots, nothing running
  export COORD_LOCK_DIR=$work/locks-$RANDOM$RANDOM COORD_SLOTS=$1
  pids=(); : >"$order"
}
# hold <slot> <project>: a job that takes that slot, the lowest free one, until `release <slot>`.
hold() {
  # shellcheck disable=SC2016 # the job's own shell expands it
  (cd "$work/$2" && exec "$hq" bash -c 'touch "$0-held"; until [ -e "$0" ]; do sleep 0.1; done' "$COORD_LOCK_DIR/release-$1") & pids[hold$1]=$!
  # The job says so itself: trying the slot's lock here would make it look busy to a job that is taking it.
  for _ in $(seq 600); do [ -e "$COORD_LOCK_DIR/release-$1-held" ] && return; sleep 0.1; done
  fail "slot $1 was not taken"
}
release() { touch "$COORD_LOCK_DIR/release-$1"; }
await_ran() { # until $1 of the queued jobs have run
  for _ in $(seq 600); do (($(wc -l <"$order") >= $1)) && return; sleep 0.1; done
  fail "expected $1 jobs to run, saw $(paste -sd ' ' "$order")"
}
await_kept() { # until slots are kept for a wide job
  for _ in $(seq 600); do grep -qs ' first$' "$COORD_LOCK_DIR/heavyq-queue/"*.project && return; sleep 0.1; done
  fail "no slots kept for the wide job"
}
# queue <name> <project> [command before heavyq…]: a job that writes its name, once it holds its ticket.
queue() {
  local name=$1 dir=$work/$2 n; n=$(($(tickets) + 1)); shift 2
  (cd "$dir" && exec "${@:-$hq}" bash -c 'echo "$0" >> "$1"; sleep 0.3' "$name" "$order") 2>"$work/err-$name" & pids[$name]=$!
  await_tickets "$n"
}
expect() { # expect <what it shows> <order>: every job ends, in that order, and leaves no ticket
  local got
  wait "${pids[@]}"
  got=$(paste -sd ' ' "$order")
  [ "$got" = "$2" ] || fail "$1: ran $got, expected $2"
  [ -z "$(find "$COORD_LOCK_DIR/heavyq-queue" -name '[01]-*')" ] || fail "$1: tickets left"
  echo "ok: $1 ($got)"
}

start 1
hold 1 one
queue A one
queue K one
queue B one
queue U one env COORD_PRIORITY=1 "$hq"
queue E one bash "$work/edited/batch.sh" "$hq"
# From a package's folder, as a batch runs coverage.
queue P one-worktree/package bash "$work/copy/batch.sh" "$hq"
kill -9 "${pids[K]}"; wait "${pids[K]}" 2>/dev/null || true; unset 'pids[K]'
release 1
expect "priority under batch.sh only, the rest in turn, a killed waiter skipped" "P A B U E"
for n in U E; do (($(grep -c 'COORD_PRIORITY=1 is only' "$work/err-$n") == 1)) || fail "$n got no line about its priority"; done
[ ! -s "$work/err-P" ] || fail "the batch's job was refused: $(cat "$work/err-P")"

start 2
hold 1 one
hold 2 one-worktree
queue A one
queue B one
queue C two
shown=$(cd "$work" && "$hq" --slots)
grep -qx '  one: 2 held, 2 waiting (0 with priority)' <<< "$shown" && grep -qx '  two: 0 held, 1 waiting (0 with priority)' <<< "$shown" ||
  fail "--slots shows: $shown"
release 2; await_ran 3; release 1
expect "the project with the fewest slots goes first" "C A B"

start 2
hold 1 one
queue W one env COORD_JOB_CPUS=2 "$hq"
queue N one
release 1
expect "a wide job waits for both slots at once, the next behind it" "W N"

# "one" holds a slot throughout. The third slot is kept for W; when "two" then holds none, its next job still doesn't pass.
start 3
hold 1 one
hold 2 two
queue W one env COORD_JOB_CPUS=2 "$hq"
await_kept
queue N two
release 2; await_ran 2; release 1
expect "a wide job keeps its place against a project with fewer slots" "W N"

start 1
(cd "$work/one" && GRADLE_OPTS=-Xmx100m "$hq" bash -c 'setsid sleep 300 >/dev/null 2>&1 & echo "$!" "$GRADLE_OPTS" >"$0"' "$work/left")
read -r left opts <"$work/left"
[ ! -e "/proc/$left" ] || fail "the job's leftover $left still runs"
[[ $opts == "-Xmx100m "*-Dorg.gradle.daemon=false* ]] || fail "GRADLE_OPTS was $opts"
echo "ok: what a job leaves is stopped, its GRADLE_OPTS kept"
rc=0; (cd "$work/one" && "$hq" bash -c 'exit 7') || rc=$?
((rc == 7)) || fail "exit code $rc, expected 7"
: >"$work/left"
"$hq" bash -c 'setsid sleep 300 >/dev/null 2>&1 & echo "$!" >"$0"; sleep 300' "$work/left" & stopped=$!
for _ in $(seq 600); do [ -s "$work/left" ] && break; sleep 0.1; done
kill "$stopped"; wait "$stopped" || true
read -r left <"$work/left"
[ ! -e "/proc/$left" ] || fail "a stopped heavyq left $left running"
flock -n "$COORD_LOCK_DIR/heavy-1.lock" true || fail "a stopped heavyq kept its slot"
echo "ok: the exit code is the job's; a heavyq that is stopped stops its job"

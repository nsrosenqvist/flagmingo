#!/usr/bin/env bash
# Runs a heavy job (Playwright, a full or coverage vitest run, a data build, gradle) in one of the machine's slots, each job
# in its own systemd user scope capped at MEMMAX (default 8G), so the out-of-memory killer takes the job, never the session.
# Each slot is pinned to its own COORD_SLOT_CPUS CPUs (taskset, default 5), so vitest, Playwright and gradle size their
# workers to the slot (Node's availableParallelism follows the affinity) instead of starting one per CPU on a capped quota.
#
# Slots: nproc / COORD_SLOT_CPUS, at most one per 6 GB of MemTotal, at least one; COORD_SLOTS sets the count. Slots 1 and 2
# are always open; slot n ≥ 3 only while more than 8 + 3·(n − 2) GB is available (11, 14…). Jobs beyond that wait in a
# queue: COORD_PRIORITY=1 (only from a project's batch.sh or e2e-batch.sh) before the rest; within each, the next slot goes
# to the project holding the fewest, then to the earliest. The project is the git repository of the directory it runs in
# (a worktree counts as its repository), else COORD_PROJECT, else "other".
# COORD_JOB_CPUS asks for more CPUs than a slot has: the job takes that many CPUs' worth of slots at once (rounded up), all
# free at the same time, so a wide job (the e2e batch at more workers) never shares its CPUs with another heavyq job.
# Whatever a job leaves running is stopped when its command returns, and its gradle builds use no shared daemon.
#
# Usage: heavyq.sh <command> [args…]   (run it from the directory the command needs)
#        heavyq.sh --slots             prints the slots this machine gets, which are free now, and each project's slots and waiters
#        heavyq.sh --open              prints how many slots are open now (their memory there), busy or free
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

cpus_total=$(nproc)
meminfo=${COORD_MEMINFO:-/proc/meminfo} # a file of its own in test/heavyq.sh, so memory closes no slot there
slot_cpus=${COORD_SLOT_CPUS:-5}
((slot_cpus > cpus_total)) && slot_cpus=$cpus_total
mem_total_gb=$(awk '/^MemTotal:/ { print int($2 / 1048576) }' "$meminfo")
if [ -n "${COORD_SLOTS:-}" ]; then slots=$COORD_SLOTS; else
  slots=$((cpus_total / slot_cpus))
  ((slots > mem_total_gb / 6)) && slots=$((mem_total_gb / 6))
  ((slots < 1)) && slots=1
fi
# The slots this job takes at once: COORD_JOB_CPUS in whole slots, at least one, at most all of them.
job_cpus=${COORD_JOB_CPUS:-$slot_cpus}
span=$(((job_cpus + slot_cpus - 1) / slot_cpus))
((span < 1)) && span=1
((span > slots)) && span=$slots

available_gb() { awk '/^MemAvailable:/ { print int($2 / 1048576) }' "$meminfo"; }
# The GB that must be available to take slot n (1-based); 0: always.
needs_gb() { (($1 <= 2)) && echo 0 || echo $((8 + 3 * ($1 - 2))); }
lock_of() { echo "$COORD_LOCK_DIR/heavy-$1.lock"; }
# Slot n is open: the memory it needs is available.
slot_open() {
  local need; need=$(needs_gb "$1")
  ((need == 0)) || (($(available_gb) > need))
}
# Slot n is free and open: nobody holds its lock and the memory it needs is available.
slot_takeable() {
  slot_open "$1" && flock -n "$(lock_of "$1")" true 2>/dev/null
}

# The project of a directory: the name of its repository's main checkout (the folder of git's common dir), else $2.
project_of() {
  local dir
  dir=$(env -u GIT_DIR -u GIT_WORK_TREE -u GIT_COMMON_DIR git -C "$1" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || dir=
  [ "${dir##*/}" = .git ] && dir=${dir%/.git}
  dir=${dir##*/}; dir=${dir%.git}; dir=${dir:-$2}
  echo "${dir//[[:space:]]/-}"
}
project_of_pid() { project_of "$(readlink "/proc/$1/cwd" 2>/dev/null || echo /)" other; }

# Who holds slot n: heavy-n.holder, "<pid> <project>", written by the heavyq that took it. It counts only while that process
# has the lock open. Otherwise an older copy took the slot (or the heavyq was killed and its job runs on): the project is then
# that of a process that has the lock open, written down so the search is done once. Call under queue.lock, on a busy slot.
holder_of() { echo "$COORD_LOCK_DIR/heavy-$1.holder"; }
holds() {
  local fd
  for fd in "/proc/$1/fd"/*; do [[ $fd -ef $2 ]] && return; done
  return 1
}
slot_project() {
  local lock pid='' project=''
  lock=$(lock_of "$1")
  [ ! -e "$(holder_of "$1")" ] || read -r pid project <"$(holder_of "$1")" || true
  if [ -z "$pid" ] || ! holds "$pid" "$lock"; then
    pid=$(find /proc/[0-9]*/fd -maxdepth 1 -lname "$(readlink -f "$lock")" -printf '%h\n' 2>/dev/null | head -1 | cut -d/ -f3 || true)
    [ -n "$pid" ] || { echo other; return; }
    project=$(project_of_pid "$pid")
    echo "$pid $project" >"$(holder_of "$1")"
  fi
  echo "$project"
}

# The queue: one ticket file a waiter, named <class>-<number>-<pid>, class 0 for priority and 1 for the rest, the number from a
# counter, so a plain sort is the order of arrival. A ticket holds the number of slots its job takes (empty: one), and nothing
# else, since older copies do arithmetic on it. Its project stands beside it in <ticket>.project, with "first" after it once a
# wide job has slots kept for it; a ticket without that file is an older copy's. Its waiter holds a flock on the ticket while it
# waits, so a ticket nobody holds (its waiter was killed) is stale: whoever next reads the queue deletes it. Tickets are made,
# read and deleted only under queue.lock.
queue=$COORD_LOCK_DIR/heavyq-queue
mkdir -p "$queue"
delete_ticket() { rm -f "${queue:?}/${1:?}" "${queue:?}/${1:?}.project"; }
# The live tickets by class and arrival, stale ones deleted. Call under queue.lock.
live_tickets() {
  local t
  for t in $(cd "$queue" && LC_ALL=C ls -1 | grep -E '^[01]-[0-9]+-[0-9]+$' | LC_ALL=C sort); do
    if flock -n "$queue/$t" true 2>/dev/null; then delete_ticket "$t"; else echo "$t"; fi
  done
  # An older copy deletes a stale ticket without its project.
  for t in $(cd "$queue" && LC_ALL=C ls -1 | sed -n 's/\.project$//p'); do [ -e "$queue/$t" ] || delete_ticket "$t"; done
}

# The order of turns, the one place that decides it: "<ticket> <slots>" a line, the next to go first. Call under queue.lock.
#   - Priority before the rest.
#   - A wide job that slots are being kept for ("first") stays first until it runs, so narrow jobs can't pass it one by one.
#   - Then the project with the fewest slots, counting those the waiters before it will take; then the earliest ticket.
# An older copy's waiter goes by arrival alone: it runs once every ticket before it has its slots. So it is ahead of ours only
# when nothing but older copies' tickets came before it; ranking it ahead in any other case would leave each waiting for the
# other.
turn_order() {
  local n t span project first
  {
    for n in $(seq 1 "$slots"); do
      flock -n "$(lock_of "$n")" true 2>/dev/null || echo "held $(slot_project "$n")"
    done
    for t in $(live_tickets); do
      span=$(cat "$queue/$t"); project=- first=
      [ ! -e "$queue/$t.project" ] || read -r project first <"$queue/$t.project" || true
      echo "ticket $t ${span:-1} $project $first"
    done
  } | awk '
    function put(i) { print ticket[i], span[i]; done[i] = 1; held[project[i]] += span[i] }
    function before(a, b) {
      if (class[a] != class[b]) return class[a] < class[b]
      if (first[a] != first[b]) return first[a]
      if (held[project[a]] + 0 != held[project[b]] + 0) return held[project[a]] + 0 < held[project[b]] + 0
      return a < b
    }
    $1 == "held" { held[$2]++; next }
    { n++; ticket[n] = $2; class[n] = substr($2, 1, 1); span[n] = $3; project[n] = $4; first[n] = $5 == "first" }
    END {
      for (i = 1; i <= n && project[i] == "-"; i++) put(i)
      do {
        next_one = 0
        for (i = 1; i <= n; i++) if (!done[i] && project[i] != "-" && (!next_one || before(i, next_one))) next_one = i
        if (next_one) put(next_one)
      } while (next_one)
      for (i = 1; i <= n; i++) if (!done[i]) put(i)
    }'
}

# Whether this process runs under a coordinator's batch or e2e script: an ancestor is bash reading a batch.sh or e2e-batch.sh
# (its descriptor 255 is the script it runs, wherever the copy lies) whose content is one that the job's own repository has had
# on main under that name. So a script merely called that, or an agent's edited one, doesn't count.
under_coordinator_script() {
  local pid=$$ script blob
  while pid=$(awk '/^PPid:/ { print $2 }' "/proc/$pid/status" 2>/dev/null) && ((${pid:-0} > 1)); do
    script=$(readlink "/proc/$pid/fd/255" 2>/dev/null) || continue
    script=${script% (deleted)}; script=${script##*/}
    case "$script" in batch.sh | e2e-batch.sh) ;; *) continue ;; esac
    blob=$(git hash-object --stdin <"/proc/$pid/fd/255" 2>/dev/null) || continue
    [ -n "$(git log main -1 --format=%h --find-object="$blob" -- ":(top,glob)**/$script" 2>/dev/null)" ] && return
  done
  return 1
}

case "${1:-}" in
  '' | -h | --help) sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
  --slots)
    echo "$slots slots of $slot_cpus CPUs ($cpus_total CPUs, ${mem_total_gb} GB); $(available_gb) GB available; locks in $COORD_LOCK_DIR"
    exec 9>>"$queue/queue.lock"; flock 9
    held='' waiting=''
    for n in $(seq 1 "$slots"); do
      state=free
      if ! flock -n "$(lock_of "$n")" true 2>/dev/null; then
        project=$(slot_project "$n"); state="busy ($project)"; held+="held $project"$'\n'
      elif ! slot_open "$n"; then state="closed (needs more than $(needs_gb "$n") GB)"; fi
      echo "  slot $n: CPUs $(((n - 1) * slot_cpus))-$((n * slot_cpus - 1)), $state"
    done
    for t in $(live_tickets); do
      if [ -e "$queue/$t.project" ]; then read -r project _ <"$queue/$t.project"; else project=$(project_of_pid "${t##*-}"); fi
      waiting+="${t%%-*} $project"$'\n'
    done
    echo "  waiting: $(grep -c . <<< "$waiting" || true) ($(grep -c '^0 ' <<< "$waiting" || true) with priority)"
    awk 'NF { seen[$2]; if ($1 == "held") held[$2]++; else { waiting[$2]++; if ($1 == 0) priority[$2]++ } }
      END { for (p in seen) printf "  %s: %d held, %d waiting (%d with priority)\n", p, held[p], waiting[p], priority[p] }' \
      <<< "$held$waiting" | sort
    exit 0 ;;
  --open)
    open=0
    for n in $(seq 1 "$slots"); do slot_open "$n" && open=$((open + 1)); done
    echo "$open"
    exit 0 ;;
esac

project=$(project_of "$PWD" "${COORD_PROJECT:-other}")
class=1
if [ "${COORD_PRIORITY:-}" = 1 ]; then
  if under_coordinator_script; then class=0
  else echo "heavyq: COORD_PRIORITY=1 is only for a project's batch.sh and e2e-batch.sh as on its main; this job waits in the ordinary queue" >&2; fi
fi
unset COORD_PRIORITY

# Take a ticket: under queue.lock, so no one sees it before its waiter holds it.
hold_ticket() {
  echo "$project" >"$queue/$ticket.project"
  exec {tfd}>"$queue/$ticket"
  flock -n "$tfd"
  echo "$span" >&"$tfd"
}
exec {qfd}>>"$queue/queue.lock"
flock "$qfd"
seq=$(($(cat "$queue/counter" 2>/dev/null || echo 0) + 1))
echo "$seq" > "$queue/counter"
ticket=$(printf '%s-%012d-%s' "$class" "$seq" "$$")
hold_ticket
flock -u "$qfd"
trap 'delete_ticket "$ticket"' EXIT

# Ends the job: stops what its command left in the scope (a daemon would keep the memory that opens slots 3 and up), then
# frees its slots. Also when heavyq itself is stopped, by a timeout around it say.
scope=heavyq-$$-$seq.scope
end_job() {
  local n fd
  systemctl --user stop "$scope" 2>/dev/null || true # it is gone already when nothing was left
  for n in "${taken[@]}"; do rm -f "${COORD_LOCK_DIR:?}/heavy-${n:?}.holder"; done
  for fd in "${fds[@]}"; do flock -u "$fd"; done
}

# Gradle without shared daemons: one a job leaves would be joined by the next job's build, in another tree and scope, and
# stopping either job would break the other's build. A build gets a JVM of its own that ends with it, and compiles Kotlin in it.
# These win over a project's gradle.properties (org.gradle.project.*: a Gradle property from a system property).
no_daemon_opts="-Dorg.gradle.daemon=false -Dorg.gradle.project.kotlin.compiler.execution.strategy=in-process"

# Each round, under queue.lock: the waiter whose turn comes while the slots it and every waiter before it take are all
# takeable takes its own, so k free slots go to the first waiters that fit in them. Rounds of a second, so an older copy's
# five-second rounds rarely win a free slot.
while :; do
  flock "$qfd"
  if [ ! -e "$queue/$ticket" ]; then exec {tfd}>&-; hold_ticket; fi # deleted under us (the queue folder emptied by hand)
  free=()
  for n in $(seq 1 "$slots"); do slot_takeable "$n" && free+=("$n"); done
  if ((${#free[@]} > 0)); then
    order=$(turn_order)
    # The first in turn needs more slots than are free: they are kept for it from here on.
    read -r head head_span <<< "$order"
    if ((head_span > ${#free[@]})) && [ -e "$queue/$head.project" ]; then
      read -r head_project _ <"$queue/$head.project"; echo "$head_project first" >"$queue/$head.project"
    fi
    if awk -v mine="$ticket" -v free="${#free[@]}" '{ sum += $2 } $1 == mine { fits = sum <= free; exit } END { exit !fits }' <<< "$order"; then
      taken=() fds=()
      for n in "${free[@]}"; do
        exec {fd}>>"$(lock_of "$n")"
        if flock -n "$fd"; then taken+=("$n") fds+=("$fd"); else exec {fd}>&-; fi
        ((${#taken[@]} == span)) && break
      done
      if ((${#taken[@]} == span)); then
        for n in "${taken[@]}"; do echo "$$ $project" >"$(holder_of "$n")"; done
        trap end_job EXIT
        delete_ticket "$ticket"; exec {tfd}>&- {qfd}>&-
        cpus=
        for n in "${taken[@]}"; do cpus+="${cpus:+,}$(((n - 1) * slot_cpus))-$((n * slot_cpus - 1))"; done
        rc=0
        GRADLE_OPTS="${GRADLE_OPTS:+$GRADLE_OPTS }$no_daemon_opts" \
          systemd-run --user --scope --quiet --collect --unit="$scope" -p TimeoutStopSec=5 -p MemoryMax="${MEMMAX:-8G}" -p MemorySwapMax=0 \
          -p CPUQuota="${CPUQ:-$((span * slot_cpus * 100))%}" -p CPUWeight=20 -- taskset -c "$cpus" nice -n 10 "$@" || rc=$?
        exit $rc
      fi
      for fd in "${fds[@]}"; do flock -u "$fd"; exec {fd}>&-; done
    fi
  fi
  flock -u "$qfd"
  sleep 1 {tfd}>&- {qfd}>&-
done

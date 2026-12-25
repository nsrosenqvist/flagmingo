# Shared by the coordinator's scripts (sourced, not run). See README.md.
# shellcheck shell=bash

COORD_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
COORD_LOCK_DIR=${COORD_LOCK_DIR:-$HOME/.cache/coord-locks}
COORD_TMP=${COORD_TMP:-$HOME/.cache/coord-tmp}
mkdir -p "$COORD_LOCK_DIR" "$COORD_TMP"

# The main checkout (the first entry of `git worktree list`) of the first candidate that is inside the repository:
# $COORD_REPO, the given directories, the current one, then this script's own (when it runs from the repo's scripts/coord).
coord_main_checkout() {
  local d
  for d in "${COORD_REPO:-}" "$@" "$PWD" "$COORD_DIR"; do
    [ -n "$d" ] && git -C "$d" rev-parse --git-dir >/dev/null 2>&1 || continue
    git -C "$d" worktree list --porcelain | awk '/^worktree / { print substr($0, 10); exit }'
    return 0
  done
  echo "coord: no repository found (run inside it or set COORD_REPO)" >&2
  return 1
}

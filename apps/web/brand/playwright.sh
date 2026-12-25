# Sourced by store.sh and link-preview.sh, from this folder: runs Playwright on one of play/'s configs.
#
# playwright_run <config in play/> [NAME=value…]
#   Runs `playwright test` with it from apps/web, in the given environment, and waits: its exit status is Playwright's. Playwright starts
#   the preview it serves from and stops it when it ends, also when it is interrupted: so a TERM or INT to the script interrupts
#   Playwright and waits for it, which stops that server and no other, and the script then exits as the signal's own would (128 and its
#   number). Playwright is its own process, not pnpm's or a shell's (`exec`), so that the signal reaches it.
playwright_run() {
  local config=$1 status=0
  shift
  (cd .. && exec env "$@" ./node_modules/.bin/playwright test -c "brand/play/$config") &
  playwright=$!
  trap 'playwright_stop 130' INT
  trap 'playwright_stop 143' TERM
  wait "$playwright" || status=$?
  trap - INT TERM
  return "$status"
}

playwright_stop() {
  trap - INT TERM
  kill -INT "$playwright" 2>/dev/null || true
  wait "$playwright" || true
  exit "$1"
}

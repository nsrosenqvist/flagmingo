#!/usr/bin/env bash
# guard-diff.sh <base> <branch>
#
# Lists what `base...branch` changes in the checks that judge a change, rather than in its behavior, so whoever merges
# looks at those on purpose: a branch must not quietly loosen the checks that pass it (docs/review-checklist.md).
# Prints nothing when the diff touches no check. Always exits 0: it informs the merge gate, it doesn't gate.
#
# GUARD_DIFF_LINES (default 40) caps the diff lines shown per file.

# --- Patterns ------------------------------------------------------------------------------------------------------------
# Files that are checks: any change to one is listed with its diff. "label<TAB>extended regex on the path".
GUARD_FILES=(
  # Vitest snapshots.
  $'snapshot\t(^|/)__snapshots__/|\\.snap$'
  # Baselines that only shrink.
  $'baseline\t(^|/)[^/]*baseline[^/]*\\.json$'
  # Recorded answers a test compares with, which a flag rewrites.
  $'golden\t(^|/)golden[^/]*/'
  # The no-egress rule's gates (AGENTS.md, Product rules), and the one list of their files (docs/review-checklist.md E1 fires on it):
  # the site's headers, the Android app's source manifests (main's and any other source set's), the config Capacitor generates the
  # project from, the permissions a built app may ask for, and the batch merge's check of them; the headers the Worker sends itself,
  # where the site is deployed, and the release's checks of both.
  $'egress\t^apps/web/public/_headers$|^apps/web/android/app/src/[^/]+/AndroidManifest\\.xml$|^apps/web/capacitor\\.config\\.ts$|^apps/web/android/permissions\\.allow\\.json$|^scripts/coord/androidGate\\.ts$|^apps/api/(wrangler\\.jsonc|src/siteHeaders\\.ts)$|^scripts/release/'
  # Allow-lists kept as files.
  $'allow-list\t\\.allow\\.json$'
  # Tests whose job is to scan the code or the country data for a rule, with their allow-lists and budgets inline: the color
  # roles of the components, every key in every locale, the egress policy, the flags' sizes, the shapes' weight and tap size, the
  # dependency direction. Each path must exist (tools/docs/test/guardDiff.test.ts checks).
  $'guard test\t^(apps/web/test/styles|apps/web/test/locales|apps/web/test/egressPolicy|packages/countries/test/flags|packages/countries/test/shapes|tools/architecture/test/dependencyDirection)\\.test\\.ts$'
  # The architecture guards: the layer table, its exceptions and the scanner that reads the code.
  $'architecture guard\t^tools/architecture/'
  # The tests of the docs, the scripts and the git hooks.
  $'tooling\t^tools/docs/'
  # CI: workflows, their scripts, and the lists of inputs that decide what runs (e2e-inputs.txt…).
  $'ci\t^\\.github/'
  # How tests run: coverage thresholds and excludes (the web app's in its vite.config.ts), Playwright projects and retries.
  $'test config\t(^|/)vitest\\.config\\.[cm]?ts$|^vitest\\.tmpdir\\.ts$|(^|/)playwright[^/]*\\.config\\.ts$|^apps/web/e2e/projects\\.ts$|^apps/web/vite\\.config\\.ts$'
  # Lint, formatting and type checking.
  $'lint config\t(^|/)tsconfig[^/]*\\.json$|(^|/)\\.?oxlintrc[^/]*$|^\\.oxfmtrc\\.json$|(^|/)\\.editorconfig$|(^|/)lint[^/]*\\.xml$'
  # The git hooks: commit messages, formatting on commit, pushes during CI.
  $'git hooks\t^scripts/git-hooks/'
  # The reviewers, the skills that brief builders, the checklist and this script.
  $'review rules\t^\\.claude/(agents|skills)/|^docs/review-checklist\\.md$|^scripts/guard-diff\\.sh$'
)

# Lines in other files that change a check: "label<TAB>path regex<TAB>line regex". Only matching hunks are shown.
GUARD_LINES=(
  # The scripts pnpm check, coverage and lint run.
  $'scripts\t(^|/)package\\.json$\t"(lint|check|test|coverage|typecheck|e2e|format|prepare)(:[a-z-]+)?"[[:space:]]*:'
  # Android's lint and test settings, and the minimum SDK lint checks calls against.
  $'gradle\t(^|/)build\\.gradle(\\.kts)?$\t[Ll]int|abortOnError|warningsAsErrors|checkReleaseBuilds|minSdk|testOptions|ignoreFailures'
)

# Opting out of a check, in any file: a native title, lint, format or type suppressions. `ui-ok:` and `arch-ok:` are kept for
# opt-outs no guard of this repo has yet, so the first one is listed.
OPT_OUT='ui-ok:|arch-ok:|native-title|(oxlint|eslint)-disable|(oxfmt|prettier)-ignore|@ts-(expect-error|ignore|nocheck)|@Suppress\(|noinspection|(istanbul|c8|v8) ignore'

# Test files, where weakening is looked for.
TEST_FILE='(^|/)(test|tests|e2e)/|\.(test|spec)\.[cm]?[jt]s$|Test\.kt$'
# Harnesses that measure or take pictures on a device and pace themselves: no skip, sleep or timeout findings there.
HARNESS='/androidTest/.*(Cost|Dump|Frame|Shot)[A-Za-z]*Test\.kt$|(Shots?|[Tt]our)\.spec\.ts$'
# A test or a check turned off or narrowed.
SKIP_ONLY='\.(skip|only|fixme|todo)(If)?\(|\b(xit|xdescribe|xtest)\(|\btest\.fail\(|@Ignore\b|@Disabled\b'
# Waiting on the clock.
SLEEP='waitForTimeout\(|\bsleep\(|Thread\.sleep\(|\bdelay\([[:space:]]*[0-9]|setTimeout\([[:space:]]*\(?[[:space:]]*(r|res|resolve|done)\b|=>[[:space:]]*setTimeout\('
# A time limit or a retry, raised or added (a wait on the clock is SLEEP's).
TIMEOUT='\b(timeout|testTimeout|hookTimeout)[[:space:]]*[:=][[:space:]]*[0-9_]{3,}|\.setTimeout\([[:space:]]*[0-9_]{3,}|\bretries[[:space:]]*[:=][[:space:]]*[1-9]|\.retry\('
# An assertion line.
ASSERT='\bexpect(\.soft)?\(|\bassert[A-Za-z]*[[:space:](]|\.should\b|\bfail\(|\bcheck\('
# Strict and loose matchers: the same expect(…) moved from a strict one to a loose one reads as a weakening.
STRICT='\.(toBe|toEqual|toStrictEqual|toHaveLength|toMatchSnapshot|toMatchInlineSnapshot)\(|assertEquals\(|assertContentEquals\('
LOOSE='\.(toBeDefined|toBeTruthy|toBeGreaterThan(OrEqual)?|toBeLessThan(OrEqual)?|toContain|toMatchObject|toBeCloseTo)\(|expect\.(any|anything|objectContaining|arrayContaining)\(|assertNotNull\(|assertTrue\('
# A named allow-list or budget inside a test (shown by its hunk): the word is a whole part of an UPPER_CASE name
# (KNOWN_OVER, not UNKNOWN_PLAYER). Read by awk: no \b.
LIST_NAME='(^|[^A-Za-z0-9_])([A-Z0-9]+_)*(ALLOW|ALLOWED|ALLOWLIST|EXEMPT|EXCEPTIONS?|BASELINE|BUDGETS?|KNOWN|SKIPPED|OWN|LONGER_LINES|ACCEPTED|THRESHOLDS?|IGNORED?)(_[A-Z0-9_]+)?([^A-Za-z0-9_]|$)|thresholds'
# --------------------------------------------------------------------------------------------------------------------------

MAX_LINES="${GUARD_DIFF_LINES:-40}"
export LC_ALL=C
printed_header=0

say() {
  if [[ $printed_header -eq 0 ]]; then
    printf 'guard-diff %s...%s: changes to checks (look at each on purpose)\n' "$BASE" "$BRANCH"
    printed_header=1
  fi
  printf '%s\n' "$@"
}

# The diff of one file, its ---/+++ header dropped, cut at MAX_LINES and indented.
shown() {
  local path=$1
  shift
  git diff --no-color "$@" "$BASE...$BRANCH" -- "$path" | sed -n '/^@@/,$p' |
    awk -v max="$MAX_LINES" 'NR <= max { print "    " $0 } END { if (NR > max) printf "    … %d more lines\n", NR - max }'
}

# Hunks of a file (with 3 lines of context) that change a line matching a regex, or change lines inside what such a line
# opens: the hunk header names it (git's function context), or a context line above names it with no closing line between.
hunks_matching() {
  local path=$1 regex=$2
  git diff --no-color -U3 "$BASE...$BRANCH" -- "$path" | sed -n '/^@@/,$p' |
    RE=$regex awk -v max="$MAX_LINES" '
      BEGIN { re = ENVIRON["RE"] }
      function flush() { if (hit) for (i = 1; i <= n; i++) if (++out <= max) print "    " buf[i]; n = 0; hit = 0; open = 0 }
      /^@@/ { flush(); buf[++n] = $0; open = (substr($0, index(substr($0, 3), "@@") + 4) ~ re); next }
      { buf[++n] = $0 }
      /^ / { if ($0 ~ re) open = 1; else if ($0 ~ /^ [[:space:]]*[]})]+[;,]?[[:space:]]*$/) open = 0; next }
      /^[-+]/ { if (open || $0 ~ re) hit = 1 }
      END { flush(); if (out > max) printf "    … %d more lines\n", out - max }'
}

# Added or removed lines of a file (without the +/- and the file headers).
lines_of() {
  local path=$1 sign=$2
  git diff --no-color -U0 "$BASE...$BRANCH" -- "$path" | grep -E "^[$sign]" | grep -vE '^(\+\+\+|---) ' | cut -c2-
}

count() { grep -cE "$1" || true; }

check_file() {
  local status=$1 path=$2 entry label regex
  for entry in "${GUARD_FILES[@]}"; do
    label=${entry%%$'\t'*}
    regex=${entry#*$'\t'}
    if [[ $path =~ $regex ]]; then
      local stat
      stat=$(git diff --numstat "$BASE...$BRANCH" -- "$path" | awk '{ a += $1; d += $2 } END { printf "+%s -%s", a, d }')
      say "[$label] $path ($status, $stat)"
      local body
      [[ $status == D ]] || body=$(shown "$path" -U1)
      [[ -n ${body:-} ]] && say "$body"
      return
    fi
  done

  for entry in "${GUARD_LINES[@]}"; do
    label=${entry%%$'\t'*}
    local rest=${entry#*$'\t'}
    local path_re=${rest%%$'\t'*} line_re=${rest#*$'\t'}
    if [[ $path =~ $path_re ]]; then
      local found
      found=$(hunks_matching "$path" "^[-+].*($line_re)")
      [[ -n $found ]] && say "[$label] $path" "$found"
    fi
  done

  local added removed
  added=$(lines_of "$path" +)
  removed=$(lines_of "$path" -)

  local opt_outs
  opt_outs=$(grep -E "$OPT_OUT" <<<"$added" | sed 's/^/    + /')
  [[ -n $opt_outs ]] && say "[opt-out] $path" "$opt_outs"

  [[ $path =~ $TEST_FILE ]] || return
  if [[ $status == D ]]; then
    say "[test deleted] $path"
    return
  fi

  local hit
  if [[ ! $path =~ $HARNESS ]]; then
    hit=$(grep -E "$SKIP_ONLY" <<<"$added" | sed 's/^/    + /')
    [[ -n $hit ]] && say "[skip/only] $path" "$hit"
    hit=$(grep -E "$SLEEP" <<<"$added" | sed 's/^/    + /')
    [[ -n $hit ]] && say "[sleep] $path" "$hit"
    hit=$(grep -E "$TIMEOUT" <<<"$added" | sed 's/^/    + /')
    [[ -n $hit ]] && say "[timeout] $path" "$hit"
  fi

  if [[ $status == M ]]; then
    # Assertions removed and not added back (a moved line counts as kept), against new ones added.
    local gone new
    gone=$(grep -E "$ASSERT" <<<"$removed" | sed 's/^[[:space:]]*//' | sort -u | comm -23 - <(sed 's/^[[:space:]]*//' <<<"$ALL_ADDED" | sort -u))
    new=$(grep -E "$ASSERT" <<<"$added" | sed 's/^[[:space:]]*//' | sort -u | comm -23 - <(sed 's/^[[:space:]]*//' <<<"$ALL_REMOVED" | sort -u))
    local n_gone n_new
    n_gone=$(count . <<<"$gone")
    n_new=$(count . <<<"$new")
    if ((n_gone > n_new)); then
      say "[assertions removed] $path: $n_gone removed, $n_new added" "$(sed 's/^/    - /' <<<"$gone" | head -n "$MAX_LINES")"
    fi
    # The same expect(…) given a loose matcher where it had a strict one.
    hit=$(git diff --no-color -U0 "$BASE...$BRANCH" -- "$path" | grep -vE '^(\+\+\+|---) ' |
      STRICT=$STRICT LOOSE=$LOOSE awk -v max="$MAX_LINES" '
        function subject(line) { return match(line, /expect(\.soft)?\(.*\)\.(not\.)?to/) ? substr(line, RSTART, RLENGTH) : "" }
        /^-/ && $0 ~ ENVIRON["STRICT"] { k = subject(substr($0, 2)); if (k != "") was[k] = $0 }
        /^\+/ && $0 ~ ENVIRON["LOOSE"] { k = subject(substr($0, 2)); if (k != "") now[k] = $0 }
        END { for (k in now) if (k in was && ++out <= max) print "    " was[k] "\n    " now[k] }')
    [[ -n $hit ]] && say "[matchers loosened] $path" "$hit"

    hit=$(hunks_matching "$path" "$LIST_NAME")
    [[ -n $hit ]] && say "[allow-list or budget] $path" "$hit"
  fi
}

main() {
  if [[ $# -ne 2 ]]; then
    echo "usage: scripts/guard-diff.sh <base> <branch>" >&2
    return
  fi
  BASE=$1
  BRANCH=$2
  if ! git rev-parse --verify --quiet "$BASE^{commit}" >/dev/null || ! git rev-parse --verify --quiet "$BRANCH^{commit}" >/dev/null; then
    echo "guard-diff: can't read $BASE or $BRANCH" >&2
    return
  fi
  # Every line the diff adds or removes, so an assertion moved to another file isn't read as removed.
  ALL_ADDED=$(git diff --no-color -U0 "$BASE...$BRANCH" | grep -E '^\+' | grep -vE '^\+\+\+ ' | cut -c2-)
  ALL_REMOVED=$(git diff --no-color -U0 "$BASE...$BRANCH" | grep -E '^-' | grep -vE '^--- ' | cut -c2-)
  local status path
  while IFS=$'\t' read -r status path rest; do
    # A rename lists its old and new paths: the new one is the file.
    [[ $status == R* || $status == C* ]] && path=$rest && status=M
    check_file "${status:0:1}" "$path"
  done < <(git diff --name-status -M "$BASE...$BRANCH")
}

main "$@" || true
exit 0

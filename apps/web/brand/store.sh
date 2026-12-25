#!/usr/bin/env bash
# Makes Flagmingo's Google Play images: the icon, the feature graphic and the phone and tablet screenshots, per locale (README.md).
# Needs ImageMagick 7 and Playwright's Chromium (`pnpm exec playwright install chromium`).
#
# Usage: ./store.sh [--no-captions] [--shots=<shot,…>] [locale…] | ./store.sh --icon-only
#   locale…        the locales of the game to make them in: en-US and sv when none is given, `all` for every one.
#   --no-captions  the phone's screenshots as the screens are, without the sky and caption around them (play/stage.ts); a tablet's
#                  are always bare.
#   --shots=…      only these screenshots, by their names in play/captions.ts (home, flag, map, paint, pairs, end), over a locale's
#                  earlier ones in out/, as after a change that only those screens show: no feature graphic. The locale must be made already.
#   --icon-only    the icon alone, which is the same in every language: no build, no screenshots.
# Writes out/<locale>/ and out/icon-512.png, which git ignores: upload from there by hand, and commit nothing of it. A run replaces only
# the locales it was asked for, each once all its images are made and as Play wants them; the others stay as they were. A locale that
# failed is named at the end, with the command that makes it alone, and the run fails.
set -euo pipefail
cd "$(dirname "$0")"
source ./playwright.sh

# The defaults live here alone: the Playwright project (play/) takes all of these from this script.
captions=on
icon_only=0
shots=all
asked=()
for argument in "$@"; do
  case $argument in
    --no-captions) captions=off ;;
    --icon-only) icon_only=1 ;;
    --shots=*) shots=${argument#--shots=} ;;
    -*) echo "Not an option of store.sh: $argument" >&2; exit 2 ;;
    *) asked+=("$argument") ;;
  esac
done
locales=${asked[*]:-en-US sv}
out=$PWD/out
# Its own port: 5184 and 5186 are the e2e suite's, and another project has 5174, 5176, 5190–5239, 8787 and 8790 up.
port=${STORE_PORT:-5185}
# Not /tmp, which may be memory.
work=$(mktemp -d "${TMPDIR:-$HOME/.cache}/flagmingo-store.XXXXXX")
made=$work/out
trap 'rm -rf "$work"' EXIT
mkdir -p "$made" "$out"

# What Play's Console Help ("Add preview assets to showcase your app") asks of each, checked: its size, color channels and bytes.
check() { # <file> <what it must be, as awk sees `width height type bytes`>
  local facts
  facts=$(magick identify -format '%w %h %[channels] ' "$1"; stat -c %s "$1")
  if ! awk "{ w = \$1; h = \$2; c = \$3; bytes = \$NF } END { exit !($2) }" <<<"$facts"; then
    echo "  not as Play wants it: ${1#"$made"/} ($facts)" >&2
    return 1
  fi
}

# Play takes the icon as a 32-bit PNG with alpha. It is build.sh's (source/play-icon.png): the launcher icon's middle, as a launcher
# shows it, made from its 1024 px master, the sky to its edges, as Play rounds its corners itself. The same in every language.
magick source/play-icon.png -strip -define png:exclude-chunks=date,time "PNG32:$made/icon-512.png"
check "$made/icon-512.png" 'w == 512 && h == 512 && c == "srgba" && bytes <= 1024 * 1024'
if ((icon_only)); then
  mv "$made/icon-512.png" "$out/icon-512.png"
  echo "Play's icon: $out/icon-512.png"
  exit 0
fi

# Some shots are laid over a locale's earlier pictures, so the locale must have them all already.
if [[ $shots != all ]]; then
  checked=${locales//,/ }
  if [[ " $checked " == *" all "* ]]; then
    checked=$(node -e "import('../../../packages/countries/src/locales.ts').then(({ LOCALES }) => console.log(LOCALES.join(' ')))")
  fi
  for locale in $checked; do
    if [[ ! -f $out/$locale/feature-graphic.png ]]; then
      echo "No pictures of $locale in out/ yet to lay these shots over: make it whole first, ./store.sh $locale" >&2
      exit 2
    fi
  done
fi

# The game built with its test hooks, so that a seed picks the questions: never a build that ships.
(cd .. && VITE_TEST_HOOKS=true pnpm exec vite build --outDir "$work/app" --emptyOutDir --logLevel warn)

# The screenshots and the feature graphic, drawn by Chromium (play/), served on $port (playwright.sh). One locale failing doesn't stop
# the others.
played=0
playwright_run playwright.config.ts STORE_APP="$work/app" STORE_OUT="$made" STORE_LOCALES="$locales" STORE_PORT="$port" \
  STORE_CAPTIONS="$captions" STORE_SHOTS="$shots" || played=$?
# The locales whose every test passed, and the others (play/finished.ts). With no report, Playwright made nothing: it has said why.
[[ -f $work/results.json ]] || exit "$((played == 0 ? 1 : played))"
{ read -r finished; read -r unfinished; } < <(node play/finished.ts "$work/results.json")
read -ra finished <<<"$finished"
read -ra unfinished <<<"$unfinished"

# Each finished locale is checked alone, so that one that isn't as Play wants it is left out and the others kept.
ready=()
for locale in "${finished[@]}"; do
  find "$made/$locale" -name '*.png' -print0 | while IFS= read -r -d '' image; do
    magick "$image" -alpha off -strip -define png:exclude-chunks=date,time "PNG24:$image"
  done
  fine=1
  [[ $shots != all ]] || check "$made/$locale/feature-graphic.png" 'w == 1024 && h == 500 && c == "srgb"' || fine=0
  for shot in "$made/$locale"/phone/*.png; do
    check "$shot" 'w >= 1080 && h >= 1920 && h <= 3840 && w * 16 == h * 9 && c == "srgb" && bytes <= 8 * 1048576' || fine=0
  done
  for shot in "$made/$locale"/tablet-*/*.png; do check "$shot" 'w >= 1080 && h <= 7680 && w * 16 == h * 9 && c == "srgb" && bytes <= 8 * 1048576' || fine=0; done
  if ((fine)); then ready+=("$locale"); else unfinished+=("$locale"); fi
done

# The locales made and as Play wants them replace their folders in out/, or with --shots their pictures of those shots alone, and the
# icon its file. Nothing else there is touched.
replaced=(icon-512.png)
for locale in "${ready[@]}"; do
  if [[ $shots == all ]]; then
    rm -rf "${out:?}/$locale"
    mv "$made/$locale" "$out/$locale"
  else
    cp -r "$made/$locale/." "$out/$locale/"
  fi
  replaced+=("$locale")
done
mv "$made/icon-512.png" "$out/icon-512.png"

echo "Play's images, in $out:"
(cd "$out" && find "${replaced[@]}" -name '*.png' | sort | while read -r image; do
  printf '  %-36s %s, %s\n' "$image" "$(magick identify -format '%wx%h' "$image")" "$(du -h "$image" | cut -f1)"
done)

if ((${#unfinished[@]} > 0)) || ((played != 0)); then
  if ((${#unfinished[@]} > 0)); then
    options=()
    [[ $captions == off ]] && options+=(--no-captions)
    [[ $shots == all ]] || options+=("--shots=$shots")
    echo "Not made, and left as they were in out/: ${unfinished[*]}. To make only them: ./store.sh ${options[*]}${options[*]:+ }${unfinished[*]}" >&2
  fi
  exit 1
fi

#!/usr/bin/env bash
# Makes the site's link preview, ../public/og.jpg: what a shared address shows (README.md, ../vite.site.ts). Needs ImageMagick 7 and
# Playwright's Chromium (`pnpm exec playwright install chromium`). Run it after a change to the art, the name or the tagline, look at
# the picture, and commit it.
set -euo pipefail
cd "$(dirname "$0")"
source ./playwright.sh

target=../public/og.jpg
# Store.sh's port: the two never run at once, and 5184 and 5186 are the e2e suite's.
port=${STORE_PORT:-5185}
# Not /tmp, which may be memory.
work=$(mktemp -d "${TMPDIR:-$HOME/.cache}/flagmingo-og.XXXXXX")
trap 'rm -rf "$work"' EXIT

# The game as it ships: the picture shows only its page's font and colors.
(cd .. && pnpm exec vite build --outDir "$work/app" --emptyOutDir --logLevel warn)

# Drawn by Chromium on that page (play/linkPreview.ts), served on $port (playwright.sh).
playwright_run linkPreview.config.ts STORE_APP="$work/app" STORE_OUT="$work" STORE_PORT="$port"

# A JPEG: the sky's gradient makes a PNG of 450 KB and more, and some apps take 300 KB at most for a preview. Its colors at full
# resolution (4:4:4), or the edges of the flags and the words smear.
magick "$work/og.png" -alpha off -strip -sampling-factor 4:4:4 -quality 92 "$work/og.jpg"
facts=$(magick identify -format '%m %w %h' "$work/og.jpg") bytes=$(stat -c %s "$work/og.jpg")
if [[ $facts != 'JPEG 1200 630' ]] || ((bytes >= 300 * 1024)); then
  echo "The link preview isn't a JPEG of 1200 × 630 under 300 KB: $facts, $bytes bytes" >&2
  exit 1
fi
mv "$work/og.jpg" "$target"
echo "The link preview, $target: $facts, $(du -h "$target" | cut -f1)"

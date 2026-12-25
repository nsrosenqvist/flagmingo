#!/usr/bin/env bash
# Makes every size of Flagmingo's icon and mascot from source/, and the launch art's master for the store's graphics and the link
# preview (README.md, docs/adr/0004-name-and-brand.md). Needs ImageMagick 7.
# Run it after a change to the art or to this file, and commit what it writes.
set -euo pipefail
cd "$(dirname "$0")"

web=../public                            # the web app's icons
assets=../src/presentation/assets        # the mascot in the app
res=../android/app/src/main/res          # the Android launcher icon and splash
# The sky behind the bird: @color/icon is its one home (the manifest's background_color is checked against it in test/styles.test.ts).
SKY=$(sed -n 's/.*<color name="icon">\(#[0-9a-fA-F]\{6\}\)<\/color>.*/\1/p' "$res/values/colors.xml")
[ -n "$SKY" ] || { echo "no <color name=\"icon\"> in $res/values/colors.xml" >&2; exit 1; }
work=$(mktemp -d "${TMPDIR:-$HOME/.cache}/flagmingo-brand.XXXXXX")
trap 'rm -rf "$work"' EXIT

# <magick's input and operations…> <out>: written without metadata.
png() { magick "${@:1:$#-1}" -strip -depth 8 -define png:compression-level=9 -define png:exclude-chunks=date,time "${@: -1}"; }
webp() { magick "${@:1:$#-1}" -strip -quality 90 -define webp:alpha-quality=100 -define webp:method=6 "${@: -1}"; }

# The mascot's cut-outs came from JPEGs on white: one pixel off their edge takes the light fringe that would show on a dark page.
for art in mascot happy; do magick "source/$art.png" -channel A -morphology Erode Disk:1 +channel "$work/$art.png"; done

# The launcher icon, as the owner chose it: the laughing flamingo before a globe with a map pin, on the sky, its face filling most of
# what a launcher shows. It is drawn at 1024 px, an adaptive icon's 108 dp, of which a launcher shows the middle 683 (72 dp).

# cutout <original> <out> <seed>…: a piece of art cut off its white. The white outside is flooded from each seed (the corner, and each
# pocket the drawing closes) at 7 % fuzz; only flooded pixels are outside, so the whites of the eyes stay. Within 4 px of the outside,
# where the drawing's soft edge is mixed with the white, a pixel's opacity grows with how far its darkest channel is below white (full
# at 0.62 below), and its color is the one that, laid on white at that opacity, gives the pixel.
cutout() {
  local src=$1 out=$2 seed draws=()
  shift 2
  for seed in "$@"; do draws+=(-draw "color $seed floodfill"); done
  magick "$src" -alpha set -fuzz 7% -fill none "${draws[@]}" -alpha extract -negate "$work/outside.png"
  magick "$work/outside.png" -morphology Dilate Disk:4 "$work/near.png"
  magick "$src" "$work/outside.png" "$work/near.png" \
    -fx 'v>0.5 ? 0 : (u[2]>0.5 ? min(1, (1 - min(u.r, min(u.g, u.b))) / 0.62) : 1)' -colorspace gray "$work/alpha.png"
  magick "$src" "$work/alpha.png" -fx 'v<1/255 ? 0 : max(0, min(1, (u - (1 - v)) / v))' "$work/color.png"
  magick "$work/color.png" "$work/alpha.png" -alpha off -compose CopyOpacity -composite "$out"
}
cutout source/pin-original.jpg "$work/pin.png" 0,0 1007,815                  # 1007,815: the pin's hole
cutout source/smiling-original.jpg "$work/smiling.png" 0,0 870,1430          # 870,1430: between the legs
cutout source/waving-original.jpg "$work/waving.png" 0,0 870,1430 990,1440   # and between the leg and the wing

# The laughing bird: the two poses are drawn pixel for pixel in the same place, so the waving one's head and neck (its rows above 880,
# left of 1384, less the raised wing's tip that reaches in at 1300,846) go on the smiling one's body.
magick -size 2048x2048 xc:black -fill white -draw 'rectangle 0,0 1383,879' -fill black -draw 'rectangle 1300,846 1383,879' "$work/head-mask.png"
magick "$work/smiling.png" "$work/waving.png" "$work/head-mask.png" -channel RGBA -fx 'u[2].r>0.5 ? v : u' "$work/laughing.png"

# The whole globe, with the pale haze the art has inside its edge (the owner wants it kept): a circle a pixel or two inside its drawn
# edge, so no white shows and the edge is hard.
globe_r=765 globe_cx=1024 globe_cy=1029
magick source/globe-original.jpg -crop "$((2 * globe_r))x$((2 * globe_r))+$((globe_cx - globe_r))+$((globe_cy - globe_r))" +repage \
  \( -size "$((2 * globe_r))x$((2 * globe_r))" xc:black -fill white -draw "circle $globe_r,$globe_r $globe_r,0" \) \
  -alpha off -compose CopyOpacity -composite "$work/globe.png"

# Where the pieces go at 1024: the globe low and wide, so its horizon curves under the face; the pin on it, right of the beak; the
# bird's whole 2048 square at 1400, so its face fills the top of the middle 683. Each is resized into a file of its own first, as the
# owner's picture was made.
globe_size=1040 globe_x=40 globe_y=540
pin_size=240 pin_x=610 pin_y=430
bird_size=1400 bird_x=-310 bird_y=70
magick "$work/globe.png" -resize "${globe_size}x" "$work/globe-1024.png"
magick "$work/pin.png" -resize "${pin_size}x" "$work/pin-1024.png"
magick "$work/laughing.png" -resize "${bird_size}x" "$work/bird-1024.png"
# The glow lies only behind the globe, so the globe's edge stays hard: two discs a little larger than it, blurred, one wide and pale
# and one close and near white.
r=$((globe_size / 2)) cx=$((globe_x + globe_size / 2)) cy=$((globe_y + globe_size / 2))
glow() { # <px beyond the globe> <blur> <strongest opacity> <color> <out>
  magick -size 1024x1024 xc:black -fill white -draw "circle $cx,$cy $cx,$((cy - r - $1))" -blur "0x$2" +level "0,$3" "$work/glow-alpha.png"
  magick -size 1024x1024 xc:"$4" "$work/glow-alpha.png" -alpha off -compose CopyOpacity -composite "$5"
}
glow 40 36 72% '#dff6ff' "$work/glow-wide.png"
glow 16 12 85% '#f6fdff' "$work/glow-close.png"
# The foreground layer is everything but the sky, which is the background layer (@color/icon).
magick -size 1024x1024 xc:none "$work/glow-wide.png" -composite "$work/glow-close.png" -composite \
  "$work/globe-1024.png" -geometry "+$globe_x+$globe_y" -composite "$work/pin-1024.png" -geometry "+$pin_x+$pin_y" -composite \
  "$work/bird-1024.png" -geometry "${bird_x}+$bird_y" -composite "$work/foreground.png"
magick -size 1024x1024 xc:"$SKY" "$work/foreground.png" -composite "$work/icon.png"

# The themed icon is one shape that Android tints, drawn for it from the laughing bird at its 2048 px: the head and cap on the globe's
# horizon. Tinted, the colors are gone, so each part of the face is a shape of its own with a gap round it: the cap, the beak and its
# dark tip, and each eye as a ring round its iris.
gap=20   # px at 2048 between the parts: about 4 px at 1024, 1 at the smallest density
magick "$work/laughing.png" -background black -alpha remove -alpha off "$work/flat.png"
magick "$work/laughing.png" -alpha extract -threshold 50% "$work/bird-mask.png"
fill_holes() { magick "$1" -negate -fill black -draw 'color 0,0 floodfill' "$1" -compose lighten -composite "$2"; }
# without_specks <mask> <smallest area in px> <out>
without_specks() { magick "$1" -define connected-components:area-threshold="$2" -define connected-components:mean-color=true -connected-components 8 -threshold 50% "$3"; }
# The cap: its yellows, closed over its outline and star.
magick "$work/flat.png" -fx 'hue>0.05 && hue<0.17 && saturation>0.45 && lightness>0.15 ? 1 : 0' -colorspace gray "$work/m.png"
without_specks "$work/m.png" 2000 "$work/m.png"
magick "$work/m.png" -morphology Close Disk:4 "$work/m.png"
fill_holes "$work/m.png" "$work/cap.png"
# The dark: the outline, the irises and the beak's tip, which is its largest piece.
magick "$work/flat.png" "$work/bird-mask.png" -fx 'v<0.5 ? 0 : (lightness<0.25 || (lightness<0.5 && saturation<0.3)) ? 1 : 0' -colorspace gray \
  -morphology Open Disk:3 "$work/m.png"
without_specks "$work/m.png" 800 "$work/dark.png"
magick "$work/dark.png" -define connected-components:keep-top=1 -define connected-components:mean-color=true -connected-components 8 -threshold 50% \
  -morphology Close Disk:12 "$work/m.png"
fill_holes "$work/m.png" "$work/tip.png"
# The beak: its pale pink, flooded from its middle, less the tip and a gap.
magick "$work/flat.png" -alpha set -fuzz 16% -fill none -draw 'color 1180,630 floodfill' -alpha extract -negate -morphology Close Disk:10 "$work/m.png"
fill_holes "$work/m.png" "$work/beak-whole.png"
magick "$work/beak-whole.png" \( "$work/tip.png" -morphology Dilate Disk:$gap \) -compose minus_src -composite "$work/beak.png"
# The eyes, each in a box of its own: the iris, the white round it, and the shine on the iris. The hole in the head is the white and a
# ring 12 px round the iris; the iris goes back in it, less its shine.
magick -size 2048x2048 xc:black -fill white -draw 'rectangle 980,495 1100,630' -draw 'rectangle 1205,480 1290,585' "$work/eye-boxes.png"
magick "$work/flat.png" "$work/bird-mask.png" -fx 'v>0.5 && min(u.r, min(u.g, u.b))>0.75 ? 1 : 0' -colorspace gray "$work/whites.png"
magick "$work/dark.png" "$work/eye-boxes.png" -compose multiply -composite -morphology Open Disk:15 "$work/m.png"
fill_holes "$work/m.png" "$work/iris.png"
magick "$work/whites.png" "$work/eye-boxes.png" -compose multiply -composite -morphology Close Disk:4 "$work/sclera.png"
magick "$work/whites.png" "$work/iris.png" -compose multiply -composite -morphology Open Disk:3 "$work/shine.png"
magick "$work/iris.png" -morphology Dilate Disk:12 "$work/sclera.png" -compose lighten -composite "$work/eye-hole.png"
magick "$work/bird-mask.png" \( "$work/cap.png" -morphology Dilate Disk:$gap \) -compose minus_src -composite \
  \( "$work/beak-whole.png" "$work/tip.png" -compose lighten -composite -morphology Dilate Disk:$gap \) -compose minus_src -composite \
  "$work/cap.png" -compose lighten -composite "$work/beak.png" -compose lighten -composite "$work/tip.png" -compose lighten -composite \
  "$work/eye-hole.png" -compose minus_src -composite "$work/iris.png" -compose lighten -composite "$work/shine.png" -compose minus_src -composite \
  "$work/head-shape.png"
# At 1024: the bird at 0.66 (1352 px), its top left at -217,74, so the cap's top (1105,240 of the art) is at 512,232; the horizon a
# circle of radius 560 round 512,1250, 9 px clear of the neck. All of it stays within 300 px of the middle, inside the 66 dp circle
# (313 px) that every launcher's mask keeps; the head reaches 293.
magick -size 1024x1024 xc:black \( "$work/head-shape.png" -resize 1352x \) -geometry -217+74 -compose lighten -composite "$work/m.png"
magick -size 1024x1024 xc:black -fill white -draw 'circle 512,1250 512,690' \
  \( "$work/m.png" -morphology Dilate Disk:9 \) -compose minus_src -composite "$work/m.png" -compose lighten -composite \
  \( -size 1024x1024 xc:black -fill white -draw 'circle 512,512 512,212' \) -compose multiply -composite "$work/mono-shape.png"
magick -size 1024x1024 xc:white "$work/mono-shape.png" -alpha off -compose CopyOpacity -composite "$work/monochrome.png"

# What an adaptive icon shows, for the launchers before Android 8 (API 24 and 25) and the web app's icons.
magick "$work/icon.png" -gravity center -crop 683x683+0+0 +repage "$work/middle.png"
masked() { # <image> <draw> <out>
  magick "$1" \( -size 683x683 xc:black -fill white -draw "$2" \) -alpha off -compose CopyOpacity -composite "$3"
}
masked "$work/middle.png" 'roundrectangle 0,0 682,682 150,150' "$work/legacy.png"
masked "$work/middle.png" 'circle 341,341 341,0' "$work/legacy-round.png"

# The splash's icon: the whole bird with no sky of its own (the splash paints the sky). Android shows it 288 dp wide through a 192 dp
# circle, which on the same sky has no edge, so the launcher icon there lost a wing and a foot. The bird is sized so its farthest
# pixel from its middle stays a little inside that circle: radius 0.32 of the canvas, a third less 4 %.
magick "$work/mascot.png" -trim +repage "$work/whole-bird.png"
reach=$(magick "$work/whole-bird.png" -resize 400x400 -alpha extract -fx 'u>0.5 ? hypot(i-w/2,j-h/2)/hypot(w/2,h/2) : 0' -format '%[fx:maxima]' info:)
splash_width=$(magick "$work/whole-bird.png" -format "%[fx:round(w * 0.32 * 1152 / ($reach * hypot(w,h) / 2))]" info:)
magick -size 1152x1152 xc:none \( "$work/whole-bird.png" -resize "${splash_width}x" \) -gravity center -composite "$work/splash.png"

rm -f "$res"/mipmap-*/ic_launcher*.png "$res"/drawable-*/splash_icon.png
for density in mdpi:1 hdpi:1.5 xhdpi:2 xxhdpi:3 xxxhdpi:4; do
  name=${density%%:*} scale=${density##*:}
  layer=$(awk "BEGIN { print 108 * $scale }") legacy=$(awk "BEGIN { print 44 * $scale }") canvas=$(awk "BEGIN { print 48 * $scale }")
  splash=$(awk "BEGIN { print 288 * $scale }")
  mkdir -p "$res/mipmap-$name" "$res/drawable-$name"
  png "$work/splash.png" -resize "${splash}x$splash" "$res/drawable-$name/splash_icon.png"
  png "$work/foreground.png" -resize "${layer}x$layer" "$res/mipmap-$name/ic_launcher_foreground.png"
  png "$work/monochrome.png" -resize "${layer}x$layer" "$res/mipmap-$name/ic_launcher_monochrome.png"
  # A legacy icon keeps 2 dp clear round its 44 dp shape, as Material's keylines do.
  png "$work/legacy.png" -resize "${legacy}x$legacy" -background none -gravity center -extent "${canvas}x$canvas" "$res/mipmap-$name/ic_launcher.png"
  png "$work/legacy-round.png" -resize "${legacy}x$legacy" -background none -gravity center -extent "${canvas}x$canvas" "$res/mipmap-$name/ic_launcher_round.png"
done

# The web app's icons, so an installed web app looks like the Android app: the maskable one is the whole 108 dp; where nothing masks
# them, the middle in the legacy icon's rounded square; for iOS, which rounds it, the middle square.
png "$work/icon.png" -resize 512x512 "$web/icon-maskable-512.png"
png "$work/legacy.png" -resize 192x192 "$web/icon-192.png"
png "$work/legacy.png" -resize 512x512 "$web/icon-512.png"
png "$work/middle.png" -resize 180x180 "$web/apple-touch-icon.png"
# Google Play's own icon (store.sh), the same in every language: the middle square a launcher shows, as Play rounds it itself.
png "$work/middle.png" -resize 512x512 source/play-icon.png
# A tab's icon: at 16 to 32 px the globe and the pin are specks, so it is the head and cap alone, the smiling one, whose closed beak
# keeps a cleaner shape than the open one at that size.
magick -size 680x680 xc:"$SKY" \( "$work/smiling.png" -crop 640x640+790+225 +repage \) -gravity center -composite \
  \( -size 680x680 xc:black -fill white -draw 'roundrectangle 0,0 679,679 136,136' \) -alpha off -compose CopyOpacity -composite "$work/head.png"
magick "$work/head.png" -strip -define icon:auto-resize=48,32,16 "$web/favicon.ico"

# The mascot in the app, at twice the largest size it is shown (styles.css's --spacing-mascot and --spacing-mascot-happy-roomy;
# test/styles.test.ts holds them and Mascot.vue's width and height to these files).
webp "$work/mascot.png" -resize x112 "$assets/mascot-standing.webp"
webp "$work/happy.png" -resize x336 "$assets/mascot-happy.webp"

# The launch art's master for the store's graphics (source/launch.png). Its sky becomes transparent, so a drawn sky (@color/icon) shows
# through it with no edge: the art's sky drifts between blues and has its grain.
# The sky is the art's sky-blue pixels connected to its top, and the pocket between the legs (seed 556,2018); specks under 400 px
# join their neighbors. The sea on the globe is near the same blue but walled off by its light rim, so it stays.
src=source/launch-original.jpg
magick "$src" -fx 'abs(r*255-51)<=15 && abs(g*255-184)<=7 && b*255>=231.5 && b*255<=248 ? 1 : 0' -colorspace gray -threshold 50% "$work/sky-like.png"
magick "$work/sky-like.png" -fill gray50 -draw 'color 0,0 floodfill' -draw 'color 556,2018 floodfill' \
  -fill black +opaque gray50 -fill white -opaque gray50 "$work/sky-filled.png"
magick "$work/sky-filled.png" -define connected-components:area-threshold=400 -define connected-components:mean-color=true \
  -connected-components 4 -threshold 50% "$work/sky.png"
# The sky's own blue near each pixel (the sky's mean over 24 px), and the band 5 px wide outside the sky where the art's soft edges
# are mixed with it.
magick "$src" "$work/sky.png" -compose multiply -composite -blur 0x24 "$work/sky-sum.png"
magick "$work/sky.png" -blur 0x24 "$work/sky-weight.png"
magick "$work/sky-sum.png" "$work/sky-weight.png" -fx 'v>0.0001 ? u/v : 0' "$work/sky-blue.png"
magick "$work/sky.png" -morphology Dilate Disk:5 "$work/sky.png" -compose difference -composite -threshold 50% "$work/band.png"
# In the band, the sky is taken out of each pixel as GIMP's color-to-alpha does: its opacity is how far it is from the sky's blue,
# over the room there is in that direction (at least 0.3, so a channel near its end doesn't blow a little noise up into a speck),
# less 0.04 of the JPEG's noise. The sky is clear, the rest opaque.
ch() { echo "max(0, abs(u.$1-v.$1)-0.04) / max(u.$1>v.$1 ? 1-v.$1 : v.$1, 0.3)"; }
magick "$src" "$work/sky-blue.png" "$work/band.png" "$work/sky.png" \
  -fx "u[2].r<0.5 ? (u[3].r>0.5 ? 0 : 1) : max($(ch r), max($(ch g), $(ch b)))" -colorspace gray -clamp "$work/launch-alpha.png"
magick "$src" "$work/sky-blue.png" "$work/launch-alpha.png" -fx 'u[2]<0.004 ? 0 : max(0,min(1, v + (u - v)/max(u[2],0.004)))' "$work/launch-color.png"
png "$work/launch-color.png" "$work/launch-alpha.png" -alpha off -compose CopyOpacity -composite source/launch.png

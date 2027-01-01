# Brand art

Flagmingo's mascot, from which every icon and in-app picture is made (`docs/adr/0004-name-and-brand.md`). The owner made it with Google
Gemini (`docs/data-sources.md`); the originals carry Google's C2PA record of that.

- `source/mascot-original.jpg`, `source/happy-original.jpg`: as Gemini made them, on white.
- `source/smiling-original.jpg`, `source/waving-original.jpg` (the bird without its flag), `source/pin-original.jpg`,
  `source/globe-original.jpg`: the launcher icon's pieces, as Gemini made them, on white. `./build.sh` cuts them out and puts them
  together: the waving bird's laughing head on the smiling one's body, before the globe and its pin.
- `source/mascot.png` (standing on one leg) and `source/happy.png` (jumping, the flag raised): cut out of them, transparent.
- `source/launch-original.jpg`: the launch art, the bird with its flag on a globe, as Gemini made it, on the sky. Never re-encoded.
- `source/launch.png`: the same with its sky taken out, transparent, so it stands on any sky without an edge: the master for the
  store's graphics and the site's link preview, never inside the app. `./build.sh` makes it from the original; don't edit it by hand.

`./build.sh` (ImageMagick 7) writes:

| What | Made from | Where |
| --- | --- | --- |
| The adaptive launcher icon's foreground layer (the laughing bird, the globe, its glow and the pin; the sky is the background layer), and the legacy and round icons for Android 7, per density | `smiling-`, `waving-`, `globe-` and `pin-original.jpg` | `android/app/src/main/res/mipmap-*/` |
| The themed icon's monochrome layer: the laughing head with its cap on the globe's horizon, a shape of its own | `smiling-` and `waving-original.jpg` | `android/app/src/main/res/mipmap-*/` |
| The web app's icons: the maskable one (the launcher icon whole), the others and Apple's touch icon (its middle, as a launcher shows it) | as the launcher icon | `public/` |
| The tab's icon, `favicon.ico`: the smiling head and cap on the sky | `smiling-original.jpg` | `public/` |
| The splash screen's icon: the whole standing bird inside the circle Android shows it through, per density | `source/mascot.png` | `android/app/src/main/res/drawable-*/splash_icon.png` |
| The mascot standing (home) and happy (a round's end), WebP at twice their size on screen (styles.css's `mascot` tokens) | `source/mascot.png`, `source/happy.png` | `src/presentation/assets/` |
| The launch art's master, its sky taken out, for the store's graphics and the link preview | `launch-original.jpg` | `brand/source/launch.png` |
| Google Play's own icon (`store.sh`): the launcher icon's middle, as a launcher shows it, at 512 px, square and opaque (Play rounds it) | as the launcher icon | `brand/source/play-icon.png` |

The standing and jumping cut-outs lose one pixel off their edges first, so that no light fringe shows on a dark page. The icon's pieces
are cut out by the script itself, which takes the white out of their soft edges instead.

The adaptive icon's background and the splash's is `@color/icon` in `res/values/colors.xml`, the sky the script reads and paints; the web
manifest's `background_color` and the light page's must be the same (`test/styles.test.ts`). Change the art in
`source/`, run the script, look at what it wrote (the adaptive icon under a round and a squircle mask; the splash; the themed icon tinted
light and dark, its eyes, cap and beak apart; the favicon at 16 and 32 px;
the launch art enlarged on the sky and on a dark color, at the legs, the arm and the globe's rim), and commit both.

The pictures here, and everything made from them, are not under the repository's MIT license: [BRAND.md](../../../BRAND.md).

## The site's link preview

`./link-preview.sh` makes `public/og.jpg`, the picture a shared link to the site shows (`vite.site.ts` names it in the page; what else a
link and a search engine see is in `docs/features/app-shell.md`). Run it after a change to the art, the name or the tagline, look at the
picture whole and at 500 and 300 px wide (the sky's gradient shows no bands), and commit it. It builds the game as it ships, draws the
picture on its page with Play's stage (`play/stage.ts`, `play/linkPreview.ts`, through `play/linkPreview.config.ts`), and serves that
build on port 5185 (`STORE_PORT`), so it never runs beside `store.sh`; both start Playwright the same way (`playwright.sh`). It needs
ImageMagick 7 and Playwright's Chromium.

The picture is 1200 × 630, the size link previews take: the bird on its globe in the middle, "Flagmingo" over it in the app's black face
and ink as wide as the middle square, the site's tagline (`SITE.tagline` in `vite.site.ts`) under it, on a summer sky that shines white
from behind the globe and deepens to the brand's in the top corners. At the sides are six flags at their true proportions, each raised in
its own shape as the app shows a flag alone (`.flag-piece` in `styles.css`): its dark edge parts a flag's white from the sky. Some apps
cut a preview to its middle square: the name, the line and the bird stand inside it, and the run fails if the name, the line or the bird's
wings and flag would reach past it, or if a flag comes near it, the picture's edge or another flag. The bird is placed as in the feature
graphic (`birdIn` in `play/stage.ts`). It is written as a JPEG at quality 92 with its colors at full resolution, under 300 KB (the
gradient makes a PNG of 450 KB and more); `test/site.test.ts` checks its size and bytes. The service worker and the Android app keep no
copy of it. Its address was `/og.png` before, which shared posts still name: `public/_redirects` has Cloudflare send that on to `/og.jpg`.

## Google Play's images

`./store.sh [--no-captions] [--shots=…] [locale…]` makes what the Play Console asks for on its store listing, in `out/` (git-ignored; upload from there by hand,
commit nothing of it). The locales are the game's (`LOCALES` in `packages/countries/src/locales.ts`): en-US and sv when none is given,
`all` for every one of them. A run replaces the icon and each locale it made in full, once all that locale's images passed the checks below:
every test of the locale passed (`play/finished.ts` reads Playwright's report, where each test is tagged with its locale). A locale that
failed is left as it was in `out/`; the run names it at the end with the command that makes only the ones missing, and fails. An
interrupted run leaves `out/` as it was. It needs ImageMagick 7 and Playwright's Chromium; it builds the game with its test hooks and serves
that build on port 5185 (`STORE_PORT`), which it stops when it ends or gets TERM or INT (`playwright.sh`). Its defaults are in the script
alone: `play/` takes the build, port, locales and output folder from it. Run it again after a change to the screens or the art.
`./store.sh --shots=home [locale…]` makes only those screenshots (their names in `play/captions.ts`: home, flag, map, paint, pairs, end,
separated by commas) and lays them over the locale's earlier pictures in `out/`, as after a change that only those screens show; it makes no
feature graphic, and refuses a locale that `out/` doesn't hold whole yet.
`./store.sh --icon-only` makes only the icon, which is the same in every language: after build.sh has made a new one, with no build and no
screenshots.

| What | Where | As Play wants it |
| --- | --- | --- |
| The app icon: build.sh's `source/play-icon.png`, the launcher icon's middle as a launcher shows it, made from the 1024 px master, the sky to its edges (Play rounds the corners) | `out/icon-512.png` | 512 × 512, 32-bit PNG with alpha, at most 1 MB |
| The feature graphic: the launch art's bird, flag and globe, and the game's name in Inter Black in the app's ink | `out/<locale>/feature-graphic.png` | 1024 × 500, 24-bit PNG, no alpha |
| Six phone screenshots, each with its caption | `out/<locale>/phone/` | 9:16, 1242 × 2208, 24-bit PNG, no alpha |
| The same on a 7-inch and a 10-inch tablet, the screen bare and filling the picture | `out/<locale>/tablet-7/`, `out/<locale>/tablet-10/` | 9:16, 1206 × 2144 and 1620 × 2880 |

The screenshots, in Play's order: home on easy; a flag question (find the flag, medium, Europe); a map question (find on the map, medium,
Europe); color the flag (easy), colored in but for its last part; pairs (medium, Europe) with two pairs found and a card turned; and the end
of a round of find the flag on easy, with the happy mascot in its burst of confetti and the flags found.

A phone's are framed as the feature graphic is: on the brand's sky, a short caption at the top in the app's black face and ink, never white,
and the screen below it whole, at its own proportions, as a panel with rounded corners; the picture keeps the screen's size, 9:16. The
caption takes the top fifth at most, on one or two lines; it shrinks until it fits and no word is broken, and the run fails if it would
have to shrink past a size read at a glance. A tablet's are the screen alone, filling the picture, as Play asks (below); which devices
are captioned is the phone project's `metadata.captioned` in `play/playwright.config.ts`. `--no-captions` makes the phone's bare too.
Each run fails unless every shot `play/captions.ts` lists was taken, and no other.

The captions are in `play/captions/<locale>.json`, one file a locale, not in the app's namespaces: they are not the app's text. en-US is
the source: "Flags and maps, from easy to hard", "Find the flag", "Find it on the map", "Color the flag", "Find the pairs", "See every flag
you found". A caption that is simply its game's name is read from the app's `modes.json`, never copied: the flag question and color the
flag always are, and a file writes `{ "game": "pairs" }` where its pairs caption is the game's name. The others agree with the game's
names in their language and speak to a child as the app does, informally and without gendered forms. `play/captions.ts` lists the shots;
`test/storeCaptions.test.ts` fails on a missing locale, shot or caption. A new locale of the game needs its file.

How they are made (`play/`, a Playwright project of its own, not part of the e2e suite):

- The settings are a new player's: the device's language is the locale's, so the game opens in it (the home screen checks `<html lang>`)
  and the default home region is a player's there. Light mode, a fixed seed (`window.flagsSeed`): the same questions every run.
  Reduced motion, so nothing is caught mid-move, but for the last round: its confetti is motion, so it is played with it, and each bit
  is stopped 700 ms into its flight (`stopBurst` in `play/screens.ts`), the burst at its widest, the same every run.
- The screens are reached as a player reaches them, by roles and the app's own words from its locale files, never by class names, so a new
  look needs no change. The driver is the e2e suite's (`e2e/support/game.ts`, `inLocale`), in the locale's words and country names. A
  picture is kept once the last reply has faded, fonts and flags have loaded, and two frames in a row are the same.
- The feature graphic and the frames are drawn by Chromium on the built app's own page (`play/stage.ts`), in its font (`--font-sans`) and
  light mode's ink (`--ink`), on the brand's sky: `@color/icon` in `android/app/src/main/res/values/colors.xml`, #3bb9ec. The art is
  `source/launch.png`, its sky taken out so the drawn sky shows through without an edge. It is named once, in `play/stage.ts`; where
  the bird sits in it is measured there too: new art needs it measured again.

`store.sh` checks each image against these specs, from the Play Console Help page "Add preview assets to showcase your app"
(support.google.com/googleplay/android-developer/answer/9866151, read 2026-12-25):

- **App icon:** 512 × 512, 32-bit PNG with alpha, at most 1024 KB.
- **Feature graphic:** 1024 × 500, JPEG or 24-bit PNG without alpha; key elements (logo, the app's name) kept out of the edges, where Play
  may cut or lay things over it, and no pure white, black or dark gray background.
- **Screenshots:** JPEG or 24-bit PNG without alpha, 320 to 3,840 px a side, the long side at most 2.3 times the short, up to 8 MB; 2 to 8
  per phone. To be shown in Play's recommendations an app needs at least four of 9:16 portrait at 1080 × 1920 or more.
- **Tablets** (7-inch and 10-inch, "large screens"): at least 4, 1,080 to 7,680 px, 9:16 or 16:9. Play asks to "exclude additional text
  that is not part of your core app experience" there, as it "can get cut off on Play homepages on certain screen sizes": so the
  tablet shots have no caption.
- **Text on screenshots:** taglines only where they tell the app's key features, at most 20% of the picture; no call to action ("Download
  now", "Play now", "Try now"); nothing of Play's rankings, awards or performance ("Best", "#1", "Top", "New", "Million Downloads"), no
  price or sale; nothing time-bound; no device frames or fingers; a screenshot shows the app as it is played; overlaid text localized.

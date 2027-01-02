# Roadmap

The status rows are the coordinator's, written as batches merge. Builders say in their hand-back what a row should say.

| Step | Status |
| --- | --- |
| Way of working: agents, skills, scripts, hooks, CI | Done |
| Game design: modes in three levels (ADR 0002) | Agreed |
| Country data: codes, names, flags, shapes, regions | Done |
| Game rules: modes per level, rounds, pairs, typed names, what is said | Done |
| Web app: home, settings, voice, the modes; the Worker that serves it | Done: every game can be played, in English and Swedish |
| Android build with the phone's voice | Done: a debug APK plays offline with the phone's voice, tried on the owner's phone; Back and both themes checked on the emulator; the largest font fixed in the browser; tablet size and the largest font on the device still to check |
| Which flag? (easy): the named country lit on a still map; pick its flag of 2–4 | Done |
| Pairs layout: 9 hard pairs, cards near square, long names hyphenated; actions, cards and level choice styled apart | Done |
| Find on the map: found flags sized by main land and narrowed only by neighbors that can be seen; zoom bounded to the region; no dots, tiny countries get a finger target inside their host; easy returns to the region at each question | Done |
| Color the flag: a sixth game on three levels (copy, from memory, shape first) | Done |
| Sound: steel drums for a right answer and the end (with applause), a flutter for a wrong one, a card's turn; the voice and the sound effects each have a switch, and one button in a game silences both | Done |
| Android: the screen stays on while the app is open, as in a game | Done |
| Question bar: only the question and its clue flag, at a fixed height; replies are spoken and shown for a moment in a toast under the bar, voice on or off | Done |
| Typed answer: the Answer button stays on screen on narrow phones | Done |
| Large text: the question bar stacks and breaks long names at syllables; the typed field ends in an ellipsis | Done |
| Large text and low phones: the bars leave room for the board, the way out always shows, every flag to color fits a finger, and all four names show on a phone held sideways | Done |
| A level of its own for each game, chosen on the game's page and remembered; home shows every game (ADR 0002) | Done |
| Home region: the player picks their part of the world; its countries are easy and come first in lists (ADR 0003) | Done |
| Installable web app that plays offline: a service worker keeps the build; an update waits until no game is open | Done |
| Color the flag: a part takes the flag's own shade as it is colored; on a phone held sideways the colors stand three to a row | Done |
| Around the world: a dot flies from country to country; easy by name and flag, medium by flag and back by name, hard from memory of a ticket of three (ADR 0002) | Done |
| More modes: a clock by choice | Later |
| Brand: the Flagmingo name, id app.flagmingo, flamingo icons, splash and mascot (ADR 0004) | Done |
| License: the code is MIT, the name, mascot and icon are reserved (`BRAND.md`) | Done |
| The Kotlin unit tests and the Android permission check in CI and in the batch merge | Done |
| The 24 official EU languages, chosen in a picker: names, word breaks and pairs' left-out names per language (ADR 0005) | Done; native speakers still to check the new wording |
| The first deployment, to flagmingo.app on Cloudflare | Done: live since 2026-12-25 (ADR 0006, `scripts/release/README.md`); installed and played offline on an Android emulator; an iPhone, an iPad and a real Android phone are still to be tried |
| The sunny arcade look, light and as a night sky: home, every game, a desk's and a tablet's layouts | Done |
| Every country once a game; each answer fills a segment; a missed one comes back in a later game (ADR 0002) | Done |
| Countries take turns: those never met come first, then those met longest ago; on easy new ones join two at a time, the largest first, as the first are found | Done |
| Confetti that bursts at every game's end and is gone, a thin gold edge on the country lit up, and a start with no picture of the app's own (ADR 0004) | Done |
| Releases from GitHub: one press runs e2e, puts the site live and makes a GitHub release with the signed APK (ADR 0008) | Done: the first run went through on 2026-12-25, with app version 102 |
| New launcher icon: the laughing flamingo before a globe with a map pin; the web icons and a themed icon with it (ADR 0004) | Done |
| A flag shown alone, not to press, stands without a card; flags to press keep theirs | Done |
| Link preview and search data: og.jpg (the older /og.png leads to it), meta tags, JSON-LD, robots.txt and sitemap.xml on the site, none of them in the app | Done |
| The Google Play images, made by `apps/web/brand/store.sh` | Done, in all 24 languages; native speakers still to check the captions, and nothing uploaded |
| A public repo | Done: https://github.com/nsrosenqvist/flagmingo, since 2026-12-25 |
| Gamepad and arrow keys: first a try of a controller on the owner's Steam Machine, then menus and card games, then the map (easy: from country to country; else a crosshair) | Later |
| A row of buttons at the screen's foot while a gamepad is used, with each maker's own button pictures | Later, after the owner has tried the gamepad |
| Reading aloud: hold or right click a button with words to hear it, a game with how it is played | Done; still to come: a gamepad's left button, and native speakers to check the sentences |
| A Linux app for the TV: the web build in Electron as an AppImage, full screen and offline, with recorded speech where the system has no voice | Later |
| A second game, for ages 6 to 10: capitals and facts about them, on the same foundation, chosen from the site's start | Later, after the Linux app |

## Architecture backlog

From the architecture review of 2026-12-25 (main @ 38a1ea7, 17 findings, none high), in this order:

| Step | Status |
| --- | --- |
| Guards: the dependency-direction test in tools/architecture, guard-diff naming this repo's guards, CI checking that generated country data is fresh | Done |
| Egress: egressPolicy.test.ts pins the CSP, the site's headers, Permissions-Policy and every Android source manifest; the batch merge builds the app when its module, config or dependencies change and checks the debug and release merged manifests against permissions.allow.json; guard-diff's egress entry and checklist E1 list the gates | Done |
| Map board: one Board interface and fake; the board reports drawn or failed; a broken or stalled map offers Try again, and a second failure reloads the page once where the site answers | Done |
| Play shell: sessions publish the bar's lines (`asked`), the easy opening, the first-try score, the go-on guard and the typed slip; the play layout words the bar; "name the game once" lives in spoken.ts | Done |
| Exhaustive tables: line wording, mode pictures and answer kinds' board facts come from exhaustive tables; the surface chain ends in unreachable; the map motion comes from the round | Done |
| Country catalog port: games ask `CountryCatalog`, the settings `SettingsCatalog`, components only what they draw; `packagedCatalog.ts` alone reads `@flags/countries` in the app; the guard holds it, e2e included (ADR 0007) | Done |
| Edges: the Speech bridge fixture, stored codes the catalog no longer has, the smallest color-the-flag board, the palette on found flags, the voice order | Later |

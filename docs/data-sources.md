# Data sources

The only sources table. The app's page of sources (`SourcesScreen.vue`) names the same, but for the brand art, which is the app's own. Versions and licenses were read in the packages themselves on 2026-12-19.

| Data | Source | License | What we change |
| --- | --- | --- | --- |
| Flags | `svg-country-flags` 1.2.10 | Public domain, says its README (artwork from Wikipedia); it has no license file | svgo makes them smaller and gives each flag its own ids. Seven coats of arms over 40 KB also get their curves thinned by up to a third of a pixel at 600 px wide. Syria (2025) and Kyrgyzstan (2023) are our own files in `packages/countries/overrides`, because the package has the former flags. The parts of the flags a child colors in are described by hand in `packages/countries/src/paintable.ts`, and a test checks each description against its file (colors, proportions, number of parts) |
| Country names | `i18n-iso-countries` 7.14.0 | MIT | The EU's 24 languages (ADR 0005). Formal, dated or odd names are replaced, and the forms for a sentence, the other accepted answers and the breaks written by hand are ours, one file per language in `packages/countries/curated/`: machine-written drafts, to be reviewed by a native speaker before release |
| Where long names break | TeX's hyphenation patterns (hyph-utf8), through `hyphen` 1.14.1 | ISC (the package); each language's patterns under their own license, below | Used at build time only, for the soft hyphens in `packages/countries/generated/names/`; nothing of them ships but the breaks |
| Country shapes | Natural Earth 4.1.0, through `world-atlas` 2.0.2 | Public domain; the package is ISC | 1:50m, with Tuvalu from 1:10m. Rounded to about 400 m. Disputed areas and territories: see below |
| Sounds | Kenney's [Music Jingles](https://kenney.nl/assets/music-jingles) (`Steel jingles/jingles_STEEL04.ogg` and `jingles_STEEL10.ogg`), [Interface Sounds](https://kenney.nl/assets/interface-sounds) 1.0 (`error_008.ogg`) and [Casino Audio](https://kenney.nl/assets/casino-audio) 1.1 (`card-slide-1.ogg`); the end's crowd is [Applause: 150 People](https://bigsoundbank.com/applaudissements-150-personnes-s0019.html) by Joseph Sardin | CC0 1.0, say each pack's `License.txt` (read 2026-12-23 and 2026-12-25), and the applause's page and [the site's licenses](https://bigsoundbank.com/licenses.html) (read 2026-12-25) | All made mono, MP3 at 96 kbit/s, in `apps/web/src/infrastructure/sound/files`. `right.mp3`: the last note of `STEEL04` (0.129–0.75 s), low-passed at 4 kHz, faded out from 0.1 s, peak about −11.5 dBFS. `wrong.mp3`: `error_008` low-passed at 3 kHz, peak about −15.5 dBFS. `end.mp3`: `STEEL10` low-passed at 5 kHz, 7 dB down, and from 0.47 s the applause's 8.0–10.8 s, high-passed at 150 Hz, low-passed at 3.5 kHz, 15 dB down, swelling in over 0.6 s and fading out from about 1.8 s. `turn.mp3`: the card cut to 0.12–0.34 s with fades, 11 dB down, its peak under −3 dBTP |
| Brand art: the flamingo mascot, standing and jumping, from which the icons are made, the launch art (the mascot with its flag on a globe, on sky), and the launcher icon's pieces (the mascot smiling and waving, a globe, a map pin) | Generated with Google Gemini and edited by the owner, 2026-12-24; the originals keep Google's C2PA record | Not under the repository's MIT license: all rights reserved by the owner (`BRAND.md`). No third-party license | Cut out of the white background, one pixel off the edge (the icon's pieces with their soft edge unmixed from the white instead); the launcher icon put together from the pieces, the laughing head on the smiling body before the globe and pin; every size made by `apps/web/brand/build.sh`. The launch art unchanged; Play's feature graphic and the site's link preview (`apps/web/public/og.jpg`) are cut from it by `apps/web/brand/store.sh` and `apps/web/brand/link-preview.sh` (`apps/web/brand/README.md`) |
| Basemap (not in the repository yet) | OpenFreeMap with the Liberty style | Credits OpenStreetMap, OpenMapTiles and OpenFreeMap on the map | No country polygons |

The 197 countries: the 193 UN members, Vatican City and Palestine (observers), Kosovo and Taiwan.

## Where our shapes differ from Natural Earth

Natural Earth's borders follow who controls an area. The owner decided the disputed ones (ADR 0002).

- Crimea is part of Ukraine.
- Somaliland is part of Somalia, and Northern Cyprus of Cyprus.
- Western Sahara is scenery of its own, from 27°40′ north down. Natural Earth draws Morocco to the line of control, so the build cuts it there.
- Kosovo, Palestine and Taiwan are countries.
- Åland is drawn with Finland, and Hong Kong and Macao with China.
- Other territories with a shape of their own (Greenland, Puerto Rico, New Caledonia) and Antarctica are scenery. French Guiana is part of France's shape.

## Hyphenation patterns

`hyphen` 1.14.1 ships the patterns ported to JavaScript, without their headers, and doesn't record which hyph-utf8 release it ported
(its README names CTAN's hyph-utf8; its last pattern update, 1.11.0, is undated). The licenses below were read on 2026-12-25 in the
header of each upstream source, `hyph-utf8/tex/generic/hyph-utf8/patterns/tex/hyph-<language>.tex` in
[hyphenation/tex-hyphen](https://github.com/hyphenation/tex-hyphen) at commit `5684c0f` (2026-02-24). Where a file offers a choice, the
license relied on is the one named; none is GPL-only.

| Language | Patterns | License relied on |
| --- | --- | --- |
| Bulgarian | `hyph-bg` | its own permissive terms (BSD-like) |
| Croatian | `hyph-hr` | its own permissive terms (offered with the LPPL) |
| Danish | `hyph-da` | MIT (LPPL or MIT) |
| Dutch | `hyph-nl` | MIT |
| Estonian | `hyph-et` | MIT (dual-licensed) |
| Finnish | `hyph-fi` | "may be freely distributed" |
| French | `hyph-fr` | MIT |
| German | `hyph-de-1996` | MIT |
| Greek | `hyph-el-monoton` | MIT (LPPL or MIT) |
| Hungarian | `hyph-hu` | MPL 1.1 (MPL 1.1, GPL 2 or LGPL 2.1) (accepted by the owner) |
| Irish | `hyph-ga` | MIT (GPL or MIT) |
| Italian | `hyph-it` | MIT (LPPL or MIT) |
| Latvian | `hyph-lv` | LGPL 2.1 (LGPL 2.1 or GPL 2) (accepted by the owner) |
| Lithuanian | `hyph-lt` | MIT |
| Polish | `hyph-pl` | MIT (among others) |
| Portuguese | `hyph-pt` | BSD 3-clause |
| Slovak | `hyph-sk` | MIT |
| Slovenian | `hyph-sl` | MIT (LPPL or MIT) |
| Spanish | `hyph-es` | MIT/X11 |

Not used: Czech's (GPL 2 or later only) and Romanian's (no license given); their breaks are written by hand in the curated files, as
Maltese's are, which has no patterns. English and Swedish have theirs by hand too, as before.

Latvian's and Hungarian's are the only weak-copyleft licenses relied on: the soft hyphens in their generated names files are derived
from them. The owner accepted shipping them so on 2026-12-25.

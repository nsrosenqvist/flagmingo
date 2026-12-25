# Countries

The data behind the game, built from npm packages into `generated/`, which is committed. The web app reads it in one file, `apps/web/src/infrastructure/countries/packagedCatalog.ts` (ADR 0007); everyone else imports its types and asks that catalog. The adapter reads `src/index.ts` (the country names one language at a time: `loadNames(locale)`, then `countryNameOf`), `@flags/countries/shapes` (TopoJSON; `shapesToGeoJson` turns it into what a map takes) and the flags in `generated/flags/<code>.svg` (lowercase). One flag can be imported as `@flags/countries/flags/<code>.svg`; the adapter globs the whole folder by a relative path instead, chosen over an alias in `vite.config` so the dependency guard can see it (the one exception in `tools/architecture/src/rules.ts`).

## Change something

1. Edit the source, never `generated/`:
   - names, accepted answers, the form in a sentence, and where a long word may break on a narrow card: `curated/<locale>.json`
     (see below)
   - continents, tiers, lookalikes, small regions, what a region's map must show: `scripts/curated.ts`
   - disputed areas, territories, neighbors: `scripts/land.ts`
2. `pnpm --filter @flags/countries data`. The same sources give the same files, so the diff shows only your change. CI builds it
   again and fails if `generated/` differs from what is committed.
3. `pnpm exec vitest run` here. The tests hold the rules: both-way neighbors, safe flags, countries big enough to tap.

The languages are the list in `src/locales.ts` (ADR 0005). A new one needs its entry there; its names then come from
`i18n-iso-countries`, and the build stops on a country with none.

## Names

`generated/names/<locale>.json` holds every country's name in one language, so the app loads only the player's. `scripts/names.ts`
is their one reader: `i18n-iso-countries`, with `curated/<locale>.json` over it. Every key of that file is optional:

- `names`: what a child's atlas says where `i18n-iso-countries` is formal, dated or odd (`"KR": "South Korea"`).
- `also`: other answers that count when typed: short forms, former names (`"GB": ["UK", "Britain"]`). Case, accents, hyphens
  and a leading article of the language (`articles` in `LANGUAGES`: "the", "die", "il-") are the matcher's to forgive, so they
  aren't listed.
- `inSentence`: the name in a sentence where it differs (`"NL": "the Netherlands"`).
- `breaks`: where a word may break on a narrow card or in a question, at `|` (`"Central|afri|kanska"`). A word of 9 letters or
  more needs a place, a shorter one only where a question beside a flag can't fit otherwise (`"Vin|cent"`). TeX's hyphenation
  patterns (the `hyphen` package) give the places in most languages, and `breaks` wins over them: list a compound the patterns
  split inside one of its parts (`"Marshall|øerne"`, not "Mars-halløerne"). English, Swedish, Czech, Romanian and Maltese have no
  patterns we ship (`PATTERNS` in `scripts/names.ts` says why), so they list every long word.
- Every break must be readable (`readableBreaks`): each piece holds a syllable, and three letters are left at either end of the
  word. The patterns' breaks that aren't are dropped; a listed one that isn't stops the build. The tests name each long word left
  with no place to break, and why.
- `tooLongForACard`: the countries whose label takes more than three lines on the narrowest pairs card (104 px, on a 360 px phone),
  by code: a game that deals names leaves them out. Give a shorter label a child's atlas uses first (`names`, with the long one in
  `also`). `apps/web/test/pairsNames.test.ts` measures every label in every language, and fails on a label that doesn't fit and isn't
  listed, or is listed and fits; rerun `apps/web/scripts/measureType.ts` when the font changes.

## A flag changed

Put the new one in `overrides/<code>.svg`, add the code to `OVERRIDDEN` in `scripts/flags.ts`, and note it in `docs/data-sources.md`. Drop the override once `svg-country-flags` has caught up.

A flag in `src/paintable.ts`, the ones a child colors in, is described by hand part by part, in the shape of the domain's `FlagDesign` (`packages/app` checks the type). `test/paintable.test.ts` compares each description with the built flag (its colors where its parts are, the same colors as its drawing's fills, no more parts than its shapes can make, and its proportions), so a changed flag fails there until its description is changed too. A flag joins that list only if it has no emblem and every part is within a finger's reach on a small phone (`fitsAFinger` in the domain; the game leaves out one that isn't).

Each name has three forms per locale: `label` (on a button), `sentence` ("the Netherlands") and `possessive` ("the Netherlands’", "Estlands"), made in `scripts/names.ts`. A Swedish name ending in s, x or z takes no s; one in capitals takes ":s" ("USA:s"). In the other languages the possessive is the sentence form unchanged, and the messages are worded so the name stands as it is.

Look at the built flag next to its source at 600 pixels wide. Flags over 40 KB are thinned, and the test lists the ones that stay over it: accept a new one there only after looking.

## Updating the packages

The build stops where a source no longer looks as it expects (Crimea's polygon, Morocco's border, Tuvalu). Read the message and look at the shape again before changing the code. Then look at the whole world and the small regions once as pictures: a test can't see an odd border.

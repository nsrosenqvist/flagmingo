# 0007 · A port in front of the country data

Status: accepted by the owner, 2026-12-25. Replaces the choice made with the first use cases, to let them import the country data directly
("built, read synchronously, so a port would add nothing").

## Context

`packages/countries` is static and built, with no I/O, so use cases and screens read its values wherever they needed one. That had costs:

- Every use case test ran on the real 197 countries, and changed when the data did.
- That a language's names had to be loaded first was a rule every caller had to know. Pairs had the screen look a list up and hand it in,
  while a round looked its own up: two ways for one thing.
- Which file knew the data's form was anyone's guess: eight files of the web app read it.

The cheaper way, to allow the direct reads and write the rule down, was offered and declined: the use cases are to depend on what they ask,
not on where it is kept.

## Decision

- **The use cases ask two ports** (`packages/app/src/ports.ts`), shaped by who asks:
  - `CountryCatalog` is a game's: the countries, the flags to color in, and for a language what counts as a written name
    (`acceptedNamesIn`) and which names are too long for a card (`tooLongForACardIn`). A game gets it with its other ports (`GamePorts`).
  - `SettingsCatalog` is the settings': the languages and the one to fall back on, the countries and the regions, for where a player is at
    home. It is asked before a language is chosen, when no name is there. Where a game can be played (`regionsFor`, `startOf`) needs its
    regions alone.
- **A use case never waits.** Both ports answer at once. The waiting is in one place, `loadLocale` (`presentation/i18n`): it fetches a
  language's words and names together, and the language is shown only after both. A game is played in the language shown, so its names are
  there. Asked in a language whose names aren't, the catalog throws.
- **The app doesn't start without a language.** Where the player's language can't be fetched it starts in English; where English's names
  can't be either, `loadFirstLanguage` rejects and the start fails, as it does for any other error: `startApp` (`start.ts`) shows
  `NotStarted` in the app's place, which says so and loads the page again at a press. Before, the app was mounted all the same, and a page opened on a game stayed blank.
- **A component is given what it draws**, `ScreenCatalog` (`useServices().catalog`): the regions and languages to list, a country, a flag's
  file, the shapes. A country's name it gets in words, from `useWording()`, in the language shown. What the games and the settings ask, and
  the names and their loading, are another service (`presentation/gameData.ts`), asked by one file each: `session.ts`, the settings' store,
  `wording.ts`. `ScreenCatalog`'s type leaves them out, and the guard keeps the screens, the components and the map from that module.
- **One adapter reads the package**: `infrastructure/countries/packagedCatalog.ts`, one object that `main.ts` wires as
  each of these. Everywhere else in the web app and in `packages/app`, tests included, only the package's types are imported.
  - The end-to-end tests have one exception, `e2e/support/countryData.ts`, which reads by path the names (in English for the suite, in every
    language for Play's screenshots), the flags to color in, the list of the game's languages and the flags' files (for the link preview's
    picture), each by its own path in the guard's exceptions; the scripts of those pictures (`brand/play`) read the data through it alone.
  - The build's own config has one as well: `vite.site.ts` reads the list of languages by path (`packages/countries/src/locales.ts`),
    for the page's tags and data, which are written before any app runs. The guard doesn't scan the web app's root files;
    `test/site.test.ts` holds that list to the adapter's `packagedCatalog.locales`.
    A test plays as someone who knows the answers, which the page must never tell. It runs in Node, which can load neither the adapter (its
    flags are a glob of Vite's) nor the package by its name (its JSON imports are a bundler's).
- **Functions have no exception.** A function of the package is a value like any other, with data in it or not. One that only the adapter needs
  stays in the package (`shapesToGeoJson`). One that others need as well isn't country data, and is the domain's: matching a device's
  language to the game's (`localeFor`, `languageSubtag`) moved to `packages/domain/src/language.ts`.
- **The guard holds it** (`tools/architecture`): `typesOnly` in its layer table. It tells `import type` and inline `type` from imports that
  bring a value, and takes anything it can't tell (`import()`, a mock, a glob) for a value. It reads the end-to-end tests too. It doesn't chase a
  specifier built from pieces or kept in a variable: if one is ever used to get round it, the package's types and values get an entry each.
- **Use cases are tested on `MemoryCatalog`** (`packages/app/test/fixtures.ts`): thirteen countries, two languages. What is true of the real data
  is tested in `packages/countries`; the web app's tests run on the real catalog, through the adapter.

## Consequences

- The country types still come from `@flags/countries`: a second set of them in `packages/app` would say the same twice.
- The names are ready because the client waited, not because a type says so. Handing a game the loaded names in place of a locale would
  have let the compiler hold it, but every caller would then carry them. The catalog's error, and its test, hold it instead.
- The start's own file grew from 326.8 to 330.9 kB (110.7 to 112.0 compressed): the catalog's property names, which can't be shortened as
  imports are, and the screen for a start that failed. What is fetched, and when, is as before.
- A component that names a country takes `useWording()` rather than import a function, and a test of one goes through the app's services.
- `en-US` is written in `i18n` as well as in the data: its words are imported by that name. A test holds the two together.

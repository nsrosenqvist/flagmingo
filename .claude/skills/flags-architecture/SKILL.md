---
name: flags-architecture
description: Decide where code goes in the flag quiz before writing it — a rule (packages/domain), a use case and its port (packages/app), screen state (a Pinia store), a game mode's own definition — and find the existing implementation first. Use when adding or changing a game mode, scoring, question picking, answer checking, country data, a Pinia store, a use case, a threshold or other rule, an API call from the web app, or a figure more than one screen shows; when a component, handler or plugin would decide; when a bug class comes back after a fix; and when work implements an accepted ADR's target.
---

# Rules in the domain, use cases in packages/app, stores hold screen state

Stores left alone grow into the place where use cases and rules live, in copies that drift apart. A fix made in one copy and not the other is a bug. Build so there is one of each, from the start.

## Principles

1. **One owner per derived concept.** A figure, rule or decision that more than one surface shows or uses has exactly one
   owner: a domain function, a use case or a session. Surfaces only project it and add words. A new figure goes into its
   owner, never into the surface that first needs it.
2. **Host and adapter layers don't decide.** Vue components, the map view, HTTP handlers, Capacitor plugins and data scripts
   carry inputs in, apply outputs, and paint or transport. A threshold, a branch on domain state, or a timer that changes an
   answer belongs to the owner.
3. **Make copies impossible to write**, in preference to a test that scans the source: a type that leaves the raw field out,
   an unexported decider, generated code, a single entry point.
4. **When a bug class comes back** after a fix, name the class and count its earlier fixes (`git log -S'<name>'`, `--grep`).
   Then propose its structural owner, even when it is large.
5. **A central owner, not a shared rule.** When several surfaces need the same thing done, build one owner that holds the
   state and does the work; surfaces declare what they need (a profile, their content) and render the result. A shared
   function each surface assembles around is where drift returns. A shared helper is right only when there is no state, no
   assembly and nothing a surface could leave out.
6. **Decided targets get built as decided.** A builder who finds an accepted ADR's target can't be met says so and amends the
   ADR; they don't build a variant quietly.

## Where it goes

| What | Where | Imports |
| --- | --- | --- |
| A **rule**: is this answer right, what does it score, which country is asked next, which flags look alike, when is a country mastered | `packages/domain` | nothing |
| **Country data**: codes, names per locale, regions, neighbors, shapes, flags | one data package or folder, built by a script from the sources in `docs/data-sources.md`; never edited by hand, read by one adapter, `infrastructure/countries/packagedCatalog.ts` (ADR 0007). Everyone else imports its types and asks the catalog: a game `CountryCatalog`, the settings `SettingsCatalog`, a component `ScreenCatalog` (`useServices().catalog`) for what it draws and `useWording()` for a name in words. A language's names load before it is shown (`loadLocale`, the one place that waits); until then the catalog throws for it | nothing but `topojson-client` (pure geometry, for the shapes' GeoJSON) |
| A limit or shape **on the wire** | `packages/contracts` | domain, zod |
| A **use case**: run a round, load a pack, keep progress; answers codes and data, never words | `packages/app` | domain, contracts, zod, and the types of `@flags/countries`; everything else through a port, the countries too (`CountryCatalog`). Tested on `MemoryCatalog` (`packages/app/test/fixtures.ts`), not on the real data |
| An **adapter**: HTTP, Capacitor, storage, sound, speech, the clock, a timer, randomness | `apps/web/src/infrastructure`, wired in `main.ts` | anything; the values of `@flags/countries` only in `packagedCatalog.ts` |
| **Screen state**: what is open, selected, shown; the round's state to show | a Pinia store | the use case, the domain, Pinia, Vue, i18n and the services |
| **Words** | the component or a presentation helper, `t(…)` on the code a use case answers | i18n |

A use case is headless: no Vue, Pinia, DOM, `localStorage`, `fetch`, `Intl`, `setTimeout`, `Date.now()` or `Math.random()`. Take a
port instead, so a test can play a whole round with a fixed clock and a fixed order.

A store may hold refs for the screen, computeds that read them, and actions that call **one** use case and put its answer in
state. It may not hold a rule or a chain of calls a test would need too.

## A game mode

The target, to be settled by an ADR when the first mode is built: one round session (questions, tries, score, what was missed) that
every mode shares, and a mode as a definition it runs: how a question is asked (name, flag, shape), how it is answered (tap the map,
pick, type), and which countries suit it. A new mode is then a new definition and perhaps a new way to ask or answer. If adding a mode
means `if (mode === …)` in the session, a store or a screen, the definition is missing a part.

The map is one service with profiles (play, learn, a small preview), not a map per mode.

## Steps

1. **Name the concept** you are adding: a rule, a use case, or state. If it is two, it is two places. If more than one
   surface uses it, name its owner; if an accepted ADR decides its home, build that.
2. **Look for it before writing it**, by meaning and not only by name: `grep -rn "<a word of the concept>" packages apps`.
   Found elsewhere: move it to its owner with its tests, import it on both sides, delete the copies.
3. **Put it in its place** (the table), with tests there; callers' tests don't re-test its cases.
4. **Keep the store to screen state.** That is about what it owns, never its length: don't squeeze or split code to make a
   file shorter.

## Guards

`tools/architecture`'s `dependencyDirection.test.ts` (in `pnpm test` and `pnpm coverage`) holds the table's "Imports" column as
data, in `tools/architecture/src/rules.ts`, and reads the imports, globs, mocks and `new URL`s of every package's and app's `src`, `test`,
`e2e` and `brand` (the scripts of Play's images and the link preview), not the data scripts or `tools/`:

- No relative path leaves its package; import the package by its name. Its exceptions, `packagedCatalog.ts`'s flag glob (a path
  the guard can see, chosen over an alias in `vite.config`) and the country data the end-to-end tests and the brand scripts read in Node
  (`e2e/support/countryData.ts`, by a path per kind of file), sit in `EXCEPTIONS` with their reasons, and fail once they are no longer needed. A root-absolute path (`/src/…`) is read from its package.
- Every scanned file belongs to a layer; a new package or folder fails until it is placed in `rules.ts`. The country
  catalog's adapter and the domain's and the country data's unit tests are placed with nothing to keep beyond the relative-path rule.
- The domain imports only its own files; a use case `@flags/domain`, the types of `@flags/countries` and its own files (contracts and zod
  join it with `packages/contracts`); the country data its own files, its generated tables and `#topojson-client`; a store
  `@flags/app`, `@flags/domain`, Pinia, Vue, presentation's `i18n/`, `services.ts` and `gameData.ts`, and other stores.
- The values of `@flags/countries` reach one file, `packagedCatalog.ts`: use cases, presentation, every other adapter, `main.ts` and the
  tests of `packages/app` and `apps/web`, end to end and brand included, import only its types (`import type`, or `type` before each name). A function is a value too: a
  pure one that others need isn't country data and goes to `packages/domain` (`localeFor`), one only the adapter needs stays in the package.
- Screens, components, the map and `App.vue` never import `presentation/gameData.ts`: what the games and the settings ask of the country
  data, and the names and their loading. `session.ts`, the settings' store and `wording.ts` ask, and hand on the answer.
- Presentation (screens, components, stores, `App.vue`) never imports `infrastructure/` and never touches `localStorage`,
  `sessionStorage`, `indexedDB`, `fetch` or `XMLHttpRequest`; the Worker imports nothing of the web app.
- A use case never calls `Date.now`, `Date()`, `new Date`, `Math.random`, `Intl` or a locale method (`localeCompare`,
  `toLocale…`) (the ES library typechecks them), comments and strings aside.

`apps/web/test/egressPolicy.test.ts` owns the no-egress rule (AGENTS.md, Product rules) in committed files: the headers of
`public/_headers` (CSP, Permissions-Policy, Referrer-Policy, and no header it doesn't know), with an empty `ALLOWED_ORIGINS`, the
Android source manifests, and the allow-list `apps/web/android/permissions.allow.json`. `scripts/coord/androidGate.ts` owns it in
the built app: the batch merge checks the merged manifests against that list. A new origin or permission needs the owner's yes
first; guard-diff's `egress` entry is the list of these files.

A new layer or an allowed import is a change to `rules.ts`, made with the table here; `scripts/guard-diff.sh` lists it for the
merge. A guard's exceptions only shrink.

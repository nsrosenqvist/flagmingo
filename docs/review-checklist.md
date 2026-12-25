# Review checklist

Misses worth checking for, each with a trigger a reviewer can read from a diff. The reviewers (`.claude/agents/structure-reviewer.md`,
`ui-reviewer.md`) read this file from main (`git show main:docs/review-checklist.md`), never from the branch under review, match every
trigger against `git diff --name-only <range>` and the added (`+`) or removed (`-`) lines, check only the items that match, and name the
matched ids in their report.

**Owner** says which reviewer checks an item: `ui`, `structure` or `any` (whichever runs).

**Adding or pruning.** The first items come from earlier work, where each reached main more than once; their evidence isn't in this repository.
A new item needs a trigger, a check, and the commits here behind it. Run its trigger on those commits (it must fire) and on recent ones
(it must not fire on most). Once a test enforces an item, delete it here.

## Data and async

**A1 · An API newer than minSdk 24** · any
- Trigger: in `apps/web/android/**`, an added platform import or listener type, `Build.VERSION`, `SDK_INT`, `@RequiresApi`.
- Check: it exists on API 24, or sits behind an `SDK_INT` check in code a class load doesn't reach.

**D1 · Data written before doesn't read** · any
- Trigger: an added field or enum value in a stored or wire schema (`packages/contracts/src/**`, device storage, D1/KV readers).
- Check: what was stored before still parses, an unknown value reads as absent, and a test reads an old fixture. A child's progress is never
  lost to an update.

**W1 · A promise, lock or cache shared across Worker requests** · any
- Trigger: in `apps/api/src/**`, an added module-level or `static` `Map|Set|Promise|*Lock|*Cache|*Queue`, or a lazily awaited singleton.
- Check: in-flight promises and locks belong to the request; background work goes to `waitUntil`.

**R6 · An older async answer lands after a newer one** · any
- Trigger: in stores or `packages/app/src/**`, an added `await` or `.then(` that assigns shared state, or a timer that moves the round on.
- Check: each answer is checked against the newest request or the current question, and a test answers out of order (a double tap, a tap
  while the last answer's animation runs, leaving mid-round).

## Privacy

**E1 · Something new can reach past the device** · any
- Trigger: an added external URL literal (`https?://` outside tests, comments and docs), `href="http`, `window.open(`, a new dependency in any
  `package.json`, or any file `scripts/guard-diff.sh` lists as `[egress]` or `[guard test] apps/web/test/egressPolicy.test.ts` (that
  entry is the one list of the gates' files).
- Check: the owner's yes to the new origin, link out or permission is recorded (the commit or an ADR). A link out opens the system
  browser even with no permission (Capacitor's Bridge sends any other host there). For a new dependency, the report names the merged
  manifests' permissions (`node scripts/coord/androidGate.ts permissions` after `:app:processDebugManifest :app:processReleaseManifest`)
  or says it reaches no Android build. What is checked: every source set's manifest, and the debug and release merged manifests,
  the app's only build types, so a `releaseImplementation` library shows too; and in a release the signed APK itself
  (`scripts/release/apk.ts`). From the architecture review of 2026-12-25 (egress gates unpinned): no leak behind it yet; on the last 40
  commits it fires on four: three that changed `_headers` or the manifest, and a new package.

## Words and screens

**U1 · A translation reworded instead of moved** · ui
- Trigger: a changed value in a non-English locale whose en-US value the diff doesn't change, or a key moved between namespaces.
- Check: moved keys keep their text verbatim; a reworded translation is named, with its reason, in the commit.

**U3 · An e2e spec still finds the old screen** · ui
- Trigger: in `apps/web/src/presentation/**.vue`, a removed or changed `class`, `data-*`, `aria-label`, `role` or label key.
- Check: `grep -rn '<old token>' apps/web/e2e` finds nothing stale; the report names the specs to run.

**U4 · A control hidden until a count** · ui
- Trigger: added `.length >= N` (N ≥ 2) or a `*_FROM|*_MIN|*_THRESHOLD` constant that decides a `v-if` or `v-show`.
- Check: the control shows as soon as it can act.

**U5 · Dark mode reads poorly** · ui
- Trigger: an added color token with an opacity, `dark:`, a color literal, or a map paint color.
- Check: in the dark screenshot, edges and shapes keep 3:1 against what is behind them, text 4.5:1. Right, wrong and untouched countries are
  told apart in both themes.

**U6 · The answer given away** · ui
- Trigger: an added `alt`, `aria-label`, `v-tooltip`, `data-*` or image path built from a country, or a change to the map's label layers.
- Check: nothing visible, spoken or in an accessible name answers the open question. (New here: no commit behind it yet.)

## Architecture

**AR1 · A use case written into a store** · structure
- Trigger: in a store, an added `await <x>.<call>(`, a retry loop, or an action that calls two gateways or stores in order.
- Check: the chain is a use case in `packages/app` behind its ports; the store calls it once and holds the answer.

**AR2 · A rule that exists already, under another name** · structure
- Trigger: an added top-level `function` or UPPER_CASE `const` in `apps/**` or `packages/domain/src/**`.
- Check: the concept's words, not only its name, are grepped across the workspace; there is one implementation, in the domain.

**AR4 · A derived fact computed outside its owner** · any
- Trigger: a surface working out a score, a progress figure, a set of countries or "is it right" from raw fields.
- Check: it comes from its one owner, and the surface only projects it.

**AR5 · A bug class that came back, met with another source scan** · any
- Trigger: an added or widened test that reads source files, or a commit subject saying "one rule", "everywhere" or "again".
- Check: the report names the class, counts its earlier fixes, and names the structural owner that makes the copy impossible to write.

**AR6 · A host or adapter layer decides** · any
- Trigger: in a component, the map view, an HTTP handler, a plugin or a data script, an added comparison against a constant or a timer.
- Check: the layer carries inputs in, applies outputs, and paints or transports. A threshold or a timer that changes an answer is the owner's.

**AR7 · Two surfaces' output from two functions** · any
- Trigger: a range that changes two modes or two screens that show the same concept.
- Check: one shared owner gives both outputs, and a test reads both from it.

**AR8 · An ADR's decided target built differently** · any
- Trigger: a range that implements or names an accepted ADR, or adds an addendum to one.
- Check: what was built matches the decision, or the range amends the ADR with the reason, for the owner to see.

**AR9 · A shared rule where a central owner belongs** · any
- Trigger: a helper, list or table that two or more surfaces import to build, place or combine the same thing.
- Check: one owner holds the state and does the work; surfaces declare what they need. A stateless helper with nothing to assemble passes.

## Tests

**T1 · A test that waits on the clock** · any
- Trigger: in test files, added `waitForTimeout(`, `setTimeout(`, `sleep(`, or a raised `timeout`.
- Check: it waits for the state (`expect.poll`, fake timers); no fixed waits, no raised limits.

**T2 · A test that reads the machine's day, zone or luck** · any
- Trigger: in test files, added `new Date()`, `Date.now()`, `toLocale*`, `Math.random()`, or a round built without a fixed seed.
- Check: the clock and the order are fixed; it passes with `TEST_TZ=America/New_York`.

**T3 · A mock or fixture the real producer wouldn't send** · any
- Trigger: a hand-written payload in `apps/web/e2e/**`, or a commit that says a test reproduces a bug.
- Check: the payload has what the producer sends; a test said to catch a bug fails with the fix reverted.

**G1 · A removed or renamed name still named elsewhere** · any
- Trigger: a removed `export const|function|class|type` whose name isn't added back.
- Check: `grep -rn '<name>'` in comments and `docs/` finds nothing stale.

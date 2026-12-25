---
name: flags-ui
description: Build or change a screen, dialog, game board, button row, map look or UI wording in the flag quiz (apps/web/src/presentation). Loads the UI guide and the check to run before reporting. Use for any change to a .vue template, the map's colors or a visible string.
---

# Building UI for the quiz

1. Read `docs/ui.md`. Find the pattern you are building and open its reference screen when one is named. Build from that, not
   from the file nearest to yours. A pattern the guide lacks: propose it in your report and add it to the guide in the same change.
2. Use the shared piece (`presentation/components/ui/`). If it can't do what you need, add a prop or a variant to it with its
   tests, and say so in your report. Never pass height, padding, fill, corners, border, shadow or text size to a shared control.
3. Words: en-US first, every other locale in the same change. Buttons are verbs, sentence case, errors start "Couldn't …" with no
   "Please", apostrophes are curly (’). Read every string as a child who has just learned to read, then as a parent.
4. Play it: a child on a tablet with one finger, no hover, no long-press needed, the sound off; then the same with the sound on.
5. Look for the answer given away (a label, an accessible name, a file name, the position or length of the right choice).
6. Check:
   - The UI guard tests in `apps/web/test`: `styles.test.ts` (color roles and contrast, no raw colors in a component) and
     `locales.test.ts` (every key in every locale, with the same placeholders).
   - Screenshots of every screen you changed at 360 × 780, a tablet's 820 × 1180 and 1440 × 900, light and dark, from a throwaway
     spec of your own: `E2E_PORT=$((5290 + RANDOM % 50)) npx playwright test <your spec> --workers=1`, deleted afterwards. Never
     on 5184 or 5186, the e2e batch's ports.
   - Don't run the e2e suite or existing specs (skill `flags-e2e`). Name the specs your change most likely affects.
   - Go through "Before you report" in `docs/ui.md` item by item against the screenshots.
7. Report: the screenshots' absolute paths (the coordinator sends them to the owner), the reference you copied, anything you
   added to a shared component, and any rule you opted out of and why.

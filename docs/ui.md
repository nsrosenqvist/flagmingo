# The quiz's UI

How a screen is built for children. Change the guide when a decision changes, in the same commit.

## The rules

1. **Use the shared piece**, in `presentation/components/ui/` and `@layer components` in `styles.css`.
2. **Never restyle it from outside** (height, padding, fill, corners, border, shadow, text size). Add a prop or variant to it, with its
   tests. One look everywhere.
3. **Copy the reference screen** named for the pattern, not the nearest file.
4. **No game rules in a component:** whether an answer is right, what it scores and what comes next are the domain's.
5. **Show every item:** no menu caps, no control hidden until there are N items.
6. **One thing to do per screen in play:** the question, the board, and a way out. Everything else waits until the round ends.
7. **In play, the flags, the map and the question draw the eye before the controls do.** A flag one presses lies on a white card,
   and a flag only to look at is a piece of its own; neither lies flat on the sky. The controls round them are white, and yellow there is the voice's speaker alone: the question's, and the one on a button that is being read aloud.
8. **An action never looks like an answer.** An action is a pill or a circle, an answer a card with corners; a child who can't read
   tells them apart by their shape.

## Patterns

Screens in `presentation/screens/`, pieces in `presentation/components/`.

| Pattern | Reference | Pieces |
| --- | --- | --- |
| A choice by pictures | `HomeScreen`, `GamePage` (a game's page) | `CardScreen`, laying `ChoiceCard`s out in a grid: two or three across on a phone; on a tablet and a desk as large as the screen allows (`cardsOf`). One card alone (*Play*) is `alone`: as large as the room, its word larger with a `Play` icon by it, beside its picture where the picture is drawn larger that way (`besideIn`: a phone held sideways, at any font) |
| A choice of one of a few | `GamePage` (the level), `SettingsScreen` | `SegmentedChoice`, with an icon per option where a child picks by it |
| A choice of one of many | `SettingsScreen` (the part of the world) | a quiet `UiButton` with the choice's name, opening a `Sheet` with a `stacked` `SegmentedChoice`; a press, Enter or Space chooses and closes, the arrow keys move without closing |
| A choice of one of many, each option in a language of its own | `SettingsScreen` (the language) | `SelectChoice`: the device's own list (a native `<select>`) on a white piece, labelled above, each option in its own `lang` |
| Settings, or a page to read | `SettingsScreen`, `SourcesScreen` | `screen screen-narrow`, `SegmentedChoice`, `SelectChoice`, `UiButton` |
| A game | `play/QuestionsPlay`, `play/PairsPlay`, `play/ExplorePlay`, `play/PaintPlay` or `play/TravelPlay` in `PlayLayout` | `QuestionBar` (`TicketBar` in its place where the question is a row of flags to remember), `RoundProgress`, and one board: `FlagChoices`, `NameChoices`, `TypedAnswer`, `PairsBoard`, `FlagGallery`, `QuizMap`, `PaintBoard` |
| Something drawn by the player | `play/PaintPlay` | `PaintBoard` (blank parts hatched by `BlankPattern` in `hatch`, strong enough in dark mode to tell them from a part painted navy), `PaintPalette` of round 56 px swatches, `PaintLayouts` to choose a shape |
| A round's end | `play/QuestionsPlay` | `FoundFlags`, with a primary and a quiet `UiButton` for what to do next |
| Something over a screen | `play/ExplorePlay` | `Sheet` |

- **Everything pressed is a piece** (`.piece`): a white surface standing on a darker ledge under it (`--piece-ledge`, a solid shadow a
  few pixels down, no blur), like a game's button. Pressed, it sinks onto its ledge (`translate`, with a short transition; none under
  reduced motion). Under a mouse (`hover: hover`) a piece that can be pressed rises a little on a deeper ledge, its bottom where it was;
  a choice not picked draws its edge. The keyboard's focus is a navy ring round the piece. In dark mode a piece has a thin `line` edge
  (`--piece-edge`), as a dark surface on the night sky is faint. Inside a `tray` (a `Sheet`, the round end's card), where the surface
  is already white, a piece is the `fill` color on a `line` ledge: the tray sets `--tray-fill` and `--tray-ledge`, and every piece reads
  them, so no piece sets its own surface. A piece that is done (a wrong answer, a found flag) is `.done`: only its
  color changes, to the pale `done`, and what is in it fades. Its size, place and ledge stay, so it lines up with the others. A piece
  that sinks under a finger still covers where it stood, so a press near its top edge isn't lost as it moves away.
- **Cards, actions and choices look different**, so a child can tell what a press does:
  - **A card** (`ChoiceCard`, `.press-card`, an answer on a board, a pairs `.playing-card`) is something to pick: a game, a place, a
    flag. A large rounded piece, its picture large. A game's card has a colored picture area, from `MODE_TINTS` (`screens/modeTints.ts`,
    one exhaustive table keyed by mode id, read as `tint` roles). The question bar (`QuestionBar`) is the one card that is pressed to act
    (it says the question again): it is the question itself, not a button beside it.
  - **An action** (`UiButton`, `IconButton`, both `.press-action`) does something or goes somewhere: *Play again*, *Home*, back, the
    voice, the sources page. A pill or a circle, its icon beside the word, the word on one line where it can; a country's name in it may
    take two. The main one is `action` (the flamingo's raspberry, white words) on its own ledge; the others are white. Never a card.
    A switch (the sound) stays white and tells on from off by its icon (`Volume2`, `VolumeOff`).
    A piece with a color of its own (the main action, what is chosen, a face-down card, a paint) has no edge in dark mode: one rule in
    `styles.css` gives it none, and a component that fills a piece itself marks it `piece-own`.
  - **A way aside** (`UiButton` `kind="link"`): where a screen offers something a child needn't press, such as Settings' sources, it is
    no piece but underlined words in the ink, a small icon or none before them, still a full-height target with the page's focus ring.
    Underlined, so it reads as a link by more than its color. Never for what a round or a screen is there to do.
  - **A choice of one** (`SegmentedChoice`) sets something: the level, the voice, the sound effects. Its options sit side by side on a white piece, and
    the one picked is a `select` (yellow) piece on it, its word bolder, raised on its ledge with the same room round it on all four
    sides (the track's room under it takes in the ledge), under a mouse too, as an option in its track doesn't rise. A picture per option where a child picks by it. Many options (the 23 parts of the
    world) are `stacked`, one under another in a `Sheet`, whose title and cross stay as the list scrolls. A stacked choice is named by the
    sentence above it (`labelledby`), not again by the sheet's title, and only a deliberate press (a pointer's, Enter or Space) picks, so
    the arrow keys go down the list without closing the sheet.
    A sheet fits a list a child picks from as part of play: its options are in the game's language, look like the rest of the game
    and may carry a picture. A list whose every option is in a language and script of its own (the 24 languages, each named in itself)
    is `SelectChoice`, the device's own picker instead: each option keeps its `lang`, so the device's list draws and reads each one
    in its language, and it is set once, mostly by a grown-up, in the list they know from every other app.
    Unlike a sheet's list, a closed `<select>` on a desktop chooses as the arrow keys or typed letters move it: typing "Sl" to reach
    Slovenščina shows the game in Slovak on the way. Every native picker works so; it was chosen for its languages, and a language
    passed on the way is gone again at the next key.
- **Words on a control can be heard** (`v-readable`; ChoiceCard, UiButton, SegmentedChoice, NameChoices, FlagGallery, QuestionBar and TicketBar have it): held, or
  right-clicked with a mouse, it reads itself, and isn't pressed (`docs/features/app-shell.md`, *Read aloud*). A new control with
  words on it gets it, with nothing else to handle; one whose words or picture are the answer never does. While it is read, a yellow
  speaker with a `select-ledge` rim stands on its corner (`data-reading`, styles.css), still, after one small pop; the question's bar has its own speaker, which gets the rim. No text tells of
  the hold, and nothing may need it.
- **A screen** is `.screen`: a bar that stays (`TopBar`) and a `.screen-body` that scrolls. What scrolls in a game's screen (a round's end,
  the flags to learn) is a `.scroll-part`, with room for its pieces' edges. A game's board never scrolls; its pieces size
  themselves by the room they get, not by the screen. A board of tiles (flags or blank flags to choose from, pairs) is a `TileBoard`: it lays
  them out by `gridFor` in `boardGrid.ts`, from the profile its game declares (`flagChoices.ts`, `pairsBoard.ts`: its spacing, and what
  makes a layout best), and gives the cards their padding and border; other pieces use container queries.
- **`desk:`** is a desktop's or a laptop's screen (at least 75 rem wide and 40 rem tall). A tablet,
  upright or sideways, stays out: its layout is the phone's, larger. On a desk:
  - a game's bars and its board share one width (`--screen-width`), their edges in line, in the middle of the page; the map that is the
    answer takes the whole screen, and its bars go with it (`PlayLayout`'s `wide`, where the board's surface is the map);
  - names to choose from are larger, beside the large picture they ask about;
  - a narrow screen's body (settings, sources) is a tray under its bar.
- **`roomy:`** is room to fill (at least 36 rem wide and 40 rem tall): a tablet either way, and a desk, never a phone (`ROOMY` in
  `desk.ts` for script). There:
  - a screen of big cards (home, the places to play in) is a `CardScreen`: it measures the room under its bar and what stands over its
    cards, and lays them out by `gridFor` with the profile `cardsOf` gives (a card at least 10 rem wide, its picture at 4:3 over a
    caption), as large as the rows and the width allow, and its bar in line with them (with the widest of a game's levels, so that the level's choice stays put as it changes). Where they can't all fit at that size (30 places
    on a small tablet), the rows scroll. On a phone they stand two to a row, three on a wide one. A short last row stands in the middle
    on every screen;
  - a flag on a board stands on a card of its own shape once its cell is large enough (`flagCards`), not on its whole share of the board;
  - names to choose from are as large as on a desk, and on an upright tablet the flag they ask about stands right over them;
  - the round end's mascot is larger, and the mascot, card and buttons stand together in the middle, not pinned to the top.
- **The bars over a game's board** (the question's or the ticket's, `play-bars` in styles.css) are sized and spaced in a rem of their own,
  `--bar-rem`: the font's, as far as the screen has the height for it (a 40th of it), and never under the normal font's. So a larger font
  draws nothing in them smaller, and the board keeps its room.
- **`short:`** is a phone held sideways: the bar and the question share a line. Which way the phone is held doesn't depend on the font, so
  its width is in px. From 480 px wide; under 576 the progress gives the question its room.
- **Words too wide for their place** (a large system font, a small phone) are drawn smaller before one breaks: a big card's name
  (`@max-cramped-name:text-cramped-name`) and a track's options (`@max-cramped-options:text-cramped-option`), never under 16 px. A word breaks
  only where it is wider than its card or track even so. An option keeps the room its word takes when bold, so that none moves.
- **A scrollbar's room is always there** on a `CardScreen` (`scrollbar-gutter`), beside its bar too: nothing moves as the cards change.
- **Names to choose from, taller than their room** (`nameList.ts`): first their gaps give way, to 8 px clear between two buttons, then the
  buttons, to 48 px; last, the list scrolls by itself under the bar, beside or under the picture, and the edge cuts a name in two, so that
  more is seen to follow. At the normal font four names fit without that on a phone held sideways, from 568 by 320 px: over them the question's
  padding gives way too. The picture over names is never under 88 px high.
- **`typing:`** is a phone with its keyboard open over a game: a field on the screen has the focus, and no more height is left than a
  keyboard leaves (480 px upright, 240 sideways): a tap on the field alone moves nothing. Only what is needed to answer shows. A game with no field always keeps its way out.
- **The page is the sky** (`page`, `#3bb9ec`; a night sky in dark mode), and everything on it is a white piece with navy words (`ink`).
  Words never sit white on the sky. Three colors say something: `select` (yellow) is what is picked, `action` (raspberry) is the main
  button, `right` (green) is a right answer. The game cards' tints are pictures, not states, and what is drawn on them (the hand, the
  brush) is white in both themes (`picture-fill`).
- **A flag to press is on a card; a flag to look at is a piece of its own.** The choices of every game, the pairs, Learn the flags, the
  end screen's flags and the blank shapes lie on a white card, with `flag-line` round them, 3:1 on every surface a flag lies on. A bare
  flag doesn't look like something to press, so a flag one can press keeps its card. A flag shown alone, that no one
  presses (the question's flag in "Which country is this?", the model in Color the flag), stands as a piece itself (`FlagImage`'s
  `raised`, `.flag-piece`): an edge in `flag-edge`, 3:1 on the sky, and a ledge under it, both of its own shape, Nepal's too, so its own
  white and blue never melt into the sky. The flag being painted is the paper and lies flat, with a `flag-edge` line round it.
- **A state** is drawn the same on every board (`answerState.ts`, `StateBadge`): the piece sinks and its content fades, the badge on the corner doesn't.

## Playing

- **The question** stays in one place in every mode, at the top. It is said aloud when it opens and again at a press; on easy
  nothing has to be read: the text is for the grown-up. The bar holds the question alone, with the speaker and a flag that is a clue,
  in the room of two lines whatever its length, and on a trip in that of its longest, so the board never moves. Text that is the question is never ellipsized: its long
  words break inside the bar, and at a large system font the bar grows for them (a container query in `em`, so it follows the font). What an answer came to is said, shown on the board, and
  written for a moment in `ReplyToast`, a card over the progress, which takes no tap: hung from the top of the progress's place, between the way out and the buttons, never over a button; sideways a long name grows back over the end of the question's card; over the keyboard, where the progress hides, just under the question. A screen reader reads it from
  the screen's live region.
- **The board** (the map or the flags) gets all the room that is left. Nothing floats over the part a child must tap.
- **Feedback** comes at once, where the finger is, in under a second, and never rests on color alone: an icon, a shape or a movement
  says it too. Right: a short celebration. Wrong: what was tapped is named (a flag shows its country's name on
  it), it sinks flat into the page and stops responding, never red, and the rest stay open; after two, the right one is pointed out.
- **Sound:** what the voice says is on screen too, for a device without a voice: the question in the bar, what a tap came to in the reply in the top bar. The voice and the sound effects each have a switch in the settings, and one button while playing silences both.
- **Time:** nothing counts down unless the player chose a timed game.
- **Leaving** a round takes one press and loses nothing already learned.
- **Motion** respects the device's reduced-motion setting. A celebration (the end's confetti, `Confetti`) is a burst that leaves: it fades out
  completely and is taken out, since bits that came to rest looked stuck to the screen; with reduced motion there is none.

## Tokens

| What | Use | Never |
| --- | --- | --- |
| Color | Role tokens (`page`, `surface`, `ledge`, `ink`, `select`, `action`, `right`, `wrong`, `tint-*`…), for light and dark; `styles.test.ts` checks their contrast (text 4.5:1, marks 3:1) | a palette name or a hex in a component |
| Corners | `rounded-control` (1 rem), `rounded-button` (1.375 rem), `rounded-card` (1.5 rem), `rounded-full` for a pill or circle | an arbitrary radius |
| Type | Inter, bold to black (700–900), 600 on a pairs card, where a long name must fit; `text-brand` for the wordmark on home | a light weight a child can't read on the sky |
| Icons | Lucide, stroke 2.5 (set once in `iconStyle.ts`) | another icon set, a thin stroke |
| Text size | Role sizes; nothing a child must read under 16 px, the question at least 22 px | an arbitrary size |
| Icon size | One scale: 16, 20, 24, 32 | 15, 17, 19… |
| Target in play | At least 56 px (`FINGER_TARGET_PX`; in CSS the `target` spacing: `min-h-target`, `size-target`), 8 px apart; names to choose from in a low room 48 px (`LOW_NAME_PX`); a tap near a target reaches `FINGER_REACH_PX` (28 px; both in `packages/domain/src/touch.ts`) | a target the size of a tiny country; `min-h-14` |
| Other controls | At least 48 px tall | controls of two heights on one line |
| Flags | True proportions, a thin neutral outline (Nepal's none) so white edges show on any background | a crop, a stretch, rounded corners |

## Other screens

- **Dialogs:** a title, one question, answers as verbs, the safe one focused. *Undo* rather than a confirmation where it can be undone.
- **Destructive actions** (clearing progress) are behind Settings, quiet until pressed, and confirmed.
- **Empty:** an icon, one line on what will be here and how it fills, its action.
- **Loading:** the board's shape at once, then its content; a spinner only past half a second. A button whose work is under way is `busy`, which keeps the focus on it, not `disabled`.
- **Errors:** what didn't happen and what to do, with *Try again* when it helps. In the whole app's place (`NotStarted`) they are a white
  tray in the middle of the sky.
- **Back** closes what opened last, then leaves the round, then backgrounds the app.

## Words

- **Short and common:** words a seven-year-old reads. Sentence case.
- **Buttons are verbs** saying what happens: *Play again*, *Show me*. Not *OK*, *Yes*, *Submit*.
- **Wrong answers** are told plainly: "That’s Norway." No "Wrong!", "Oops" or "Too bad".
- **Errors** start "Couldn’t …"; no "Please", no blame.
- **No instructions** for what the screen can show.
- **Typography:** the curly apostrophe (’), “…” round a quoted name, "…" (one character).

## Brand

- **Flagmingo**, the name, is the same in every language, and is still a locale string (`common.appName`).
- **Flagmingo**'s soft hyphen (`Flag\u00ADmingo`) is where it breaks when a bar is cramped; a screen reader gets it whole (`forTheEar`).
- **The mascot** (`Mascot`) is a picture only, which a screen reader passes over, with its two poses and their sizes (styles.css's `mascot`
  tokens, in px). Where it may appear is ADR 0004's: never in play. Where a bar is cramped for its text (`@max-cramped`, a large system
  font), it makes way for the words, as the question bar's speaker and flag move aside.
- **Its sky**, `#3bb9ec`, is the icon's, the splash screen's and the app's page (`page`). Dark mode is a night sky (`#0e1d3a`) with the
  same pieces; the system splash stays blue in both.
- **The start:** Android's splash gives way to the page's own color (the WebView's, set in `MainActivity.kt`), and
  `index.html` draws nothing before the app. `start.ts`'s `startApp` starts the app; a start that fails with nothing drawn shows
  `NotStarted`. The launch art (`brand/source/launch.png`) is for the store's graphics and the
  site's link preview, never inside the app.
- **The icon** is the laughing flamingo before a globe with a map pin, on the sky; the themed icon a shape of its own, the head and cap
  on the globe's horizon; the tab's icon the head and cap alone (ADR 0004's last amendment). The mascot in the app stays the standing
  and jumping bird.
- Its sizes are made from `apps/web/brand/` by its `build.sh`, never edited by hand.

## Before you report

Against shots of each changed screen at 360 px, tablet and desktop (1440 × 900 and 1920 × 1080), light and dark:

1. Every control is a shared piece, without classes that restyle it.
2. Everything tapped in play meets the target size, and nothing covers the board.
3. Right and wrong can be told apart in grayscale.
4. Text, icons and colors are tokens.
5. The answer isn't given away anywhere, accessible names included.
6. It can be played with the sound off, without hover and without a long-press; with a mouse and a keyboard, every button and card
   shows its hover and its focus.
7. Labels are verbs or plain names, in every locale; nothing wraps awkwardly at 360 px with the longest country name.
8. Empty, loading and error states exist.
9. On a desk (1440 × 900 and 1920 × 1080), the bars and the board line up, and nothing is cut off or left alone on a row.

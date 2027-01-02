# The app around the games

The screens, the settings, the voice, the pieces games are drawn with, and the map. What the games are: `game-modes.md`.

## Screens

- **The look:** the page is the sky, and everything on it is a white piece standing on a darker ledge, which sinks when pressed: cards,
  the question bar, buttons. What is picked is yellow, the main button is the flamingo's raspberry with white words, a right answer is
  green, and the words are navy, never white on the sky. In dark mode the sky is a night sky, the pieces dark blue with light words.
- **On a tablet and a desk** (wider than a phone upright, taller than one sideways): home's games and a game's places fill the screen
  without scrolling, in the rows that draw them largest, a short last row in the middle. Where a game has more places than fit at a
  card's least size (about 160 px wide; 30 places on a small tablet), they stand as many to a row as fit and their rows scroll. Names to
  pick are as large as on a desk, and on an upright tablet the flag they ask about stands right over them. At a game's end the mascot,
  larger than on a phone, the card and the buttons stand together in the middle of the screen.
- **On a desk** (a window at least 1200 × 640 px): a game's bars and its board share one width and line up, except on the map that is
  the answer, which runs edge to edge with its bars. Settings and the sources stand on a white card in the middle of the sky. With a mouse every button and card lifts on
  its ledge under the pointer, and with the keyboard the one in focus has a navy ring.
- **Home:** the name, Flagmingo, in heavy letters with the mascot standing beside it (not at a large system font on a phone, where the name needs the room; there the name breaks as "Flag-mingo" if it must), then every game as a picture card, each game's picture on its own color: those a child who can't read can play first, the two that need reading last. A last one alone
  on its row stands in the middle, on every screen. A press says the game's name and opens its page. Learn the flags has nothing to choose, and opens at once.
- **A game's page:** its name, the levels it has, a choice of one on a white bar (a picture above each word, beside it on a phone held sideways; the one
  picked a yellow piece), and under it where to play. A level says its name aloud at every press, the one already picked too. A game with one level (Which flag?) has no bar. The bar stays where
  it is as the level changes.
  - **The level marked is the one the game was last played at,** each game its own; a game never played is at its easiest. Another level is kept
    once a game starts at it: one that was only looked at is not.
  - **Where to play:** a card per place, with the flags of up to four of its best-known countries. The kinds of place and their order come from
    the game's definition, the player's home region first of the small regions. The world is told by four well-known flags from four continents.
  - **Play:** where the level has no choice of place (on easy a game that can use the whole world; coloring in at any level) one large card
    stands there instead, with the game's picture on its color and *Play* under it after a play symbol, as large as the screen lets it be. On a phone held sideways
    it is as wide as the bar, the word beside the picture. Nothing starts before it is pressed.
- **Settings:** the language, in the device's own picker (the device's language chosen in it until the player picks one, which then stays), with a line under it where the device has no voice for it; the voice, on or off (with *Try it*); the sound effects, on or off; the player's part of the world, a button with its name that opens a
  sheet of the 23 small regions, where a press (or Enter) chooses one and closes it, and the arrow keys move along the list; and, last and quiet, an underlined link with a small book to the page of sources and
  licenses, which has no links out of the app. Until a part of the world is chosen it is the device's: the country of its language (`sv-SE` is the Nordics, `en-US`
  the big countries of North America), and North America's where that names none.
- **A game:** the way out, how far the round has come (a yellow step per question, or one yellow bar with an edge past 16 questions),
  the sound button (white, its speaker crossed out while nothing is heard; yellow is the question's speaker's alone), the question, and the board in the rest. On a phone held sideways
  they share one line; over a phone's keyboard there is only the question, the field and the board. A press on the question says it again.
- **A game's end:** the mascot jumping with its flag, with one hop (none where the device asks for less motion), among confetti in the
  game's colors: as the screen opens, about forty strips, dots and squares are thrown up from round it and fall turning across the whole
  width, past the card to the foot of the screen, fading out completely in about two and a half seconds, with the applause. None comes to
  rest: bits lying still after the burst looked stuck to the screen, so once the last has faded nothing is left. Once, whatever the
  score, never in the way of a press; none where the device asks for less motion, nor in a phone held sideways. Then a white card with "Well done!", how it went in numbers where the level has them and the flags found, and two buttons with an icon beside the
  word: *Play again* (the same game and place), raspberry, and *Home*, white. They sit side by side where both words fit on one line, else
  one over the other.
- Learn the flags shows its flags in the order of their names, in the player's language.
- **Flags found** in the games so far are behind a button in Learn the flags. Before the first, a line says how they come there.
- **The address** holds the open screen (`#/play/map-find/nordics`), so a reload stays, at the level the game was last played at. One that names a place the
  game's page doesn't offer at that level, or that there isn't, opens the game's page, and the address becomes the page's; one that names no screen opens home.
- **Back** (the device's, the browser's or the button) closes what opened last: a sheet, then the screen: from a game to its page, from
  there home. So it does from a game opened by its address; from any other such screen it goes home. The end's *Home* leaves nothing to go back to. In the Android app Back from home puts the app in the background, and so does a
  Back the page is too busy to answer within a second; the page then leaves the screen as it was.
- **Light or dark** follows the device.

## Language

- The EU's 24 (ADR 0005), each named in its own language in the picker, in the EU's order. Until one is chosen it is the device's,
  matched by its language alone (en-GB is English, pt-BR Portuguese), and English where the device's isn't among them.
- A change shows once the language's words and country names are fetched, at once for one already used; it keeps after a reload and sets
  `<html lang>`. The player's language is fetched before the first screen, so the app never opens in another. Every language is kept
  offline.
- **A language that can't be fetched** (offline before it was kept, or a page left open over a release) leaves the words in the one
  shown: the picker goes back to that one, and a line under it says the language couldn't be switched and to check the internet and
  try again, until another is picked. The choice is kept, so the next start tries it again, as does picking it again. Only the last
  pick has the say: a fetch that ends after another pick, even of the same language, changes nothing.
- **A start without any language:** where neither the player's language nor English can be fetched (the network lost as the app starts, on
  a device that hasn't kept it), the app doesn't start, and says so (*A start that fails*, under the Android app).
- Numbers that need a plural take the language's own forms (Intl's rules, `i18n/plural.ts`).
- One function words a line for both the screen and the voice (`presentation/wording.ts`), so they say the same. It takes a country's sentence
  form ("the Netherlands"), with a capital where the name opens the sentence.

## Voice

- The device's own, a little slower than it would speak: the browser's, and in the Android app the phone's speech engine. It picks a voice of
  the language, those on the device first, then the best sounding where the phone rates them. One line at a time: a new one cuts the old.
- **Before the first tap** browsers refuse to speak (the Android app may). The newest line is kept and said at that tap, unless the tap has
  something to say itself. A game opened by its address, or loaded again to recover, meets its first question before any tap: while the
  question waits, the speaker in the question bar nudges with a ring, the look of what there is to press, until a tap lets it speak. A trip's ticket
  has no ring: pressing it turns its flags away.
- **No voice for the language:** nothing is said, never another language's voice; the settings say so under the language (and a screen reader
  hears it with the picker), and the text is on the screen as always. It speaks of the language the words are in, not of one still being
  fetched. A voice of the same language from another country counts (pt-BR for Portuguese).
- Leaving a game, or the app going out of sight, cuts what is being said and the sound playing; so do the end's buttons. Turning the voice off
  cuts what is being said, and nothing else.
- **A game** says its name as it is pressed at home, on every level, and its page opening doesn't cut it off. On easy the place picked and the first
  question are then said as one line, so that neither cuts the other off; elsewhere the game opens with the question.
- **A screen reader** reads the same words from a live region where the game's voice isn't heard, and only there: never both at once.
- **On Android** a line asked for while the speech engine starts is said once it has, the newest only; so is one asked for while it starts over,
  after another engine was chosen in the phone's settings. The voices are listed again each time the app is seen, so a language installed
  meanwhile speaks. A voice that needs the network is used only where the phone has none of its own for the
  language; without a network it says nothing.
- `infrastructure/speech/createSpeaker.ts` picks the speaker, `voices.ts` holds the pace and the choice of voice for both, and
  `HeldLine.ts` the line kept until a speaker can say it.

## Read aloud

- **A button with words on it is read when it is held**, for a child who can't read it yet: a finger for half a second (or the phone's own
  long press, where that is set shorter), a mouse's right click. A game says its name and then, in a short sentence or two, how it is played on the
  level it was last played at (`game-modes.md`, *What is said*); the card that starts it says "Play" and how it is played on the level marked. Everything else says the words on it: the levels, the parts of the world, the
  countries offered as answers, the question, a trip's ticket (its line, never a flag on it), the flags with names, a round end's buttons, and the settings' buttons and choices. Not
  a flag to choose, a country on the map, a blank shape or a card in pairs: what they are is the answer. Nor the languages, which are
  the device's own list, or a button with an icon alone.
- **A hold is never a press:** as the finger comes up nothing opens and nothing is answered, with the voice off too. A tap is as quick
  as ever. A finger that slides further than a tap may, a scroll or a second finger ends the hold. A mouse's left button presses
  however long it is down.
- **No menu of the phone's or the browser's** comes up on these buttons. Everywhere else the right click is the browser's, and so is a
  menu asked for by a key.
- **While it is read** a yellow speaker stands on the button's corner (the question's own gets a rim). It goes as the words end, at any press, at the next hold,
  with its screen, and as the app goes out of sight.
- **It takes its turn with the game's voice:** one line at a time, the newest. Holding a name while the question is said cuts the
  question, and a question that comes cuts the name. A press on the question says it again.
- **Silent** with the voice off, and where the language has no voice on the device itself: a reading is never sent to a voice that needs
  the network. In a browser that waits for the first tap, a hold before it is said as the finger comes up.
- No text tells of it, and nothing needs it: the game is played without.
- `v-readable` (`presentation/readAloud/readable.ts`) marks such a control and says what it says; `useReadAloud`, made once by `App.vue`,
  listens for the whole page and is the only one that decides when. Its `read(element)` reads the control at an element, for another way to ask.

## Sounds

- Four, short and soft (`docs/data-sources.md`): a right answer, a pair or a part colored right, one steel drum note; a wrong try, a quick, low
  flutter, never a falling tune of failure; a card turned; and the end of a game, whatever the score, four steel drum notes rising into applause.
- **Two switches,** in the settings: the voice's and the sounds' (turned on, the right answer's sound plays, to tell what they are). The
  settings store is the one place that hands both to `Aloud`: turning one off cuts only what belongs to it. Settings kept from when one
  switch turned off both take the sounds' from the voice's, so a game that was silent stays silent.
- **The sound button in a game** silences both with anything on, as its sign says. With all off it brings back what it silenced, also after a
  restart, or both where they were turned off in the settings (`toggleSound` in `packages/app/src/settings.ts`). The settings show both off
  meanwhile, and turning one on there turns on that one alone.
- **With the sounds off** the voice speaks at once, and says what a sound would have told (`heardOf` in `packages/app/src/spoken.ts`):
  "Well done!", and "Yes!", after the country's name where the question didn't say it ("Finland. Yes!"). A part colored right, or the right
  layout, says nothing then: it is only seen.
- **Sound, then words.** `Aloud` (`packages/app`) is the one way anything is heard: a new sound or line cuts what is playing, and words
  that follow a sound start on its tail, as it rings out. They don't wait for its end: a speech engine takes a moment to start, and a right
  answer moves on after a second and a half, which would cut the name off.
- `infrastructure/sound/WebAudioSounds.ts` fetches and decodes the app's own MP3s once, at the start, and plays them through Web Audio at a
  tap, with no delay: also offline and in the Android app. They are in the app's bundle: one under Vite's 4 KB limit, as the card's,
  inlined as a `data:` URL, which the CSP's `connect-src` allows, a larger one as a file of its own. It wakes the audio at each tap, which browsers start
  asleep. A sound that isn't loaded is skipped, and its words are said at once.

## What can be tapped

- **Flags** (2, 3, 4 or 6) fill the board in the rows and columns that make them largest, in three rows at most (four flags on an upright
  phone are two over two, not a column), on the same board as pairs and Color the flag's blank shapes (`components/game/TileBoard.vue`);
  three stand two over one, the third in the middle, where the board is a little wider than high. Where a country lit up on the map is the question, the map takes the top three
  fifths of the board and the flags the rest; on a phone held sideways and a wide screen they stand side by side. On a large board (a tablet's, a desk's; never a phone's, however tall) a flag stands on a card of 4:3, near a flag's own shape, and on a desk the names are larger. **Names**, a **typed
  answer** and **pairs** (6, 12 or 18 cards) are the other boards. Names stand one under the other, or two by two on a wide board
  where every one of them fits on its line in a column. On a phone held sideways all four are in sight; at a large system font, where
  they can't all be, they scroll by themselves, the question and the picture staying where they are. A flag to press lies on a white card. A flag that is the question, and
  the flag to copy in Color the flag, stand on their own as a raised piece in the flag's own shape, with a dark edge round it so a
  flag's own white and sky blue never melt into the sky; the flag being painted lies flat beside it, with a line round it. Where the picture stands beside the options, its top
  is the first option's, the room under the question the same over both.
- **Options beside a map** can't be tapped until it is drawn: its countries are on the screen as the question has them, not only
  downloaded. While they wait they fade as a disabled control does, after half a second, so a map that comes at once doesn't flicker them;
  with reduced motion they still wait the half second, then fade at once (the map's spinner waits the same way). If it can't come they
  stay off and faded, and the map says why, with *Try again* where another try may mend it; that try keeps them faded. A written answer
  doesn't wait.
- **The question bar** holds the speaker, the question and, where it is a clue, the flag, centered in it, and nothing else. The question
  has room for two lines on every screen, so the bar is as high for a short question as for a long one, and the board under it doesn't
  move from one question to the next. A trip may ask longer ones ("Flieg zurück: Niederlande!" takes four lines on a 320 px phone), and turns its
  ticket over in words of other lengths: its bar is as high from the start as the highest this trip can show takes, in the language and at the
  width it has (`steadyHeight.ts`), and a trip whose words are short keeps the lower bar. Every language's questions are worded to fit it as English's do on a 360 px phone: a short name in
  two lines, a long one in no more lines than English's longest. It is never cut short: a long country name breaks at a syllable ("Centralafri-kanska"), as on
  the pairs cards, and is said and read to a screen reader whole; a word wider than its room even so breaks inside the bar. At a large system font, where the bar is cramped for its own text (`--container-cramped-question` in styles.css, which no phone upright is at the
  normal font; a small phone held sideways is), the speaker, a finger's size, and the flag take the top row and the question the whole width
  under them; its other words break where the player's language hyphenates them (the page's `lang` is the game's language), and the
  bar grows for its lines.
- **The typed answer's field** ends a placeholder or a name too long for it in "…", never in a letter cut in half.
- **What a tap came to** ("That’s Norway.", "There’s no country with that name.", "Pick a color first.", "This part is red.") is said,
  and written for a moment in a small card over the round's progress, with the voice on or off. It hangs from the top of the progress's place, between the back button and the buttons at the row's end, and never covers a button; a reply of more lines grows down. On a phone held sideways, where the progress has little room beside the question, a long name grows back over the end of the question's card and wraps there. Over the keyboard, where the bar is the question alone, it stands just under the question, clear of the field written in. It stays
  2.5 seconds and fades (with reduced motion it just goes); the next reply replaces it at once, and a new question, a right answer or the
  round's end takes it away. It moves nothing and lets taps through. Its words wrap within that room, a long name at a syllable. A
  screen reader reads it from the live region, not from the card, its names whole.
  On a phone held sideways the question keeps to its smallest size, 22 px, so the board gets the room. At a large system font it, and the
  bar round it, grow with the font as far as the screen has the height for it (`--bar-rem` in styles.css), and never get smaller than at
  the normal font.
- An option is told apart without color: a wrong one lies flat in its place, in the page's paler blue, the gaps round it as even as the others, faded (a
  wrong name less than a flag, as it is still read), with a cross (a wrong flag shows its country's name on it), the right one has a thick edge and a check, the one pointed out has a thick edge and a hand. Nothing turns red. Wrong, right and found ones don't respond.
- A screen reader hears "Flag 2" until a flag has been answered, and "Card 2" for a card that is down: the page holds no name that gives the answer
  away. A map beside options is "a map that shows where Finland is" where the name is said anyway, else "a map with one country lit up".
- **Pairs** are laid out by the same rule: full rows, as many columns as keep the cards closest to square in the
  room there is, each card as large as its share and between a playing card's shape and a flag's (0.7 to 1.6 wide for 1 tall), never
  flatter. A layout whose cards are too small for the longest name the level can deal, on three lines at 16 px, is left out, so every round of a
  size has the same rows. On an upright phone 6 cards are 2 × 3, 12 are 3 × 4 and 18 are 3 × 6; on a phone held sideways 3 × 2, 6 × 2 and
  6 × 3; on a tablet held sideways 3 × 2, 4 × 3 and 6 × 3, and held upright as on a phone. A long name breaks between its words and at the
  places set for it in the country data ("Central-/afri-/kanska repu-/bliken"), never elsewhere, and only where the rest of the word
  doesn't fit its line: "Centralafrikanska / republiken" on a card wide enough. A country whose
  name takes more than three lines on a 360 px phone's card is never dealt on hard, in the language shown: Saint Vincent and the
  Grenadines in English, eight countries in Irish, none in Italian (`tooLongForACard` in each language's country data). A card down is the card purple in a lavender frame.

## The map

- Country shapes on a plain sea, drawn by MapLibre in a rounded card with a white border: cream land on a light blue sea, found
  countries green. No labels, fonts or requests to anyone else.
- **Zoom and pan:** where the answer is anywhere on the map, on every level, it can be pinched in and panned. It opens on the whole
  region, can't be zoomed out past that, and can't be panned further from the region than a tenth of its longer side, or than the map showed as it
  opened, whichever is further: a pinch near the region's edge stays where the fingers are. The world on hard stops at the world's edges.
  On easy it eases back to the whole region at each new question (`map: 'returns'`); on medium and hard the player's pan and zoom stay
  from one question to the next (`map: 'free'`), as on a continent's or the world's map that shows the country asked about. Only a small
  region's map answered by options stands still (`map: 'still'`). Two quick taps are two taps, not a zoom.
- **States:** an option is cream land, one lit up is yellow with a thin deep-gold edge, light and dark, drawn outside its coast so that small
  islands stay yellow, a wrong one is striped, a found one shows its flag, the one
  pointed out has a ring that beats. Land nobody asks about is a duller sand and doesn't respond. Where the map shows the question beside options to
  tap, it stripes the country of a wrong option, and the country lit up gets its flag once it is answered.
  Lit neighbors have a thin border between them.
- **A trip's map** (*Around the world*) has the traveler over all of this: a red dot with a white edge, in both themes, and while it
  flies a thin line along its arc, which fades as it lands. It stands in the middle of the country's main land (`middle` in the country data:
  where the land balances, or the nearest place to it with land around). The country's flag is planted over it, its foot clear of the dot and
  at least 30 px wide, or under it where it would hide more of a country to press, its middle or any other part (Slovenia, for a traveler in
  Italy). A country to press shows no flag. The flag of the country just pressed by mistake lies on top of the others, and stands over or under
  its country's middle where the dot and its flag would hide it there (Albania's, for a traveler in Kosovo).
  A flight that would leave the map's frame, its flags and its arc too, zooms the map out with it, just enough to hold it all.
  The map keeps 36 px to its edge round every country that may be pointed out, so that none's ring is cut off (Cyprus's on a phone held sideways).
- **A found country's flag** sits on the piece of land holding the country's middle and is sized by that land's area, so neighbors of a
  size get flags of a size: Norway's long coast and Svalbard don't make its flag larger than Sweden's. It is 60 % of that land's side,
  never narrower than 18 px nor wider than 60, and narrower where it would come within 8 px of the middle of another country drawn
  large enough to see (Greece's by Albania, Ukraine's by Moldova), so that country stays in sight. A country too small to see doesn't
  narrow it: Italy's flag on a map of Europe is as large as its land says, San Marino and Vatican City aside. On a small region's map as
  it opens, no flag covers another country's middle. At 18 px it may still cover a neighbor's middle on a continent's map; the player
  zooms in. A flag keeps its size all round. Every found country keeps its flag; where two overlap, the smaller country's
  lies on top. A tap on a flag means the land under it.
- **One world:** it doesn't repeat sideways, and can't be panned past its edges. Oceania is drawn whole across 180°.
- A country pointed out that is off the screen is panned to.
- The shapes and MapLibre are large, so they load with the first map (`loadShapes` in the country catalog, ADR 0007). If they can't, if the
  map breaks before it is drawn (MapLibre's worker didn't load), or if it hasn't come in 20 seconds, a line says "Couldn’t show the map.",
  with *Try again*. The 20 seconds count only while the app is in sight: a hidden page draws nothing, and a try gets its full time again
  when the app is seen again. A download that stalled goes on, and the next try waits for it. Some browsers keep a failed download as
  failed for as long as the page is open, so after a second failure *Try again* loads the page again, if the site answers; offline it
  tries again as it is. The address keeps the game and its region, but the round starts over. The tries, their time and the count of
  failures are `map/mapLoading.ts`; `QuizMap` downloads and builds the map and tells the try what happened.
- **Loading the page again** to recover goes through one owner, `infrastructure/browserPage.ts` (`Page` in the services): it asks the site
  for the page past every cache first, and reloads only if it answers within 5 seconds, never swapping the game for the browser's error
  page, nor leaving the spinner up on a connection that takes the request and never answers. The Android app serves its pages from its
  own assets, so there the site always answers.
- A page opened before a release may ask for code the release has replaced (Vite's `vite:preloadError`). If the site now serves
  another build, the page loads itself again and comes up as it (`infrastructure/missingChunks.ts`): once for each build, and at most
  twice a tab, so it never reloads in a loop. Offline, or where the site still serves this build, nothing reloads and the map says so,
  with *Try again*. The Android app ships every chunk with it, so there none goes missing.
- The map is drawn (`drawn`) when MapLibre has settled after the looks were set (its first `idle`). The board (`map/board.ts`) tells
  `QuizMap` so, or that it failed (MapLibre's `error` before then). Once it is drawn the map stays: an error after that (a tile or an
  image MapLibre couldn't place) is only written to the console.
- **Tiny countries** are drawn as their shapes, however small: a dot wouldn't say which country it is. The player zooms in to see one.
  What shows on one at any zoom: its flag when found, the beating ring when it is pointed out, and an amber ring while it is lit up and
  drawn smaller than 16 px; that ring fades out as it grows to its own size.
- **A tap** means the country under the finger, else the nearest open one within 28 px, so a tap on the sea beside Malta counts for Malta
  however small it is drawn. On the land of a country that can't be picked, a large neighbor counts only within 8 px of the border, a small
  one further out. A country drawn smaller than 56 px goes first within 28 px of its middle, on the sea or on the land round it where
  that land's side is drawn at least 112 px long: Vatican City before Italy on a map of Italy, Lesotho before South Africa once zoomed in
  on it; on a continent's map the land round it counts, and the player zooms in.
- **A finger that slides** up to 24 px still taps where it came down; past that it pans. A second finger makes it a pinch, not a tap.
- **Without WebGL 2** (MapLibre's `GPUInitializationError`: it couldn't create a WebGL 2 context) a line says that the map can't be drawn, with no *Try again*. Any other
  failure to build the map offers one.
- In the e2e build (`VITE_TEST_HOOKS=true`) `window.flagsMap.positionOf(code)`, there once the map is drawn, tells where a country is on the screen,
  and `window.flagsSeed`, set before the app starts, makes every round the same. A build for players that holds either fails.

## What is sent

- Everything comes from the site itself: `public/_headers` blocks the rest, and turns off the microphone, the camera and the location. The dev
  and preview servers send the same headers as Cloudflare (`vite.siteHeaders.ts`): those of every rule that matches a file, a header two
  rules set joined with a comma. A rule they would read otherwise (a splat inside a path, a placeholder, a removal) fails there.
  `test/egressPolicy.test.ts` fails when the policy reaches past the site, sends a referrer or reports, or stops denying those three.
- The page is sent with `no-transform`, so that Cloudflare adds no script of its own to it. The Worker sends the same headers with what it
  answers: under `/api`, and for an address no file has. That opens the app, but a file's address (one with an extension) is a 404 that
  isn't kept, so that the page is never taken for a file of another release. A release checks the live site: the page is the build's byte for byte, and no header has a browser report anywhere
  (`scripts/release/README.md`).
- The offline copy asks the site for nothing but the game's own files and, as the app comes back in sight, its worker.
- Settings stay on the device, the player's part of the world and the device's language with them.

## A shared link and a search engine

- **A shared link** to <https://flagmingo.app> shows its preview: the flamingo on its globe, a summer sky shining from behind it,
  "Flagmingo" large over it in the app's black face and navy, "A map and flag quiz for kids" under it, and six flags at their true
  proportions at the sides, each a raised piece of its own shape, as the question's flag is in the game (`public/og.jpg`, 1200 × 630,
  made by `brand/link-preview.sh`). Its earlier address, `/og.png`, leads to it (`public/_redirects`), for links already shared. An app that
  cuts it to the square in its middle keeps the name, the line and the bird. With it come the title "Flagmingo: a map and flag quiz for
  kids" and a line saying what the game is: find countries and learn their flags in 24 languages, the easy level by ear and pictures, free,
  no ads, no account.
- **A search engine** reads the same description, the page's one address (`canonical`), and its structured data (schema.org, one JSON-LD
  block): the site, and the game as a free web game for children in the game's languages. It says nothing the game doesn't have: no
  rating, no reviews, no store, no profiles elsewhere, nobody's name. `robots.txt` lets it read the page, and its sitemap names that one
  page.
- All of it is in English: the site has one page at one address, and the language is the player's setting. The texts and the address
  are in `vite.site.ts`, whose plugin writes them into the built page and writes robots.txt and the sitemap; the languages come from the
  game's own list, so they can't drift. The page asks schema.org for nothing: the data is only read by whoever reads the page. The
  offline copy keeps none of these files, which the game never asks for, and nor does the Android app: Capacitor's copy and sync hooks
  take them out of its copy of the build (`scripts/appFiles.ts`), and fail when they can't.

## Installed from the browser

- The web app installs as an app of its own (`public/manifest.webmanifest`): from the browser's menu, or its offer to install. It opens in
  a window of its own, without the browser's bars.
- **Offline:** once the page has been opened, a service worker keeps the whole build: the page, the code, MapLibre and its worker, the
  country shapes, every flag, the sounds and the fonts. From then on the app starts and plays every game with no network,
  installed or in a tab. It downloads the build whole or keeps none of it, so it never plays from a copy with a part missing.
  The page has to be that build's too: while a release spreads, a place that doesn't have it yet still answers with the page before it. A
  page that loads a file the build doesn't have, or none, fails the download; the copy in use stays, and the browser tries again later.
  It answers the app's addresses with the page, and leaves a file it doesn't keep to the site: `/og.jpg` opened by itself is the picture.
- **A new release** downloads quietly while the app is open, whole, beside the copy in use, which goes on serving the page until the
  new one takes over: never a mix of the two. It takes over the next time the app is opened, or as the app goes out of sight with no game
  open, and the page reloads into it at the screen it was on. It never takes over during a game, which a reload would start over, nor
  before the player's eyes. The game is the screen shown, whatever the address says: a list of places that starts a game at once counts.
  Each time the app comes back in sight it asks the site whether there is a new release; the browser also checks as the app opens.
- The worker is `/sw.js`, built on its own from `infrastructure/offline/` by `vite.offline.ts` as one script that imports nothing, with the
  build's file list and version written into it. The version changes with any file or with the worker's own code. The page and the
  worker share only `offlineProtocol.ts`: the worker's name and the take-over message. The page and the worker are asked of the site each
  time (`public/_headers`); the hashed files under `/assets` never change under their name. When a newer version may take over is
  `mayTakeOver` in `presentation/appUpdate.ts`, from the `Screen` App.vue shows, which only `screenOf`
  (`presentation/screenShown.ts`) makes: an address alone does not compile there.
- **Where there is none:** the dev server (`vite`) registers no worker, so it always serves the files as they are, and the e2e suite blocks
  workers, which would serve what a test routes, all but `e2e/offline.spec.ts`, which plays a round offline against the build. The
  Android app has none either: it is served from its own files.

## The Android app

- The same web app in a Capacitor shell (`apps/web/android`), with everything it draws inside: it plays with no network, and doesn't use the
  Worker. How to build it: skill `flags-android`.
- It asks for no permissions, not even the internet: `test/egressPolicy.test.ts` pins the manifests, and the batch merge reads the
  built app's merged manifests, where a library could add one (`scripts/coord/androidGate.ts`). Only the phone's speech engine, an app
  of its own, may use the network, for a voice that isn't on the phone.
- Android's cloud backup is off: it would send the settings and the flags found to Google. A move to a new phone, by cable or phone to
  phone, carries them along on Android 12 and later, where Android allows it and some makers don't let an app refuse it. The WebView reports
  no usage figures and checks no addresses with Google.
- The page is drawn under the system bars and keeps clear of them, the cutout and the gesture area, as `styles.css` pads for.
- The screen stays on while the app is open, as in a game, and sleeps as usual once the app leaves the foreground (Home, another app).
- The app's id, `app.flagmingo`, and its name, Flagmingo, are in `apps/web/capacitor.config.ts` alone; the id can't change after a store
  release. Its version is `apps/web/package.json`'s; the build number a phone updates by is `versionCode` in `android/app/build.gradle`.
- **The icon** is the laughing flamingo in front of a globe with a map pin, on sky blue: an adaptive icon, with a monochrome layer for
  themed icons (the head and cap on the globe's horizon), and a square and a round one before Android 8. The installed web app has the
  same icon; a browser's tab shows the head and cap alone. **The splash screen** shows the whole bird on the same sky, in light and dark. Both are made by `apps/web/brand/build.sh`.
- **The start:** Android's splash is the only picture a start shows (the launch art is for the store's
  graphics and the link preview). It goes at the app's first frame, which is the page's color, light or dark, until the page draws: the WebView is set to it
  (`MainActivity.kt`), as the window behind it is (`styles.xml`), so nothing flashes white or the other theme's color between the splash
  and home. Where an old WebView (before 140) can't draw under the system bars, the bars show the window, the night page's in dark mode.
  In the browser the page is its color from the first paint (the style sheet is in `index.html`'s head) until home is drawn. A page
  whose script never loads (no network on a first visit, a blocked script) stays that empty color until it is loaded again.
- **A start that fails** (no language came, or an error in making the app or in its first screen) with nothing drawn shows a white card on
  the sky, a night one in dark mode: "Couldn’t start the game.", in English unless the player's language was already showing, and
  *Try again*, which loads the page again once the site answers. While it asks, the button is dimmed and a spinner turns after half a
  second; where the site doesn't answer, the message comes again. Where a screen was drawn all the same, it stays.

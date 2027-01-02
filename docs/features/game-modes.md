# Game modes

The design and its reasons: `docs/adr/0002-game-modes-in-three-levels.md`. The rules are in `packages/domain`, the sessions that play them in
`packages/app`.

A mode is a definition per level, a row of the table in `packages/domain/src/modes.ts`: what is asked, how it is answered, how many options
and questions, which countries and regions suit it. Screens, sessions and rules ask the definition, never which mode it is.

## What a player meets

| Mode | Easy | Medium | Hard |
| --- | --- | --- | --- |
| Find the flag (`find-flag`) | Hears a name, taps its flag among 2–4 | Among 6, of a continent or the world | Among 6 that look alike |
| Name the flag (`name-flag`) | – | Sees a flag, picks its name of 4 | Writes the name |
| Which flag? (`which-flag`) | Hears a name and sees that country lit up on a map of a small region, taps its flag among 2–4 under it. Unlike Find the flag, it shows where the country is | – | – |
| Find on the map (`map-find`) | Hears a name and sees its flag, taps the country among all of a small region | Of a continent | Sees the flag alone; the world or a continent |
| Name the country (`name-country`) | – | Sees a country lit up, picks its name of 4 | Writes the name |
| Pairs (`pairs`) | 3 pairs of flags | 6 pairs of flags | 9 pairs: a flag and its country's name (never one too long for a card in the language shown: Saint Vincent and the Grenadines in English) |
| Learn the flags (`explore`) | Taps a flag, hears its name; nothing is asked | the same | the same |
| Color the flag (`paint`) | Colors 5 flags of up to 3 parts, the real flag beside it to copy; the colors are the flag's and 2 others | 10 flags of up to 5 parts, from memory, all 7 colors | The same, after picking the flag's shape among 3 |
| Around the world (`travel`) | Hears a name and sees its flag, flies a red dot there among 2–4 lit up (the first alone): 5 new countries, and back to 3 of them | Sees a flag, flies to its country among 4–6 lit up on a continent: 6 new ones, and back to 4 by name alone | Looks at a ticket of flags, turns it over and flies it in order from memory: three tickets of 3 flags; the world or a continent |

## A round of questions

- **Length:** 5 questions on easy, 10 on medium and hard; in `map-find` every country of the region. A region with fewer countries gives a
  shorter round.
- **Countries:** easy asks about the best-known ones (tier 1), medium about tiers 1 and 2, hard about all. Where a region has too few of
  them, the next best known fill the round. The player's home region is best known to them: its countries are tier 1 in every mode
  (ADR 0003), so a child in Sweden meets Norway on easy and a child in Canada meets Cuba. `map-find` asks about all of its region.
- **Easy's countries grow with the child.** Once each of a region's best-known ones has been found at least once, in any game, two more
  join them, and the next two when those have been found: tier 2 before tier 3, and in a tier the largest first, which a child finds and
  remembers more easily (`joins` in `modes.ts`, `withJoined` in `pool.ts`; the order is the country data's `rank`, the same for everyone). A new one comes in the next game, so a game of 5 has two at the most that are new and at least three that aren't. Europe's 15
  become all 46 over about 19 games, and the world's 32 all 197 over about 90. Where the best known are fewer than a game's length, the next
  best known that fill it are always the same too. In questions, those that joined count as found by the answer to an easy question only: a pair
  matched, or a big sister's round on hard, says little of what this child knows. In pairs and coloring in, which take no knowing whose flag
  it is, found in any game is enough. What was found before this was built counts for the best known, so such a child gets two new ones at
  once and not all. Medium and hard keep to their tiers, and `map-find` asks about all of its region anyway.
- **Every country has its turn** (`asked` in `packages/domain/src/pool.ts`). In every game that chooses some countries (questions, pairs,
  coloring in, trips) those never met come first, then those met longest ago, and one from the last game only where there are too few others. So a
  part of the world is gone through before it repeats: Europe's best known in 3 games on easy, all that medium and hard ask about in 5,
  the world's in 7, 13 and 20, or a few more where missed ones come again. Once all have been met, a country may fall back in that order by chance, by less than a game's
  length, so the same ones don't come together for ever. No country waits more than about a game longer than the rest.
- **Wrong options** never have a flag like the answer's on easy and medium: rather one option fewer. On hard they are its lookalikes first.
  Two flags the eye can't tell apart (Romania and Chad, Indonesia and Monaco) are never offered together, in any mode.
  In `which-flag`, where a small region's flags may all look alike (the Nordics' crosses), they are the region's least like the answer's:
  those apart from it first, then its lookalikes, the least like it first. In `name-country`, where flags don't tell the options apart,
  they are any.
- **A wrong answer** names what was tapped or written, and that option is inactive for the rest of the
  question. Two wrong tries point out the right one; tapping it goes on.
- **A flag's twin isn't wrong.** Where the flag is all there is to go by (hard), Chad for Romania's flag spends no try and has no sound: the voice says that its
  flag looks the same, and the question stays open.
- **A right answer** stays on the screen for a second and a half, then the next question comes by itself, or at a tap anywhere on the board. A
  tap in the first 0.6 seconds does nothing, so a double tap is one answer. Where a tap goes on, a second one within
  0.35 seconds (`DOUBLE_TAP_MS`) is no answer to the question that has just come. The same holds in every game.
- **A country comes once a game,** in every mode and at every level. One that was missed is asked about again in a later game (*What is kept*),
  not in this one. Two whose flags the eye can't tell apart (Romania and Chad) don't share a game of 5 or 10 questions either, unless the
  region has too few others: the one missed before goes first, then the one whose turn it is. `map-find` asks about both.
- **The progress** at the top has a segment for each question (pair, flag to color), or one bar where they are more than 16. Each answered
  question fills one, missed first or not, as soon as it is answered: the last is full before the end shows.
- **On the map** a country that was asked about keeps its flag and is inactive, missed first or not.
- **The map can be pinched in** wherever the answer is anywhere on it, on every level: it opens on the whole region and stays near it.
  On easy it goes back to the whole region at each new question; on medium and hard it stays where the player left it. Only a small
  region's map answered by options stands still. How it is drawn and tapped: `app-shell.md`.
- **Easy grows:** 2 options to start, one more after three questions in a row right at the first try, up to 4; one fewer after two in a row
  that weren't. The next round of that mode starts with as many.
- **The end** shows the flags found, those missed first too. Medium and hard also say how many were right at the first try; a round without any
  says nothing of it.
- **Out of sight** (another app, a locked screen) a game rests: the voice stops and the next question waits. What was found is saved then, and
  when the game is left.

## Writing a name

- Case, accents, hyphens, apostrophes, spaces and a leading "the" don't matter, and å, ä and ö may be written a and o. Other names in use
  count too ("Holland").
- A slip is a letter missing, added, changed or swapped with the next. Names of 5 letters or more forgive one, of 9 or more two.
- Another country's name is never right, and neither is a misspelling as near to another country as to the right one ("Nigera").
- After two wrong tries the name is shown. The player writes it, or taps it to go on.
- Writing the same wrong answer again doesn't count as another try.
- A name that is no country's is shown back under the field ("Not “Xyzzy”") until another answer is judged. Neither text with no letters
  nor the same name again changes it, and a press on the question keeps it.

## Pairs

- Two cards are turned at a time. A pair stays up; two unlike cards turn back after a second and a half, or as soon as a third is tapped.
- Flags that look alike are never in the same game, unless the region has no others.
- Medium and hard count turns. Easy doesn't.

## Coloring in

- **A round** is flags from the whole world, 5 on easy and 10 on medium and hard, the best-known countries first, the player's home region's among them. There is no choice of
  where: the game's page has one card, *Play*, on every level. The flags are those of `packages/countries/src/paintable.ts`: stripes, a Nordic
  cross or a disc, with no emblem a child would have to draw.
- **The flag** is an outline at its true proportions, its parts hatched while blank, so a blank part never looks
  white, or navy in dark mode, where the lines are stronger.
- **A color is picked**, then a part tapped. The voice names each color as it is picked, on every level. A part takes only its own
  color, with the right answer's notes. Another color shows the part's own for a second and a half, with the pointing badge on it (it reads on any color, in
  either theme), and the voice says "This part is red."; then it is blank again. Nothing is lost, and a part colored meanwhile stays. A
  part tapped before a color is picked asks for one, and the colors nudge until one is.
- **A tap** within 28 pixels of a blank part of the picked color colors that part, the nearest first, so a thin bar is as easy to hit
  as a wide one. Elsewhere a tap goes to the part under the finger. A flag whose parts a finger can't reach this way on the smallest
  board isn't in the game: on a phone held upright, 360 px wide, the board is 320 by 200 pixels (`SMALLEST_BOARD` in
  `packages/domain/src/flagDesign.ts`), and a change to the screen's layout that draws it smaller changes that too.
- **Where there is little room** (a large system font, a small phone held sideways) the flag to color is never smaller than a finger can
  color, whatever else is on the screen: each flag has a least height of its own (`leastHeightOf`, 60 pixels for two stripes, about 100
  for three). The question grows with the font only as far as the screen has the height for it (`--bar-rem` in `docs/ui.md`); then the
  gaps between the colors and, on easy, the flag to copy give way; last, the flag and the colors scroll under the question.
- **The colors** to pick from on easy are the flag's, in its own shades, and two others. On medium and hard they are the same 7 swatches
  for every flag, as a flag's own shade there would tell the answer. A part shows the flag's own shade as soon as it is colored, and for
  the moment it is shown after a slip: Luxembourg's blue turns light on the flag, blending from the swatch's shade in under half a second
  (at once where the device asks for less motion). A finished flag pops.
- **A very dark blue is called "dark blue"** wherever a part's own color is told (the slip's words, the part's label for a screen reader): a
  child who sees Thailand's middle stripe takes it for purple. The shade decides, not a list (`nameOfColor` in
  `packages/domain/src/flagDesign.ts`): today Mauritius, Norway and Thailand. Easy's swatch is in the flag's shade and is called dark blue
  too; on medium and hard the blue swatch is the same for every flag and is "blue", so its name tells nothing. It is the only blue there, so
  "This part is dark blue." still says which to pick.
- **Easy** shows the real flag beside the outline. **Hard** first shows the flag's shape among 3 blank outlines (stripes across, stripes
  up and down, a cross, a circle), each in the flag's proportions, laid out as flags to choose from are; a wrong one is named by its
  shape and stops responding, the right one is cheered with the right answer's notes for a moment before the coloring starts.
- **A finished flag** is named, and the next comes after a second and a half. The end shows the flags colored; medium and hard also say
  how many were colored with nothing wrong.
- **On a phone held sideways** the colors stand beside the flag, three to a row; on easy, where they are fewer and two flags need the
  width, two to a row.

## Around the world

Why it is as it is: ADR 0002, *Around the world*. The rules are in `packages/domain/src/travel.ts`.

- **The start** is the player's own country, where the device tells one of the home region; else one of the home region's best known.
  A trip on a continent the home region isn't in starts at one of the best known there. Until the first landing only the dot is there: the
  country looks like those round it, shows no flag, and does nothing when pressed.
- **A flight** takes a second, whatever the distance, on an arc with a thin line behind it. A press on the map lands it, but not
  within 0.35 seconds of the press that started it. With reduced motion the dot moves at once.
  All of it is in view: where the start, the arc, the landing or a flag at either end would be outside the map, or at its very edge, the map
  zooms out with the flight, just enough, and is there before the dot lands. Else it stands still. It never zooms in.
- **A landing** shows the country's flag and name for 1.2 seconds, or until a press. It fills a circle of the progress row. These times are in `packages/app/src/tripTimes.ts`.
  Both flags, the bar's and the map's, come with the landing and not after it: they are loaded, and laid out on the map unseen, while the dot flies.
- **The map** on easy shows where the traveler is and every country to press. It moves there in 0.6 seconds while the next one is asked
  for, and not at all where they are in view already, and large enough. Medium's shows its continent. On hard the player's pan and zoom
  stay from one question to the next, or where a flight has zoomed out to.
- **While a country is asked for** no flag is on any that can be pressed, and one the trip has been to looks like the rest. Flags are on the
  one where the dot has landed and on those pressed wrong, until the next ask.
- **A wrong country** isn't flown to. It is named, shows its flag and stops responding for that ask. After two the right one is pointed out;
  after one, where no more than two are left. The stop isn't right at the first try, and the country comes again in a later game.
  On hard a twin of the flag wanted (Monaco for Indonesia) does nothing; medium never lights one up.
- **Easy** is flown on the whole world, its start in the middle, with no choice of place: eight stops, new, new, back, new, new, back, new,
  back. The first country has the map to itself, ringed where it is drawn small. Pressed without a choice, it is met and collected, but
  clears no miss and doesn't count as found on easy; so it is none that the next ones wait for to join, nor one missed before, where there is another. A later new one is lit up beside ones the
  trip has been to; one to go back to, beside others it has been to and at most one it hasn't. Two are lit up at first, then 3 and 4 by the other
  easy games' rule. Never the one where the dot stands. They are at least 56 pixels apart on the map as large as it is,
  so a low one, on a phone held sideways, lights up fewer now and then: two at the least.
  A large one comes no closer than zoom 4.25 (`fitTrip` in `plane.ts`), which the countries lit up go by too.
- **Further each time:** easy's countries are those every easy game has, which grow as the child finds them (*A round of questions*); of those a trip goes
  to the 8 nearest the start, 4 more for each easy trip flown to its last stop, and always as far as one that the next wait for to join. One of
  those is always among its stops, so a trip has something new until all the world is found: about 90 trips, if nothing else is played.
- **Every country has its turn** on a trip too, on every level: those never met come first. Medium's trips have gone to all of Europe it asks about, and
  hard's as well, before one comes back to a country.
- **Medium** is flown on a continent, ten stops or as many as it has: three new, then back and new by turns. One is gone back to once, two
  stops after it was first reached at the soonest, a missed one first. Of the 4–6 lit up half are visited and half new, as far as there are.
  They are 56 pixels apart on the map as large as it is, except in North America, where they are at least 36. On a phone held sideways they are
  mostly 5 or 6, and 4 on the lowest, where those may be nearer. A phone turned mid-trip, on easy too, keeps the countries of the ask it is at; the next are chosen for the map as it then is.
- **Hard** has three tickets of 3 flags each, on the world or a continent, nine different countries where it has them. The ticket is where the question is
  elsewhere. Its flags are up until "Fly!" is pressed; then they turn over, to numbers, the next one framed. Each place shows its
  flag again as it is reached. Every country can be pressed and none is lit up. No flag ahead shows by itself: the next place shows its
  flag only once the right country is pointed out on the map, until the landing there. A press
  on the ticket turns it up and over again: the stop being flown isn't right at the first try then, the rest can be. No ticket
  has twins.
- **The end** comes after the landing at the last stop, and shows the flags of the trip. Medium and hard also say how many were right at the first try.

## What is said

The screen shows the lines, and what is heard comes from the same place (`packages/app/src/spoken.ts`): a short sound, then the voice on
its tail. Where a sound says it already ("yes", "well done"), the voice leaves the word out and says only what teaches: a country's name.
With the voice off, the lines are only shown, and the sounds still play. With the sound effects off, the voice starts at once and says "yes" and
"well done" itself. Each has its switch in the settings; the button in a game silences both.

- **A question:** "find" and the name where the name is a clue, else "which country is this". A press on the question says it again.
  Where the flag is asked about on the map it is "where is this country". Where the map already shows where the named country is, its
  flag is asked for: "Which flag does Finland have?".
- **As a game is picked** at home: its name, whatever its level. As it opens: the question, on easy after the place, where one was picked. So
  the game is named once. Playing again starts with the question.
- **A game's tile, held** (`app-shell.md`, *Read aloud*), says the game's name and a short sentence or two on how it is played, on the level it was last played at:
  "Find the flag. Listen for the country, and tap its flag." Levels played alike share the words (`HOW_TO_PLAY` in
  `presentation/wording.ts`, where a game without one doesn't compile). The card that starts a game says "Play." and the same sentence, for the level marked on its page.
- **A right answer:** one soft steel drum note, and the screen says "Yes!" and the name. The voice says the name where the question didn't:
  where a flag or a place was asked about, or the name was written.
- **A wrong answer** has a quick, soft flutter with no tune. The voice then says whose it was ("That's Norway."), in full: a name alone could be heard as a yes.
- **At the end,** whatever the score: four steel drum notes rising into soft applause for "well done", which the screen shows, and on easy the voice asks "play again?" over the fading clapping.
- **The name is never said while it is the answer**, also not when the answer is being pointed out: then it is only shown.
- **In coloring in** the country is named at once ("Can you color Estonia's flag?"): the colors are the answer, so a blank part is named
  by its number only. A color is named as it is picked. A part colored right and the right shape on hard get the right answer's note
  and no words; a flag colored in full gets the note too, and the screen says "Yes! That's Estonia's flag."; a press on the question then plays the note again. A part tapped with another
  color gets the wrong answer's flutter, as a wrong shape does, and the voice says which color it is. The end sounds as in every game.
- **In pairs** a card turns with a soft slide, and a flag turned is named, except on hard, where the name is the card to find. A pair found
  gets the right answer's note and its name. The line goes when the cards are turned back: what lies under them is secret again. A press
  on the bar says the last line again, with its sound. While nothing has been said, the bar shows the game's spoken sentence ("Find the pairs."), and a
  press says it.

- **On a trip** easy says "Fly to Iceland!" and "Fly back to Iceland!", with the country's flag beside it.
  Medium says "Fly to this country!" beside a flag and "Fly back to Iceland!" with none. Hard says "Remember the order!" while the
  ticket is up and "Where do we fly now?" once it is turned, with the sound of a card. A landing has the right answer's note and the
  country's name, on every level: now the child is there. A wrong country sounds and is named as in every game.
  What the bar shows and what the voice and a screen reader say may differ here: Swedish shows "Till Island!" and says "Flyg till Island!". In
  16 languages the words for flying would give many questions a third line beside the flag, and the bar would grow and move the map. The shorter
  line is shown, and the full one is heard: when the question opens, is pressed, or is held (`heard` in the language's `spoken.json`).

## What is kept

On the device only (`settings.v1` and `progress.v1`), and nothing in it says when or how often a child plays.

- **Settings:** language (the device's, or one of the EU's 24), voice, sound effects, part of the world, and the level each game was last played at. A device in any other language gets English.
- **Progress:** how many rounds each country was found in, whether it was missed since it was last right at the first try, and how many
  options each easy mode had come to, and how many easy trips were flown to their last stop. A round left half-way counts as far as it came, a trip as far
  as its stops.
- **When a country was last met** is kept as the number of the round, never a date. Met is asked about, right or wrong, in any mode that
  chooses its countries, a pair matched and a flag colored included: its flag was seen and its name heard. `map-find` asks about the whole
  region and chooses nothing, so it leaves this as it was: one game of it would put every country level, and the turns would start over.
  Progress from before this was kept stays whole. Its countries count as met before all others: those never met still go first.
- **Whether a country was found as the answer to an easy question** is kept for easy's growing (*A round of questions*).
- **Missed countries come again in a later game:** up to a third of a round's questions are countries missed in earlier
  rounds, the latest first. The first play has none, and neither has pairs or coloring in, which ask no question.

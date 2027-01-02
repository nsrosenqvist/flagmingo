# 0002 · Game modes in three levels, the first for a child who can't read yet

Status: accepted by the owner, 2026-12-19, except "Chosen without the owner", which they may change.

## Context

The first player is four, loves countries and flags, and doesn't read. Typing, reading four names and panning a map are out of reach, so
the owner asked for modes that pick from a couple of options, tapping the map in small regions, found countries that become inactive, the
device's own voice, and a language setting that doesn't just follow the device. They also want a variety by difficulty: the game
must not be held to what a four-year-old can do.

## Decision

### Levels

A **level** is the player's choice for one game, made on the game's own page and kept on the device for that game (amended 2027-01-02; it
was one choice for the whole app, on the home screen). It changes what the mode asks of them:

- **Easy:** by ear and pictures alone. Few options, well-known countries, small regions, a map that opens on the whole region. No score.
- **Medium:** for a child who reads. Names to pick from, more options, whole continents.
- **Hard:** lookalike flags, typing, the whole world, every country.

### Modes

| Mode | Asked | Easy | Medium | Hard |
| --- | --- | --- | --- | --- |
| `find-flag` | The country's name | 2–4 flags, well-known countries | 6 flags, a continent or the world | 6 flags that look alike, every country |
| `name-flag` | A flag | – | Pick the name, of 4 | Type the name |
| `which-flag` | The country's name, and the country lit up on the map | Pick its flag, of 2–4 | – | – |
| `map-find` | Easy and medium: name and flag. Hard: the flag alone | Tap it; a small region | Tap it; a continent | Tap it; the world or a continent |
| `name-country` | A country lit up on the map | – | Pick the name, of 4 | Type the name |
| `pairs` | Cards face down | 3 pairs of flags | 6 pairs of flags | 9 pairs, a flag and its country's name |
| `explore` | Nothing | Tap a flag, hear its name | the same | the same |
| `paint` | A country's flag, blank | Color 5 simple flags, the real one beside it; its colors and 2 others | Color 10 from memory, all colors | First pick the flag's shape among 3, then color |
| `travel` (*Around the world*) | Where to fly next. Easy: name and flag. Medium: the flag of a new country, the name of one to go back to. Hard: a ticket of three flags, turned over | Fly to one of 2–4 lit up: 5 new ones, and back to 3 of them | One of 4–6 lit up on a continent: 6 new ones, and back to 4 | Fly three tickets of 3 flags in order, from memory; nothing is lit up |

A mode is a definition per level (what is asked, how it is answered, how many options, which countries), run by one shared round. A level
a mode doesn't have is simply not offered, nor is one with the very rules of an easier one (`levelsOf`), so a mode played one way alone has
no level to choose.

`paint` (December 2026) is the sixth tile. Its answer is the colors, not the name, so the country is said at once, even on hard. A wrong
color is a part showing its own color for a moment, as a wrong answer elsewhere names what was tapped. Its flags are only those a child can
color in parts (stripes, a Nordic cross, a disc), described in the country data and checked against the real flags' drawings, and it plays
on the whole world only. What was tapped is said: a color is named as it is picked, on every level. A part colored right, the right shape on
hard and a flag colored in full play the `right` sound, with no words: the question already named the flag. A very dark blue is called
"dark blue" (January 2027), as a child took Thailand's for purple. Turned down: a purple swatch (the flag's sources call the stripe blue, and
only Thailand would use it) and a bluer stripe (not the official shade). Later: capitals, a clock by
choice. (A journey through bordering countries was on this list; *Around the world* flies instead.)

### In every mode

- **Everything is heard:** the question, what was tapped and the answer. A press on the question says it again. Where the question
  is a flag or a lit-up country, its name is the answer, so the voice asks "Which country is this?" and says no name until it is answered.
- **Sounds say "yes" and "well done"** (amended 2026-12-23, at the owner's ask: the voice was too much). A right answer, a pair found, a
  part colored right, a card turned and the end of a game play a short, soft sound, and the voice then says only what teaches: the country's
  name, where the question didn't say it. "Yes!" and "Well done!" stay on the screen. A mistake had no sound until 2026-12-25 (*Changed*),
  and "That's Norway." is said in full. Easy stays playable by ear: the questions and names are spoken, and the sounds carry right and done.
  The sounds followed the voice's one switch until 2026-12-25 (*Changed*). They are CC0 sounds bundled with the app, played through Web
  Audio (`docs/data-sources.md`).
- **The voice is the device's**: `speechSynthesis` in a browser, Android's `TextToSpeech` in the app, in a voice
  of the game's language, the device's own voices first. Without a voice for the language nothing is said: an English voice reading
  Swedish helps nobody. The game never listens: no microphone, no recordings.
- **Answered means inactive.** A wrong option stops responding and fades for that question. In `map-find` a found country keeps its
  flag and stops responding for the rest of the round, so the map gets easier as it fills.
- **A wrong answer teaches.** What was tapped is named ("That’s Norway."). After two wrong tries the right one is pointed out, and
  tapping it goes on. A question missed came back once before the round ended, on medium and hard; since 2026-12-25 it comes back in a
  later game instead (*Changed*).
- **Rounds are short:** 5 questions on easy, 10 on the others, or the region's countries in `map-find`. The end shows the flags that
  were found; medium and hard also say how many were right at the first try. No lives, no timer.
- **Easy grows with the child:** 2 options to start, one more after three questions in a row right at the first try, up to 4; one fewer
  after two in a row that weren't.
- **Typing is forgiving:** case, accents, hyphens and a leading "the" don't matter, and a small misspelling of a long name counts.
- **Wording avoids inflected names**, so a name per locale is enough: "Can you find Sweden?", "That’s Norway." The country data holds the
  form used in a sentence where it differs ("the Netherlands"), and where a long word may break on a narrow card
  ("Central·afri·kanska"): soft hyphens, from TeX's patterns where a language has them, and set by hand at the parts a child knows
  where the patterns split a compound elsewhere or a language has none.
- **Pairs cards keep their shape** (2026-12, the owner's call): hard has 9 pairs, laid out in as many columns as keep the cards closest
  to square (3 × 6 on an upright phone), and a long name breaks onto up to three lines rather than widening its card. A name
  that fits no card on a 360 px phone even so is never dealt on hard. Which names those are is a fact of each language's data
  (`tooLongForACard` in packages/countries, measured by a test, never at run time; 2026-12, with the EU's 24 languages): Saint Vincent
  and the Grenadines in English, eight in Irish, none in Danish. A shorter label a child's atlas uses comes first ("DR Congo", "DR
  Kongo"). The domain takes the codes to leave out from the game's choice and stays free of languages. The board is sized for the
  names a level can deal.
- **Language** is a setting: the device's, English or Svenska. It sets the text, the country names and the voice. Now one of the EU's
  24 languages, in a picker (ADR 0005).
- **The map** is MapLibre with our own small style (sea, land, country shapes) and nothing from outside: no labels that give the
  answer away, works offline. Liberty stays a choice for a later mode that wants a detailed map.
- **A map whose answer is anywhere on it can be pinched in and panned, and stays on the game's region**, on every level. It opens
  on the whole region, can't be zoomed out past that, and can't be panned further from the region than a little margin, or than it
  showed as it opened. A finger that slides a little still taps. On easy it goes back to the whole region at each new question
  (`map: 'returns'`): a child who zoomed in for Denmark may not find the way out. On medium and hard it stays where the player left it
  (`map: 'free'`), as does a continent's or the world's map that shows the country asked about. Only a small region's map answered by
  options stands still (`map: 'still'`).
- **Tiny countries are drawn as their shapes**, with no dot: a dot doesn't say which country it is, and the player can zoom in. A tap
  within a finger's reach of a small one's middle counts for it, on the sea or inside a larger country, so its target is a finger's
  size. A found one shows its flag and one pointed out its beating ring, at any zoom. A found country's flag is sized by the land it
  sits on, so neighbors of a size get flags of a size.

## Which flag? instead of Pick on the map (2026-12-23)

Easy had `map-pick`: a name was said, its flag shown, and the child tapped one of 2–4 countries lit up on a map that stood still. The
owner found it confusing, and too close to `map-find`. Of removing it or turning it around, the owner chose turning it around: one country
is lit up on the map, and the child taps its flag among 2–4 under the map. Easy then has one game that goes from the map to a flag, and it
needs no reading. The id became `which-flag`, as the old one said what the game no longer is; the count of options a child had come to in
the old game is left behind with it.

At first the country wasn't named: its flag was the answer, and the voice asked "Which flag belongs to this country?". The owner then
chose to name it, "Which flag does Finland have?", said and written while it is lit up. Its clues are the name and the place, its answer
a flag. It differs from easy `find-flag`, which also names a country and asks for its flag, by showing where the country is, on a small
region, so a child learns the place with the flag. The map stays still. The replies are those of `find-flag`: a wrong flag is named
("That's Norway."), a right one too ("Yes! Finland.").

A small region's flags may all look alike (the Nordics' crosses), and there a rule of no lookalikes would leave a question with one flag.
So the wrong flags are the region's least like the answer's (`leastAlike`): those that aren't alike first, then its lookalikes, the least
like it first. Never its twin, in any mode.

Options beside a map wait for it to be drawn: what they ask about is on it. A map that can't be drawn keeps them off and says so, with
another try where the download failed, as in a game on the map. A written answer doesn't wait.

## Around the world (2027-01-01)

Status: accepted by the owner, 2027-01-01, after playing four versions of it in Android builds of its own. It is a game like the others. What
they may still change is under *Chosen in the build*.

A trip round the world: a dot flies from country to country. It is the first game with a place on the map for the
player, so each ask has a "from here", and it asks back to where the child has just been.

- **It flies, always, and never goes border by border.** This list once had a journey through bordering countries in mind. The owner had
  imagined flying: every country can be reached, islands too, the next one can be anywhere, and a child needn't know what a border is.
- **The traveler is a red dot** with a white edge, not the mascot: the flamingo stays off the map (ADR 0004). It stands in the middle of the
  country's main land, the country's flag planted over it, and no other mark of the game's is red. It has no name.
- **A flight takes a second, whatever the distance,** quick off and soft to land, on an arc with a thin line behind it that ends in the dot's
  middle. The next ask comes 1.2 seconds after the landing, when the name has been heard; a press goes on at once. With the device's reduced
  motion the dot just moves. All the times are in `packages/app/src/tripTimes.ts`.
- **The whole flight is in view,** on every level and however the player has zoomed: where it leaves, its arc, where it lands and the flag
  that stands there. Where it isn't, the map zooms out with the flight, no more than it takes, and is there before the dot. Where it is, the
  map stands still, and it never zooms in. Afterwards easy and medium go to where the next question needs them; hard, where the map is the
  player's own, stays as the flight left it (`apps/web/src/presentation/map/flightView.ts`; the camera is `maplibre/TripCamera.ts`).
- **Landing teaches.** The country shows its flag and is named. Progress is the row of filled circles that every game has.
- **It ends at the last stop.** After its landing comes the end, with the trip's flags. There is no way home, and no word of one: the player's
  own country, where the device tells it, is only the first place the dot stands. It is never asked for, so nothing marks it: until the first
  landing its country looks like those round it, with the dot on it.
- **A wrong country is never flown to,** on any level. It is what it is in Find on the map: named, with the same sound, its flag shown,
  and it fades and doesn't respond again for that ask. The dot stays where it is, and nothing turns green but where it lands.
- **No flag on the map answers the question.** A country that can be pressed shows none, and looks the same whether the trip has been there
  or not. Only where the dot has landed and what was pressed wrong show theirs.
- **Easy** says and shows the next country: "Fly to Iceland!". The first has the map to itself, so that a child learns how the game goes.
  After it, each new one is lit up beside others the trip has been to, so a child who remembers those finds it without knowing it
  beforehand. Three times of eight the trip asks back: "Fly back to Iceland!". The countries to choose from are 2 at first, and grow to 3
  and 4 as in the other easy games.
- **Medium** shows a new country's flag, "Fly to this country!", and asks back by the name alone: "Fly back to Serbia!". Going back is thus a question of its own,
  on what the landing taught. It comes two stops later at the soonest, for a missed country first. Those lit up are both visited and new, half and half.
- **Hard is the ticket:** three flags in order, to look at for as long as the child likes, three times over. A press on "Fly!" turns them over, and the
  trip is flown from memory, with every country there to press and none lit up. No flag ahead shows by itself, or there would be
  nothing to remember: only where the right country is pointed out on the map, and so given, does the ticket show its flag as well. A press on
  the question turns the whole ticket up for another look. Neither is a loss: the stop just doesn't count as right at the first try.
- **Trips go further as more are finished:** the first stays among the 8 well-known countries nearest its start, and each easy trip flown to its last
  stop adds the next 4. For this only the number of finished trips is kept. Which countries there are to go to is the rule of every easy game:
  new ones join as the child finds those there are. The two could hold each other up, a country that the next wait for lying further off than a
  trip goes. So a trip always reaches the nearest such one, and has one among its stops.

What the owner said of the versions they played, and what was dropped for it:

| They said | It had been | Why it went |
| --- | --- | --- |
| Easy is too easy: only ever one country to fly on to, and the flag both asked about and on the map flying back | One country lit up, which couldn't be got wrong; going back among countries with their flags on | Matching two pictures teaches neither the place nor the name |
| The dot lands in odd places, always at the bottom of a country | The dot under the flag, which sat in the middle | The dot is the traveler, so the middle is its own. The country's roomiest place, where flags sit in every mode, isn't the middle either: Chile's is in the desert up north. So the data has a `middle` too |
| A wrong country got the flight, and turned green | A detour: flown to, named, asked again from there | It was meant to take the sting out of a mistake. It looked like being right |
| Medium never goes back anywhere, and so never teaches as easy does | Ten flags, no country twice | – |
| No hard? | Left for later | Built |
| The flights are a bit slow | 1.5 seconds, then 1.5 more on the ground | 3 seconds from a press to the next ask are now 2.2 |
| Flying from central Europe to Norway, you don't see where it lands | The map held the spots where flags sit in every mode, and the dot lands in a country's middle: Norway's is far north of its flag's. And a move asked for by a finger's tap was stopped by the mouse press that browsers make up after it | The flight itself is now what must be in view, and the map moves with it |
| Only this game has flags in its progress bar. Why? | A passport, stamped with each country's flag | It was a picture of the trip, but told nothing the end doesn't, and one game's progress looked unlike all others' |
| The flight back home distracts, goes too fast, and home is confusing | After the last stop the dot flew home, the whole trip's flags on the map, with "Now we fly home!" | It asked nothing and taught nothing. A child's home is where they live, not a dot's first place |
| The country flown out from is colored as a right guess, though nothing ever mentions it | Green with its flag, as every country the dot stands in | It wasn't found. The dot alone says where the trip starts |
| Hard is too hard: five in a row can't be remembered | Tickets of 3, 4 and 5 flags | Three tickets of three |
| The next flag flashes by, though it was to be remembered | One wrong press showed the flag wanted. And on the ground after such a stop the next place passed for the wanted one, and showed its flag for 1.2 seconds | A mistake in the code, and a clue that came too soon. The flag now shows by the same rule as the ring on the map |
| The frame round the ticket's numbers is uneven | A dark line and a yellow fill round a card, with the same corners inside as outside | One band, as wide at the corners as along the sides |
| "Where is this country?" on medium feels off when one is traveling | The words of Find on the map, for a country shown by its flag alone | Every line of a trip now speaks of flying, or of going there: where a language's word for flying would make the question a line longer beside the flag, the short line is shown and the full one said ("Till Island!", "Flyg till Island!") |

Chosen in the build:

- Easy has no choice of place and is flown on the whole world, its start in the middle of the map, so that no flight crosses its edge.
- An easy trip's new stops follow each other by nearness, so that the dot wanders outward rather than to and fro. Only the first may be further
  off: it is pressed without a choice and so says nothing of what the child knows, so no country that others wait for, nor one to ask about
  again, goes there while there is another.
- **The right one is pointed out after two wrong,** as elsewhere, but after one where only two countries are left: pressing the other to be rid of it
  teaches nothing. Where the flag is the question, the ring comes without the name.
- Countries to choose from are a finger's target apart on the player's own map, whose size the trip is told as it starts (`fitOn` in `plane.ts` says how near a map
  of that size shows them). On a phone held upright that changes next to nothing; held sideways the map is some 190 to 235 pixels high, and they were 40 apart, so
  one fewer is lit up there now and then. A phone turned mid-trip keeps the ask it is at, which has been said and may have been half answered, and the next are
  chosen for the map as it then is. North America hasn't four such:
  only Canada and Mexico are clear of Cuba, Jamaica and Haiti. There they are as far apart as they come, 36 pixels at least.
- No two flags that can't be told apart are on one ticket, and on hard pressing the twin of the one wanted does nothing. Medium never lights one up.
- The next country, drawn smaller than a finger's target, gets the beating ring of one pointed out where it is the only one lit up.
- The flag goes under the dot where it would hide more of a country to press. The flag of one just pressed by mistake is never under another.
- As easy asks for the next country its map also holds the dot and its flag, except where the countries to press would come closer than a
  finger: then those go first, and the flight brings the dot into view.
- Lit neighbors have a thin border between them, in every mode, or several would look like one.
- A double tap doesn't land a flight: the second press within 0.35 seconds does nothing. After an answer elsewhere it is 0.6, which would be
  more than half of this flight.

## Chosen without the owner

- **Disputed areas:** Crimea is drawn as Ukraine, Somaliland as Somalia, Northern Cyprus as Cyprus; Western Sahara is scenery in
  its own right and never asked about. Countries are the owner's list of 197.
- **The working name** is "Flags" until there is a real one. (Decided since: Flagmingo, ADR 0004.)
- **A tiny country lit up** (Name the country, Which flag?) gets an amber ring until it is drawn large enough to see,
  rather than a zoom to it: Vatican City and Monaco stay a few pixels wide even at the map's closest zoom, and a zoom would lose the
  region round it, which is half the clue.
- **A small country inside a larger one** (Vatican City, San Marino, Lesotho) takes the taps within a finger's reach of its middle only
  where the land round it is drawn with a side of at least four reaches, so its target takes a fifth of that land at most. On a
  continent's map the larger country keeps its land and the player zooms in.
- **A found country's flag narrows near another country's middle**, down to its smallest, so a country still to find stays in sight. It
  is measured against every country drawn large enough to see, not only those still open, so a flag keeps one size all round rather than
  growing as its neighbors are found. A country too small to see is left out: narrowing for it kept nothing in sight, and made Italy's
  flag look like a small country's beside France's.

## Turned down

- **A speech model on our server:** a cost and a network call for what the device already does. Recorded clips stay possible if a
  device's voice turns out poor.
- **Levels that unlock:** a child shouldn't have to earn the game they want.
- **The browser's own hyphenation** (`hyphens: auto`) for long names: Chromium never hyphenates a capitalized English word, so "Herzegovina"
  wouldn't break, and its Swedish breaks ("Ekv-at-or-ia-lg-ui-nea") are no help to a child sounding a name out.
- **Pairs cards as wide as the longest name on two lines** (8 pairs in 2 × 8 on a phone): the cards came out flat, about twice as wide as
  tall.

## Changed

- **2026-12-23, by the owner,** after playing on a phone: easy's map no longer stands still. Denmark was hard to hit on the Nordics map, so
  every map the child taps, easy's too, can be pinched in. What keeps a child from getting lost is the region's limit, which every level now
  has: before, medium and hard could be panned over the whole world.
- **2026-12-23, by the owner:** tiny countries are no longer dots. Which country a dot was couldn't be told, and with every map
  zoomable the player zooms in instead.
- **2026-12-23, after review:** easy's map goes back to the whole region at each new question; medium and hard keep the player's view.
  A tiny country inside a larger one gets the finger-sized target it already had at sea, in place of a 16 px one.
- **2026-12-24:** the question bar and the reply over the board write a country's name with the cards' soft hyphens too
  ("Centralafri-kanska"), carried into its sentence and possessive forms; the voice and a screen reader get it whole (`shownLines` and
  `heardLines` in `wording.ts`). A word that is no name breaks, at a large system font, by the browser's hyphenation (`hyphens: auto`),
  whose poorer breaks only show where the bar is narrow for its font; any word still too wide breaks anywhere, rather than spilling out
  of the bar or being cut short. The exception is a color's name of two joined words ("mörk-blå"), which has a soft hyphen of its own in
  its message (January 2027), as the narrow reply over the board doesn't hyphenate; the ear gets it whole too.
- **2026-12-25, by the owner,** after playing: every country is asked once a game. On medium and hard a missed one came back before the
  round ended, and counted as done only then. In play the return looked like a mistake of the game's, and the progress stood still after
  some questions with no reason to be seen. Now each answered question fills a segment, missed first or not, and a missed country comes
  back in a later game, where up to a third of the questions are such: it is still practiced, but not where it reads as a repeat.
  For the same reason two countries whose flags the eye can't tell apart (Romania and Chad) don't share a game that picks some of its
  countries, unless there are too few others: the second flag would look like the first one asked again.
- **2026-12-25, by the owner:** a wrong try has a sound of its own, a quick, low flutter, so that a child hears at once that it wasn't it.
  The owner asked for a buzz, never a tune of failure: a wrong answer teaches. Built in every mode where a try can be wrong; what costs no
  try has none: a flag's twin, a color not picked yet, two cards that aren't a pair.
- **2026-12-25, by the owner,** after listening: a right answer is one steel drum note, and the end is four of them rising, with a softened
  applause under them. The sounds are samples, not generated ones.
- **2026-12-25, by the owner:** the voice and the sound effects each have a switch in the settings, now that there are more sounds.
- **2026-12-25, in the build,** what follows from two switches. Both are on at first, and whoever had turned everything off keeps it all
  off. The button in a game silences both, because that is what its sign says, and brings back what it silenced (`toggleSound`). With the
  sounds off nothing says "yes" or "well done" to a child who can't read, so the voice says them (`heardOf`), after a name that is new: what
  comes last may be cut off by the next question.
- **2027-01-01, by the owner:** a button with words on it is read aloud when it is held, or right-clicked with a mouse, and a game's tile also
  says in a short sentence or two how it is played. Turned down: a help dialog, a "?" in the header, and hints on the screen, which a child who can't
  read can't use. Nothing shows that it can be done, so nothing may need it. Silent without a voice on the device itself: what a
  child holds is never sent to an online voice.
- **2027-01-01, in the build:** one listener for the page (`useReadAloud`) and a mark on each control (`v-readable`), not a handler in each, so
  a gamepad's button can ask for the same (`read`). A mouse's long left press stays a press, as it was. A hold is half a second, or the phone's
  own long press where that comes first: a phone makes no click of a press it took for a long one, so a press between the two would
  do nothing at all.
- **2027-01-01, by the owner,** after meeting the same few of Europe's countries in game after game: a game draws those never met first,
  then those met longest ago, in every mode that chooses some of a region's. By chance alone it took about 9 games on easy, and 17 on
  medium, to meet them all.
- **2027-01-01, by the owner:** on easy new countries join once the child has found all that easy starts with in that part of the world, a
  few at a time. Medium and hard keep their tiers. Nothing is locked by it: every level stays open from the start. Chosen in the build: two
  at a time, so that a game is never mostly strangers with no further rule for it; and in questions only the answer to an easy question
  counts for those that joined, for a bigger child on the same device may have found them all on hard.
- **2027-01-02, by the owner:** the level is each game's own, no longer one for the whole app on the home screen. A child who can't read still
  plays some games on medium (pairs), and had to switch the whole app's level to reach one and switch back for the next. Now:
  - Home shows every game, those that need reading last. A press on one opens its page: the level, and under it the places, or one large
    *Play* card at a level with no choice of place. Nothing starts by itself. A game with nothing to choose (`hasChoices`: Learn the flags, the
    same on every level) opens at once.
  - The level a game was last played at is the one marked. It is kept as a game starts, not as it is pressed, so a look at another level
    changes nothing. A game never played is at its easiest. The one level kept before this is not carried over: it was no game's own.
  - Back from a game is its page, where the level can be changed.
  - Turned down: starting at once at the last level, with a small level button on the game's card at home. It saves a press, but a small
    finger hits the button by mistake, and it is easy to miss.
- **2027-01-02, in the build:** an address of a game in a place that its page doesn't offer at its level opens that page, never the game at
  another level than the one it was last played at. Learn the flags is opened on the whole world, as easy always was: on medium and hard it
  had a choice of place, which is gone from the screens (an address still opens one). A game says its name as it is pressed at home, on every
  level, so an easy game no longer says it again as it opens.

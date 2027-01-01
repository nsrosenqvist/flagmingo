# 0002 · Game modes in three levels, the first for a child who can't read yet

Status: accepted by the owner, 2026-12-19, except "Chosen without the owner", which they may change.

## Context

The first player is four, loves countries and flags, and doesn't read. Typing, reading four names and panning a map are out of reach, so
the owner asked for modes that pick from a couple of options, tapping the map in small regions, found countries that become inactive, the
device's own voice, and a language setting that doesn't just follow the device. They also want a variety by difficulty: the game
must not be held to what a four-year-old can do.

## Decision

### Levels

A **level** is the player's choice on the home screen, kept on the device, and changes what every mode asks of them:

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
| `travel` (a preview, *Around the world*) | Where to fly next. Easy: name and flag. Medium: the flag alone | Fly to the one country lit up, 5 new ones, and back to some of them | Pick it among 4–6 lit up; a continent | – |

A mode is a definition per level (what is asked, how it is answered, how many options, which countries), run by one shared round. A level
a mode doesn't have is simply not offered.

`paint` (December 2026) is the sixth tile. Its answer is the colors, not the name, so the country is said at once, even on hard. A wrong
color is a part showing its own color for a moment, as a wrong answer elsewhere names what was tapped. Its flags are only those a child can
color in parts (stripes, a Nordic cross, a disc), described in the country data and checked against the real flags' drawings, and it plays
on the whole world only. What was tapped is said: a color is named as it is picked, on every level. A part colored right, the right shape on
hard and a flag colored in full play the `right` sound, with no words: the question already named the flag. Later: capitals, a clock by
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

## Around the world (a preview, 2027-01-01)

Status: **built to be tried, awaiting the owner.** The idea and its rules were agreed with them; whether it is fun and how its pace feels is
for them to say after playing it with a child, in an Android build of its own. Until then it is in no release. What they
may well change is under *Chosen in the build*.

A trip round the world: a dot flies from country to country, and back home at the end. It is the first game with a place on the map for the
player, so each ask has a "from here", and it asks back to where the child has just been.

- **It flies, always, and never goes border by border.** This list once had a journey through bordering countries in mind. The owner had
  imagined flying: every country can be reached, islands too, the next one can be anywhere, and a child needn't know what a border is.
- **The traveler is a red dot** with a white edge, not the mascot: the flamingo stays off the map (ADR 0004). It is drawn over land, sea and
  flags, under the flag of the country it stands in, and no other mark of the game's is red. It has no name.
- **A flight takes a second and a half, whatever the distance,** on an arc with a thin line behind it. A press on the map lands it at once.
  The map shows both ends before the flight starts and stands still while it flies. With the device's reduced motion the dot just moves.
- **Landing teaches.** The country shows its flag and is named, and its flag is stamped in a small passport where other games show their
  progress. The end shows the trip's flags.
- **Easy** has one country to press, the next one, named and lit up: it can't be got wrong. After every two new ones, and at the end, it
  asks back: "Fly back to Iceland!", among countries the trip has been to, with their flags. That is the only thing to remember, and
  it comes while it is fresh.
- **Medium** shows a flag and lights up countries all over the region; which of them has that flag is the question. Neither the name nor another
  choice's flag is shown until the landing.
- **A wrong country is a detour, not a mistake.** The dot flies there, "This is Norway." is said and shown, and the same ask goes on from there.
  No flutter: nothing went wrong, the child saw another country. It doesn't respond again for that ask, and after two detours the right one
  is pointed out. On medium a stop reached by a detour isn't right at the first try; easy has no score.
- **Trips go further as more are finished:** the first stays among the 8 well-known countries nearest home, and each easy trip flown home
  adds the next 4. At least one stop is then from the newest. For this only the number of finished trips is kept.
- **No hard level yet,** and none is offered. The idea: the ticket shows three flags and turns over, and the trip is flown in that order from memory,
  one stop longer each time.

Chosen in the build:

- Easy has no choice of place and is flown on the whole world, home in the middle of the map, so that no way there or back crosses its edge.
- A trip's stops follow each other by nearness, so that the dot wanders outward rather than to and fro.
- An easy trip asks back among up to four countries, only ones a finger can tell apart on the smallest phone. On medium the
  choices are a finger's target apart too, except where a region has too few such: there, four as far apart as they come.
- The next country, drawn smaller than a finger's target, gets the beating ring of one pointed out.
- Lit neighbors have a thin border between them, in every mode, or several would look like one.
- A double tap doesn't land a flight: the second press within 0.6 seconds does nothing, as after an answer.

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
  of the bar or being cut short.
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

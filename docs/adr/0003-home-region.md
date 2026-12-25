# 0003 · A home region instead of a Swedish-centered tier list

Status: accepted, 2026-12-24, at the owner's ask ("a setting that tailors the app to their part of the world"). Supersedes the tier list
chosen for a child in Sweden (`packages/countries/scripts/curated.ts`, `TIERS`, since the first country data).

## Context

Every country is in one of three tiers of how well known it is. Easy asks about tier 1 alone, medium about tiers 1 and 2, hard about all
(ADR 0002), and coloring in starts from tier 1. Tier 1 had 42 countries, chosen for the first player, a child in Sweden: all five Nordic
countries, the Baltic states, Poland, Ireland, Belgium, Austria, Croatia and Ukraine stood beside the United States, Brazil and Japan. A
child in Canada met Estonia on easy and not Cuba. The small regions were also listed in one order for everyone, the Nordics first.

## Decision

### Tier 1 is the world's, the home's is added

- **Tier 1 is a neutral list** of 27 countries a child anywhere is likely to know first: the large and famous ones of every continent (the
  United States, Canada, Mexico, Brazil, Argentina, the United Kingdom, France, Germany, Italy, Spain, Portugal, the Netherlands, Greece,
  Switzerland, Russia, Egypt, South Africa, Kenya, Morocco, China, Japan, South Korea, India, Thailand, Turkey, Australia, New Zealand).
  It is a subset of the old list. The 15 that left it (the Nordic and Baltic countries, Poland, Ireland, Belgium, Austria, Croatia, Ukraine,
  Jamaica) are tier 2, so medium still asks about them.
- **The player's home region** is one of the 23 small regions. Its countries are tier 1 for that player, whatever their tier in the data.
  The rule is the domain's (`atHome` in `packages/domain/src/pool.ts`); the use cases that pick countries (a round, pairs, coloring in) take
  the home as input, and the domain never reads a setting.
- A player in Sweden, at home in the Nordics, gets 32 countries in tier 1, all from the old list, and the 10 that left it are a level away.
  A test holds this (`packages/countries/test/home.test.ts`).

### Where a player is at home

- **A setting**, `home`: a small region's id, chosen in Settings behind a press, kept on the device with the other settings, and sent
  nowhere. Until the player chooses, it follows the device.
- **The device's country** is the region of the device's first language, its likely subtags filled in by `Intl.Locale.maximize()`: `sv-SE`
  and `sv` are Sweden, `en` is the United States, `es-419` (Latin America) takes its language's, Spain. It is read on the device and never
  sent.
- **Every country has a home** (`home` in the country data), built by `packages/countries/scripts/build.ts`:
  - a country in one small region is at home there;
  - a country in several has a curated one (`HOMES`): Sweden, Denmark and Finland in the Nordics, Germany in Central Europe, Cuba in the
    big Caribbean;
  - a country in none (Luxembourg, the Pacific islands, the Gulf states) is at home where its nearest country on its continent is; a few
    where that is a poor answer are curated: Andorra, Cyprus and Malta in Southern Europe, Russia in Eastern Europe, Taiwan in East Asia.

  The build refuses a country with no home, a country in several regions with no choice, and a choice for a country that needs none.
- **The fallback** for a device with no language, or one whose country isn't one of the 197 (Puerto Rico, Greenland, Hong Kong), is the
  United States' home, the big countries of North America, as a language the game lacks falls back to American English. A table of
  territories and their countries (Puerto Rico to the Caribbean, Greenland to the Nordics) would do better, and is left for when a player
  meets it.

### Order

- **The home comes first** among the small regions in every list of places; the rest keep their order. Continents and the world keep
  theirs: a home is a small region.
- The list in Settings keeps the regions' own order, the chosen one marked and scrolled into view.
- Coloring in has no order a player sees: its flags are drawn at random from the best known (`askable`). The home changes which those are,
  not an order.

### No new region for North America

A US or Canadian child's home is the big countries of North America (Canada, the United States, Mexico, Cuba). No smaller region holds
either country: a small region fits a phone's map with each country at least 28 pixels across, and any region with the United States or
Canada spans about 116° of longitude, about 3.5 pixels a degree on a 412-pixel map. Jamaica would be 9 pixels wide there, Guatemala 15:
nothing smaller than Cuba fits beside them. Central America and the big Caribbean stay regions of their own.

## Consequences

- A player anywhere meets their own part of the world on easy, and the world's best known beside it.
- The tier test in `packages/countries` holds the new sizes (tier 1 25–32, tier 2 85–105) and that every continent has a tier-1 country.
- The cards on the screen of places show a region's flags by the world's tiers, the same for every player.

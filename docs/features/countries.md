# Countries

What the game knows about the world: `packages/countries`. Sources and licenses: `docs/data-sources.md`.

- **Countries**: 197, the 193 UN members plus Vatican City, Palestine, Kosovo and Taiwan. Other land on the map is scenery, without a name or a question.
- **Names**: one label per language, in the EU's 24 (ADR 0005), as in a child's atlas: "Turkey", "Côte d’Ivoire". A language whose sentences need another form has it, for the screen and the voice: "the Netherlands", "an Fhrainc". Each language's names are a file of their own, loaded when the game switches to it. Long words break at the language's syllables, and compounds between their parts ("Marshall-eilanden"), never leaving a piece without a vowel or fewer than three letters at a word's end. A label too long for a pairs card even so is marked in its language's data, and a game that deals names leaves it out.
- **Typed answers**: other names in use count too: "Holland", "UK", "Burma". "Congo" counts for both Congos. Case and marks don't matter in any script ("ελλαδα" is "Ελλάδα", "Belgju" is "Belġju"), nor does an article typed first ("die Schweiz", "les Pays-Bas", "il-Belġju"). In every language a typed name means one country, but for the Congos.
- **How well known**: each country is in one of three tiers: 27 in the first, known to a child anywhere (the United States, Brazil, Japan), about 100 in the second and the rest in the third. A player's home region is added to the first for them (ADR 0003).
- **Home**: every country has a small region it is at home in, for a player whose device is set to it. A country in several has one chosen by hand (Sweden in the Nordics); one in none is at home where its nearest neighbor is (Luxembourg in Western Europe, Fiji with Australia), or where it was chosen (Cyprus in Southern Europe).
- **Continents**: six, North and South America apart. Russia and Cyprus are in Europe; Turkey, the Caucasus and Kazakhstan in Asia; Central America and the Caribbean in North America.
- **Flags**: drawn at their own proportions, from square Switzerland to long Qatar. Nepal's is the only one that isn't a rectangle.
- **Lookalikes**: every flag has at least five others that are easily taken for it, the likest first. Two pairs can hardly be told apart, and are each other's `twin`: Romania and Chad, Indonesia and Monaco.
- **Neighbors**: countries that share a land border near home. A border that exists only through a distant part or an enclave doesn't count, so France and Brazil aren't neighbors, nor are Spain and Morocco.
- **Where the flag sits**: a point well inside the country's largest part. Russia's is in its European part.
- **Regions**: the world, the six continents and 23 small regions.
  - A small region has four to nine countries and fits a phone's map as it opens, each country at least 28 pixels across.
  - A country too small to tap there is left out: West Africa has no Gambia.
  - The island states of the Pacific are only in Oceania and the world, where the map has to be zoomed. The small region there is Australia, New Zealand, Papua New Guinea and Indonesia.

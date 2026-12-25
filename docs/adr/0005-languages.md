# 0005 · The 24 official languages of the EU

Status: accepted by the owner, 2026-12-25 ("add support for the full 24 official EU languages and make the setting a dropdown picker").
Three choices within it, made in the build, were accepted by the owner on 2026-12-25 too: no option to follow the device again (the
device's language is chosen in the list until the player picks one), the EU's protocol order, and a plain possessive in 22 languages.

## Context

The game spoke English and Swedish, chosen with a choice of three (the device's, English, Svenska) side by side. A child in Europe
should meet it in their own language, by ear on easy as much as by eye, and the country names, the voice and the typed answers have to
follow the language, not only the buttons.

## Decision

- **The languages are the EU's 24**, by these tags, which are also the folder names (`apps/web/src/presentation/i18n/locales/<tag>/`,
  `packages/countries/curated/<tag>.json`): bg, cs, da, de, el, en-US, es, et, fi, fr, ga, hr, hu, it, lt, lv, mt, nl, pl, pt-PT, ro, sk,
  sl, sv.
  - A language's tag alone where one form of it is meant for every country it is spoken in (`de` serves Austria as well as Germany).
  - English stays **en-US**, as before: its spelling is the code's and the docs' (AGENTS.md), and its stored setting stays valid.
  - Portuguese is **pt-PT**: the EU's is Portugal's, whose spelling and words differ from Brazil's.
  - The list is one source, `packages/countries/src/locales.ts` (`LANGUAGES`): each language's tag, its own name, the tag of its voice and
    the articles a typed answer may start with. Everything else reads it.
- **The setting is a native picker** (`<select>`, `SelectChoice`): 24 options are too many side by side, and the device's own list is one
  every phone, browser and screen reader knows. Each is named in its own language (Deutsch, Ελληνικά).
  - The options come in the EU's protocol order, by the name in the language itself, so a child finds
    theirs as it is written.
  - There is no "device language" option. Until the player picks a language, the device's is the one shown chosen in the list and the
    game plays in it; nothing is written down for it (the setting stays `device`), so a device whose language changes is still followed.
    A picked language stays, whatever the device's later; there is no way back to following the device (the old choice of three had
    one). A stored `device` (or any value the app ever stored) stays valid.
- **The device's language** is matched by its language alone: en-GB is en-US, pt-BR is pt-PT, de-AT is de. One that isn't among the 24
  (nb, ru) is English.
- **Each language loads when it is chosen**: its words and its country names are files of their own, fetched before the first screen for
  the player's language and on a change for another, and kept offline with the rest of the app. The start carries English's words only.
- **Country names** come from `i18n-iso-countries` for every language, and a curated file per language replaces the formal, dated or odd
  ones, adds other answers that count when typed, the form used in a sentence where it differs, and the breaks of long words. A missing
  name fails the build: there is no fallback to English.
  - Long words break at the hyphenation patterns of TeX (npm `hyphen`) where their license allows (`docs/data-sources.md`). English,
    Swedish, Czech, Romanian and Maltese have their breaks written in the curated file (`PATTERNS` in `packages/countries/scripts/names.ts`
    says why for each), and a test fails for any word of 9 letters or more, in a label, a sentence or a possessive, without one,
    unless no break of it can be read (Maltese "Aw-stral-ja" leaves two letters at one end or the other); the test names those.
  - A shorter word gets a written break where a question beside a flag can't fit it on its line otherwise ("Vin|cent" in French).
  - The possessive ("Sweden’s flag", "Sveriges flagga") has its own ending in English and Swedish only.
    The other 22 languages use the name as it stands, and their messages are worded around it ("Pinta la bandera: Suecia"), since a
    genitive or an article per name would be a curated form for every country in every language.
- **Typed answers** go through the one matcher in the domain, for every script: case, every mark (Greek's tonos, Maltese ħ and ż,
  Hungarian ő, Romanian ș and ş alike), Greek's final sigma, and an article a child may type first ("die Schweiz", "il-Belġju", "an
  Fhrainc") from each language's list.
- **Plurals** follow Intl's rules for each language: a message's forms are joined by " | " in CLDR's order, each language listing only its
  own. A number is still worded where it needs no plural ("{n} of {total} right") where that reads naturally. No message needs a plural
  yet: the rules are a seam ready for the first, not dead code.
- **A question fits the bar as English's does.** Templates are short and put the name after a colon where the language would inflect it
  or give it an article ("Finde: {name}."). A test fills every question with each language's longest name and checks it against the
  bar's room on a 360 px phone, measured in Chromium: a short name takes two lines at most, the longest no more lines than English's
  longest, and a language whose words are wider than English's breaks no more names onto a third line than English does.
- **The voice** is the device's for the language: one of its exact tag, else one of the same language from another country (pt-BR for
  pt-PT). Where the device has none, nothing is said, never another language's voice reading the words wrong, and the settings say so
  under the language, in neutral words, with where to add one.
- The font, Inter, ships Latin with its extensions, Greek and Cyrillic, offline.

## Consequences

- **The translations are machine-written drafts.** Each language needs a native speaker's review before the app is released in it; the
  owner reads Swedish and English only. The curated country names, the articles, the shortened question templates and the written breaks
  are drafts too.
- **Every new visible string needs 24 translations** in the change that adds it (`.claude/rules/i18n.md`); a test fails for a key missing
  in any language, an empty one, or other placeholders.
- A voice is missing on many devices for the smaller languages (Irish, Maltese): those players read, and easy is played by pictures.
- A new language is a row in `LANGUAGES`, a folder of messages, a curated file and, where patterns exist, a line in the build's patterns.

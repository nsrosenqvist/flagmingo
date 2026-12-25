# 0004 · The name Flagmingo, and a flamingo for its brand

Status: accepted by the owner, 2026-12-24. Supersedes ADR 0002's working name. Amended 2026-12-25: the splash shows the whole bird, not
the launcher icon, and the name breaks between its parts. Amended again 2026-12-25: the app's page is the brand's sky, and a launch
screen shows the mascot; and again the same day: the launch screen is taken out, and Android's splash is the only one; and once more:
a new launcher icon, the laughing bird before a globe (the amendments at the end).

## Context

The app was called "Flags" ("Flaggor" in Swedish) and had a placeholder id, `com.example.flags`, that Google Play refuses, so that it couldn't
be released before it had a name. Its icon was a white flag on the accent blue. The owner looked for a name a child can say and remember,
that works in every language and is free as a domain, and bought **flagmingo.app**.

## Decision

- **The name is Flagmingo**, the same in every locale: a brand, not a word to translate. It still lives in the locale files
  (`common.appName`), where every visible word lives, and in the places Android and the browser read it: `appName` in
  `apps/web/capacitor.config.ts`, the page's `<title>` and the web manifest's `name` and `short_name`. In the locale files it carries a
  soft hyphen between its parts, `Flag\u00ADmingo`: one word too wide for the home bar at the largest font, it breaks there in every
  language, not wherever the line runs out; a screen reader gets it whole.
- **The app's id is `app.flagmingo`**, the domain turned around, in `apps/web/capacitor.config.ts` alone. It is fixed for good once the app is
  first released on Google Play. The Kotlin package stays `flags.app`: it is the code's, not the app's.
- **The mascot is a pink flamingo in a yellow cap** with a white flag that has a globe on it. The owner made the art with Google Gemini: one
  standing on one leg, and one jumping with the flag raised (`apps/web/brand/`, whose `build.sh` makes every size).
- **Where it appears:**
  - the launcher icon and the web app's icons (the laughing bird before a globe with a map pin, the last amendment), and the tab's icon
    (the head and cap alone, as anything more is a smudge at 16 px);
  - the Android splash screen: the whole standing bird on the launcher icon's sky, inside the circle Android shows a splash icon through
    (the launcher icon there lost a wing and a foot to that circle, unseen on one sky);
  - the store's graphics and the site's link preview (`apps/web/public/og.png`): the launch art, the standing bird with its flag on a
    globe (`apps/web/brand/source/launch.png`), never inside the app;
  - beside the name on the home screen, standing;
  - at a round's end, jumping, with one hop under a second, and motionless where the device asks for less motion; it stays there with
    the round's flags until the child goes on.
- **Where it never appears:** in the question bar, on the map, on a board, or as an answer to a tap, right or wrong. A child plays with
  nothing beside the question that moves or looks at them, and a mascot that reacted to a wrong answer would read as being judged
  (the product rules in AGENTS.md: no shaming, nothing that distracts).
- **The icon's colors:** the mascot on sky blue, `#3bb9ec`, in light and dark alike. What the icon shows is the last amendment's. The
  app's own colors are the brand's (the amendment below).

## Consequences

- The Android app is a new app to a phone: the one installed as `com.example.flags` stays beside it, with its settings and flags found,
  until it is uninstalled.
- The art's license is to be decided with the repository's (`docs/data-sources.md`).
- A change to the art goes through `apps/web/brand/build.sh`, and its output is committed.

## Amendment, 2026-12-25: the page is the sky

The owner approved a redesign, the "sunny arcade", with a dark mode beside it.

- **The page is the icon's sky**, `#3bb9ec`, in light mode (`page` in `styles.css`), and a night sky, `#0e1d3a`, in dark mode. Android's
  splash stays on the day sky in both, so the app opens on the icon it was started from (and so did the launch screen, while there was one).
- **There is no accent any more.** Its work is split between two roles: `select` (sunshine yellow) is what is picked, and `action` (the
  flamingo's raspberry) is the main button. A third, `right` (green), is a right answer. Everything else is a white piece with navy words.
- **A launch screen** (`index.html`'s `#launch`) joins where the mascot appears: the sky, the name in navy, and the launch picture
  (`apps/web/brand/source/launch.png`, its sky made transparent by `build.sh` so the page's own sky shows with no edge). It fades out
  once the app is drawn. (Taken out again: the next amendment.)
- **The mascot shows at a round's end as well as on home**: home is no longer the only screen it stays on. It is still never in play.

Why: the old look was a white page with one accent blue, and the brand lived only in the icon. A child who taps the flamingo's icon now
lands on the same sky, and the colors that say something are few enough to learn: yellow is picked, raspberry goes on, green is right.
A wrong answer still has no color of its own (no red), as the product rules ask.

## Amendment, 2026-12-25: no launch screen

The owner took the launch screen out after trying it on their phone.

- **Android's own splash is the only one**: the whole bird on the sky (`styles.xml`'s `AppTheme.Launch`, `@color/icon`), as before. It
  goes at the app's first frame. The page paints nothing of its own before the app: no `#launch` in `index.html`, no wordmark drawn
  as outlines, no launch pictures in the build.
- **The first frame is the page's color, light or dark**: the WebView is set to `@color/page` (`MainActivity.kt`), the window behind it
  too, so the splash gives way to the page the app is drawn on, never to white or to the other theme's color.
- **The launch art stays**, its master (`apps/web/brand/source/launch.png`) made by `build.sh` as before, for the store's graphics and
  the site's link preview (`og.png`, which the owner has seen), never inside the app: neither the app nor the offline copy holds `og.png`.

Why: on a phone the start was quick, so the launch screen came and went at once and looked like a fault, even held for half a second;
and it came straight after Android's splash, which already shows the bird on the same sky. Two splashes in a row said the same thing
twice. Holding Android's splash until the page had drawn its own (as was tried) took code in both the app and the page for a picture
the player had just seen. A first visit now loads 63 or 165 kB less (one of the two launch pictures, by the
screen's size), and the offline copy, which kept both, is 227 kB smaller.

## Amendment, 2026-12-25: a launcher icon with more of the face

The owner found the launcher icon bland: the standing bird, whole and small, with its flag, on a plain sky. They made new pieces with
Gemini (the bird smiling and waving, a globe, a map pin; `apps/web/brand/source/`) and chose, from the proposals put together from them:

- **The launcher icon** is the laughing flamingo (the waving pose's head on the smiling one's body) in front of a globe with a map pin,
  on the sky. The face fills the top of what a launcher shows; the globe's horizon curves under it, its outer edge hard, with the pale
  haze the art has inside it, and a soft glow lies only behind it, never over it (the owner asked for exactly that). The pin stands on
  the globe beside the beak. `apps/web/brand/build.sh` puts it together from the originals at 1024 px; the sky is the adaptive icon's
  background layer, the rest its foreground.
- **The web app's icons are the same picture**: the maskable one whole, the others its middle, as a launcher shows it.
- **The themed (monochrome) icon is a shape of its own**, not the picture's silhouette: the head with its cap on the globe's horizon,
  the cap, the beak, its tip and the eyes each cut free by a gap, all inside the 66 dp circle every launcher keeps. Tinted in one color,
  the picture's silhouette would be a blob with a cap; the face is what tells it is the flamingo.
- **The tab's icon is the head and cap alone**, the smiling one: at 16 and 32 px the globe and the pin are specks, and its closed beak
  keeps a cleaner shape than the open one.
- **Unchanged:** Android's splash (the whole standing bird), the mascot in the app (standing on home, jumping at a round's end), the
  link preview and Play's feature graphic (the launch art).

Why: an icon is seen at 48 dp among many others. The old one gave most of that to the body and the flag, and the face, which is what a
child knows the flamingo by, was a small part of it. The globe and the pin say what the game is about without a word.

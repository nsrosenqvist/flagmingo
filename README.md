# Flagmingo

Flagmingo is a country quiz for kids, about maps and flags, in three levels: the easy one is for a child who can't read yet. Its mascot is a
flamingo in a yellow cap, with a flag.

- **Play it:** `pnpm install`, then `pnpm --filter @flags/web dev`, and open <http://localhost:5184>. With `--host` at the end a phone on the
  same network can open it too, at the address it prints.
- **On an Android phone:** with JDK 21 and the Android SDK (`JAVA_HOME`, `ANDROID_HOME`), `pnpm --filter @flags/web android:sync`, then
  `./gradlew assembleDebug` in `apps/web/android`. Install `app/build/outputs/apk/debug/app-debug.apk` with `adb install -r`, or open the file
  on the phone. It plays without a network.
- **Check it:** `pnpm check`.
- How we work is in [AGENTS.md](AGENTS.md), the games in [docs/features/game-modes.md](docs/features/game-modes.md), and what comes next in
  [docs/roadmap.md](docs/roadmap.md).

## License

The code is MIT, in [LICENSE](LICENSE). The name Flagmingo, the mascot and the icon are not: see [BRAND.md](BRAND.md).

# 0001 · The stack and the way of working

Status: accepted, 2026-12-19. The owner asked to start from a stack and a way of working they already know.

## Context

The owner wants a country quiz for kids that runs on the web (Cloudflare) and on Android, and wants to work with a coordinating
session and building agents. This repository started empty.

## Decision

- **Workspace:** pnpm, TypeScript, `packages/*`, `apps/*`, `tools/*`; Vitest, oxlint, oxfmt, git hooks, GitHub Actions for CI.
- **`apps/web`:** Vue 3, Pinia, vue-i18n, Tailwind 4, MapLibre GL (its style: ADR 0002), Vite, Playwright; Capacitor for Android.
- **`apps/api`:** a Cloudflare Worker (Hono) that serves the web app's build. It gets storage (D1, KV, R2) only when a feature needs it.
- **`packages/domain`:** the game's rules, importing nothing. **`packages/app`:** use cases behind ports. **`packages/contracts`:** zod
  shapes on the wire, when there is a wire. Pinia stores hold screen state.
- **The work:** builders in worktrees, reviews before a merge, branches merged in batches with one check run, e2e once per push batch
  (skill `flags-coordinator`).

## Left out at first

Accounts and payments, an API compatibility check, and the architecture guards (`tools/architecture`). Guards get built with the first code they would protect (amended 2026-12-25:
the dependency-direction guard came late, after the architecture review found it missing; skill `flags-architecture`, "Guards").
The release script came with the first deployment (ADR 0006); the workflow with the repository on GitHub (ADR 0008).

## Consequences

- The machine is shared with other projects: heavyq's slots and the Playwright locks (`~/.cache/coord-locks`) are common to all, everything
  else has its own folder (`~/.cache/flags-coord`) and ports.
- A fix to a script that other projects use too has to be carried there by hand.

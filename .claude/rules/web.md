---
paths:
  - "apps/web/src/**"
  - "apps/web/test/**"
---

# The web app

- Read `docs/ui.md` before building or changing a screen (skill `flags-ui`).
  - Use the shared components (`presentation/components/ui/`). Never restyle one from outside; add what's missing to it, with its tests.
  - Tooltips are `v-tooltip`, never a native `title`. A child on a tablet has no hover: nothing may depend on one.
- Tailwind 4: components live in `@layer components` in `apps/web/src/styles.css`. `@apply` can't take a custom class; inline the utilities.
- In component tests (happy-dom), vueuse's `onClickOutside` never fires. Use `useEventListener(document, 'pointerdown', …)`.
- Shared fakes implement the ports: extend them when a port grows, don't write a second fake in a test.
- Every timer has an owner that ends it (the store's or composable's scope, the round). A test never waits longer to hide a stray one.
- Inline SVG flags: ids are namespaced per country, or two flags on a page take each other's gradients and clips.

<script setup lang="ts">
import { vReadable, type Reading } from '../../readAloud/readable';
import { CHOICE_CARD } from './choiceCard';
import { TINTS, type Tint } from './tints';

/**
 * A big choice: a picture (the slot) on a 4:3 stage over its name, a piece pressed as a whole, of the sizes in `CHOICE_CARD`. The stage is
 * the quiet fill, or `tint` (a game's own color). A choice of one of a set is a `SegmentedChoice`, not a row of these. Its screen sets its
 * border and its name's height (`--card-border`, `--card-caption`; `CardScreen`). The stage, not the card, clips the picture, so that
 * nothing clips the place a press stays the card's (styles.css). Held, it says its name, or `reading` where there is more to say.
 * `alone` is for the one card of its screen: its name is larger, and on a phone held sideways it stands beside the picture, in all the
 * height there is.
 */
const { label, tint, reading, alone = false } = defineProps<{ label: string; tint?: Tint; reading?: Reading; alone?: boolean }>();
</script>

<template>
  <button
    v-readable="reading ?? label"
    type="button"
    class="press-card flex w-full flex-col items-center"
    :class="{ 'alone short:h-full short:flex-row': alone }"
  >
    <span
      class="stage flex w-full items-center justify-center overflow-hidden"
      :class="[tint ? TINTS[tint] : 'bg-fill', { 'short:aspect-auto! short:h-full short:w-3/5': alone }]"
      :style="{ aspectRatio: CHOICE_CARD.picture }"
      aria-hidden="true"
      ><slot
    /></span>
    <span
      class="flex min-h-(--card-caption) w-full grow items-center justify-center px-3 py-2 text-center font-extrabold"
      :class="alone ? 'text-title short:w-auto' : 'text-label'"
      >{{ label }}</span
    >
  </button>
</template>

<style scoped>
/* The card's own corners, inside its border. */
.stage {
  --corner: calc(var(--radius-card) - var(--card-border, 2px));
  border-radius: var(--corner) var(--corner) 0 0;
}
/* `short` in styles.css, where the card's picture stands beside its name. */
@media (max-height: 30rem) and (min-width: 36rem) {
  .alone > .stage {
    border-radius: var(--corner) 0 0 var(--corner);
  }
}
</style>

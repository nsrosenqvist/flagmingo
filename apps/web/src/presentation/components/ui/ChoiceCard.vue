<script setup lang="ts">
import { vReadable, type Reading } from '../../readAloud/readable';
import { CHOICE_CARD } from './choiceCard';
import { TINTS, type Tint } from './tints';

/**
 * A big choice: a picture (the slot) on a 4:3 stage over its name, a piece pressed as a whole, of the sizes in `CHOICE_CARD`. The stage is
 * the quiet fill, or `tint` (a game's own color). A choice of one of a set is a `SegmentedChoice`, not a row of these. Its screen sets its
 * border and its name's height (`--card-border`, `--card-caption`; `CardScreen`). The stage, not the card, clips the picture, so that
 * nothing clips the place a press stays the card's (styles.css). Held, it says its name, or `reading` where there is more to say.
 */
const { label, tint, reading } = defineProps<{ label: string; tint?: Tint; reading?: Reading }>();
</script>

<template>
  <button v-readable="reading ?? label" type="button" class="press-card flex w-full flex-col items-center">
    <span
      class="stage flex w-full items-center justify-center overflow-hidden"
      :class="tint ? TINTS[tint] : 'bg-fill'"
      :style="{ aspectRatio: CHOICE_CARD.picture }"
      aria-hidden="true"
      ><slot
    /></span>
    <span class="text-label flex min-h-(--card-caption) w-full grow items-center justify-center px-3 py-2 text-center font-extrabold">{{ label }}</span>
  </button>
</template>

<style scoped>
/* The card's own corners, inside its border. */
.stage {
  border-radius: calc(var(--radius-card) - var(--card-border, 2px)) calc(var(--radius-card) - var(--card-border, 2px)) 0 0;
}
</style>

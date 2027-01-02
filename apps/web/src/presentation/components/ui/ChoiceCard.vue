<script setup lang="ts">
import type { Component } from 'vue';
import { vReadable, type Reading } from '../../readAloud/readable';
import { CHOICE_CARD } from './choiceCard';
import { TINTS, type Tint } from './tints';

/**
 * A big choice: a picture (the slot) on a 4:3 stage over its name, a piece pressed as a whole, of the sizes in `CHOICE_CARD`. The stage is
 * the quiet fill, or `tint` (a game's own color). A choice of one of a set is a `SegmentedChoice`, not a row of these. Its screen sets its
 * border and its name's height (`--card-border`, `--card-caption`; `CardScreen`). The stage, not the card, clips the picture, so that
 * nothing clips the place a press stays the card's (styles.css). Held, it says its name, or `reading` where there is more to say.
 * `alone` is for the one card of its screen: its name is larger, with an `icon` by it for a child who can't read it, and it stands `beside`
 * the picture where the screen has more room that way (`CardScreen`). On a card narrow for its name (`@max-cramped-name`, styles.css: a small
 * phone, or a large system font) the name is smaller, and a word breaks only where it is wider than the card even so.
 */
const {
  label,
  tint,
  reading,
  alone = false,
  beside = false,
} = defineProps<{ label: string; tint?: Tint; reading?: Reading; alone?: boolean; beside?: boolean; icon?: Component }>();
</script>

<template>
  <button v-readable="reading ?? label" type="button" class="press-card flex w-full items-center" :class="beside ? 'h-full' : 'flex-col'">
    <span
      class="stage flex items-center justify-center overflow-hidden"
      :class="[tint ? TINTS[tint] : 'bg-fill', beside ? 'stage-beside h-full min-w-0 flex-1' : 'w-full']"
      :style="beside ? {} : { aspectRatio: CHOICE_CARD.picture }"
      aria-hidden="true"
      ><slot
    /></span>
    <span
      class="flex min-h-(--card-caption) items-center justify-center font-extrabold"
      :class="[beside ? 'min-w-2/5' : 'w-full grow', alone ? 'text-title gap-2 px-4 py-2' : 'text-label @container']"
    >
      <component :is="icon" v-if="icon" :size="32" aria-hidden="true" class="shrink-0 fill-current" />
      <span
        class="text-center"
        :class="{
          'w-full px-3 py-2 wrap-anywhere @max-cramped-name:px-0 @max-cramped-name:text-cramped-name': !alone,
        }"
        >{{ label }}</span
      >
    </span>
  </button>
</template>

<style scoped>
/* The card's own corners, inside its border: over the name, or beside it. */
.stage {
  --corner: calc(var(--radius-card) - var(--card-border, 2px));
  border-radius: var(--corner) var(--corner) 0 0;
}
.stage-beside {
  border-radius: var(--corner) 0 0 var(--corner);
}
</style>

<script setup lang="ts">
import { computed } from 'vue';
import { useServices } from '../../services';

/**
 * A flag as large as its box allows, in its true proportions. The box is the parent's: give the parent a size. `alt` is the
 * caller's, since a name can be the answer; empty where the control around it has a name.
 *
 * `raised`: a flag shown alone, to look at and not to press (the question's flag, the model to paint), is a piece itself, with no card
 * round it: an edge that follows its shape, Nepal's too, so its own blue or white never melts into the sky, and under it a ledge of the
 * same shape (`.flag-piece`, styles.css). Its edge and ledge come out of the box before the flag takes the rest. Otherwise it lies flat
 * on what holds it, a card or a tile one can press, with a thin line round it (none round one that isn't a rectangle).
 */
const { code, alt = '', raised = false } = defineProps<{ code: string; alt?: string; raised?: boolean }>();
const { countryOf, flagUrl } = useServices().catalog;
const country = computed(() => countryOf(code));
</script>

<template>
  <span class="@container-size flex size-full items-center justify-center">
    <span
      :class="raised ? 'flag-piece relative block' : 'contents'"
      :style="{ '--ratio': country.flagRatio }"
      :data-raised="raised || undefined"
      :data-shaped="(raised && !country.flagIsRectangle) || undefined"
    >
      <img
        :src="flagUrl(code)"
        :alt="alt"
        draggable="false"
        class="block"
        :class="{ 'outline-1 outline-flag-line': !raised && country.flagIsRectangle }"
        :style="{ aspectRatio: country.flagRatio }"
      />
    </span>
  </span>
</template>

<style scoped>
img {
  width: min(100cqw, var(--ratio) * 100cqh);
}
/* The edge round the flag (1 px) and the ledge under it, kept out of the box: the flag takes what is left. */
.flag-piece {
  padding: 1px 1px calc(1px + var(--piece-depth));
}
.flag-piece img {
  width: min(100cqw - 2px, var(--ratio) * (100cqh - 2px - var(--piece-depth)));
}
</style>

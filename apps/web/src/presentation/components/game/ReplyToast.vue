<script setup lang="ts">
import { FADE_MS, type Reply } from '../../reply';

/**
 * What a tap came to ("That’s Norway.", "Pick a color first."), written for a moment as the voice says it: a player with the voice off
 * reads it there. It stands centered in the place the screen gives it (over PlayLayout's progress), so that it covers no answer and
 * no button and moves nothing; a long one wraps within that room. It takes no tap. Each reply is its own element, so one that
 * replaces a fading one stands at once, without fading in; without motion the fade is none. A screen reader hears it from the screen's
 * live region, so it is hidden from one here.
 */
const { reply } = defineProps<{ reply: Reply | null }>();
</script>

<template>
  <div class="pointer-events-none absolute flex items-center justify-center" aria-hidden="true">
    <p
      v-if="reply !== null"
      :key="reply.id"
      class="piece text-body max-w-full shrink-0 rounded-button bg-surface px-4 py-1.5 text-center font-bold text-balance text-ink transition-opacity"
      :class="{ 'opacity-0': reply.isFading }"
      :style="{ transitionDuration: `${FADE_MS}ms` }"
      data-reply
    >
      {{ reply.text }}
    </p>
  </div>
</template>

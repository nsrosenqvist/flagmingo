<script setup lang="ts">
import happy from '../../assets/mascot-happy.webp';
import standing from '../../assets/mascot-standing.webp';

/**
 * Flagmingo's flamingo (docs/adr/0004-name-and-brand.md): standing beside the name on the home screen, jumping at a round's end, where it
 * hops once, larger where there is room. A picture alone, which a screen reader passes over. Never in play: not on the map, a board or
 * the question bar, and never as an answer to a tap. Its sizes are styles.css's `mascot` tokens, in px; the files are made at twice the
 * largest by apps/web/brand/build.sh, and `width` and `height` are the files' own (test/styles.test.ts holds them together). The jumping
 * one keeps the room for its hop above itself, so no place that shows it cuts the hop's top off.
 */
const { pose } = defineProps<{ pose: 'standing' | 'happy' }>();
const POSES = {
  standing: { src: standing, width: 110, height: 112, room: '', size: 'h-mascot' },
  happy: {
    src: happy,
    width: 220,
    height: 336,
    room: 'pt-hop short:pt-hop-short roomy:pt-hop-roomy',
    size: 'h-mascot-happy origin-bottom animate-hop short:h-mascot-happy-short roomy:h-mascot-happy-roomy',
  },
} as const;
</script>

<template>
  <span class="flex shrink-0" :class="POSES[pose].room">
    <img
      :src="POSES[pose].src"
      alt=""
      :width="POSES[pose].width"
      :height="POSES[pose].height"
      draggable="false"
      class="pointer-events-none w-auto select-none"
      :class="POSES[pose].size"
      :data-mascot="pose"
    />
  </span>
</template>

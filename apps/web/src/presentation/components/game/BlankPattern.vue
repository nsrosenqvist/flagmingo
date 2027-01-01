<script setup lang="ts">
import { computed } from 'vue';

/**
 * The fill of a part not colored yet: thin slanted lines on the surface, so that it can't be taken for white, or for
 * navy in dark mode. `id` is the pattern's, unique on the page; `size` is the drawing's, in its units: there are about twelve lines across its shorter side, at any size.
 */
const { id, size } = defineProps<{ id: string; size: readonly [number, number] }>();
const unit = computed(() => Math.min(...size) / 12);
</script>

<template>
  <defs>
    <pattern :id patternUnits="userSpaceOnUse" :width="unit" :height="unit" patternTransform="rotate(45)">
      <rect :width="unit" :height="unit" class="fill-surface" />
      <line x1="0" y1="0" x2="0" :y2="unit" :stroke-width="unit / 4" class="stroke-hatch" />
    </pattern>
  </defs>
</template>

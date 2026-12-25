<script setup lang="ts">
import type { PartShape } from '@flags/domain';

/** One part of a flag to color, in the flag's own units. What it is filled and outlined with is the caller's (attributes fall through). */
const { shape } = defineProps<{ shape: PartShape }>();
</script>

<template>
  <rect v-if="shape.kind === 'rect'" :x="shape.x" :y="shape.y" :width="shape.width" :height="shape.height" />
  <circle v-else-if="shape.kind === 'circle'" :cx="shape.cx" :cy="shape.cy" :r="shape.r" />
  <polygon v-else :points="shape.points.map((point) => point.join(',')).join(' ')" />
</template>

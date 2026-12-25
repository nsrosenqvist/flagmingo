<script setup lang="ts">
import type { Component } from 'vue';

/**
 * A round button with an icon alone, a white piece (`.press-action`); `label` is its accessible name. `pressed` makes it a switch,
 * which stays white: its icon tells on from off, and in play yellow is the question's speaker's alone.
 */
const { icon, label, pressed = undefined } = defineProps<{ icon: Component; label: string; pressed?: boolean }>();
</script>

<template>
  <button
    type="button"
    :aria-label="label"
    :aria-pressed="pressed"
    class="press-action inline-flex size-target shrink-0 items-center justify-center rounded-full"
  >
    <component :is="icon" :size="24" aria-hidden="true" />
  </button>
</template>

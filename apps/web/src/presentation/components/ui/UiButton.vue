<script setup lang="ts">
import type { Component } from 'vue';
import { vReadable } from '../../readAloud/readable';

/**
 * An action: a button with words, the verb of what happens, and an icon beside them, a pill (`.press-action`). One `primary` a
 * screen at most, raspberry; `quiet` is white. `link` is no piece but underlined words in the ink, a small icon before them, for a way
 * aside that a screen offers without pressing it on the player (Settings' sources): as tall a target as the others, its focus the
 * page's ring. `busy` is while what it does is under way: dimmed like a `disabled` one, but it keeps the keyboard's focus, so the
 * caller passes over a press meanwhile. Held, it says its words.
 */
const {
  icon,
  kind = 'primary',
  disabled = false,
  busy = false,
  type = 'button',
} = defineProps<{
  icon?: Component;
  kind?: 'primary' | 'quiet' | 'link';
  disabled?: boolean;
  busy?: boolean;
  type?: 'button' | 'submit';
}>();
</script>

<template>
  <button
    v-readable
    :type="type"
    :disabled="disabled"
    :aria-disabled="busy || undefined"
    class="inline-flex min-h-target items-center disabled:opacity-50 aria-disabled:opacity-50"
    :class="
      kind === 'link'
        ? 'text-body -mx-1 gap-1.5 rounded-control px-1 font-bold text-ink'
        : ['press-action text-label justify-center gap-2 px-6 py-2 font-extrabold', { 'press-action-primary': kind === 'primary' }]
    "
    :data-kind="kind"
  >
    <component :is="icon" v-if="icon" :size="kind === 'link' ? 20 : 24" aria-hidden="true" class="shrink-0" />
    <span :class="{ 'underline decoration-2 underline-offset-4': kind === 'link' }"><slot /></span>
  </button>
</template>

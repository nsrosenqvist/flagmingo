<script setup lang="ts">
import { Check, Pointer, X } from '@lucide/vue';
import { computed } from 'vue';
import type { AnswerState } from './answerState';

/**
 * The mark that tells an option's state by its shape: a cross, a check, a pointing finger. Nothing on an open one, but its `place` where
 * a badge that came would move what is beside it.
 */
const { state, small = false, place = false } = defineProps<{ state: AnswerState; small?: boolean; place?: boolean }>();
const look = computed(
  () =>
    ({
      open: null,
      wrong: { icon: X, color: 'bg-wrong text-on-wrong' },
      found: { icon: Check, color: 'bg-right text-on-right' },
      right: { icon: Check, color: 'bg-right text-on-right' },
      hinted: { icon: Pointer, color: 'bg-hint text-on-hint' },
    })[state],
);
</script>

<template>
  <span
    v-if="look || place"
    class="inline-flex shrink-0 items-center justify-center rounded-full"
    :class="[look?.color, small ? 'size-6' : 'size-8']"
    aria-hidden="true"
  >
    <component :is="look.icon" v-if="look" :size="small ? 16 : 20" :stroke-width="3" />
  </span>
</template>

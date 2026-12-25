<script setup lang="ts">
import { useI18n } from '../../i18n';

/**
 * How far a round has come: a segment a question, the answered ones filled in sunshine. Too many to tell apart are one bar, its sunshine
 * edged in the ledge's gold as a segment's is.
 */
const { done, total } = defineProps<{ done: number; total: number }>();
const { t } = useI18n();
const MOST_SEGMENTS = 16;
</script>

<template>
  <div class="flex h-3 w-full gap-1" role="img" :aria-label="t('play.progress', { done, total })">
    <template v-if="total <= MOST_SEGMENTS">
      <span
        v-for="n in total"
        :key="n"
        class="flex-1 rounded-full border border-line-strong"
        :class="n <= done ? 'border-select-ledge bg-select' : 'bg-surface'"
      />
    </template>
    <div v-else class="w-full overflow-hidden rounded-full border border-line-strong bg-surface">
      <span class="block h-full border-r border-select-ledge bg-select" :class="{ hidden: done === 0 }" :style="{ width: `${(100 * done) / total}%` }" />
    </div>
  </div>
</template>

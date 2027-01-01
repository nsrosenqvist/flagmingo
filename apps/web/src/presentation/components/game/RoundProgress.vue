<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from '../../i18n';
import FlagImage from './FlagImage.vue';

/**
 * How far a round has come: a segment a question, the answered ones filled in sunshine. Too many to tell apart are one bar, its sunshine
 * edged in the ledge's gold as a segment's is.
 *
 * `stamps`: the countries a trip has come to, in place of the sunshine: a passport's places, in two rows where they are more than five, each
 * stamped with a flag.
 */
const { done, total, stamps = null } = defineProps<{ done: number; total: number; stamps?: readonly string[] | null }>();
const { t } = useI18n();
const MOST_SEGMENTS = 16;
const columns = computed(() => ({ gridTemplateColumns: `repeat(${total > 5 ? Math.ceil(total / 2) : total}, minmax(0, 1fr))` }));
const label = computed(() => t('play.progress', { done, total }));
</script>

<template>
  <div v-if="stamps" class="grid w-full max-w-64 gap-x-1.5 gap-y-1" :style="columns" role="img" :aria-label="label" data-stamps>
    <span v-for="n in total" :key="n" class="flex h-5 items-center justify-center">
      <span v-if="stamps[n - 1]" class="size-full animate-pop"><FlagImage :code="stamps[n - 1]!" /></span>
      <span v-else class="aspect-3/2 h-4 rounded-full border border-line-strong bg-surface" />
    </span>
  </div>
  <div v-else class="flex h-3 w-full gap-1" role="img" :aria-label="label">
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

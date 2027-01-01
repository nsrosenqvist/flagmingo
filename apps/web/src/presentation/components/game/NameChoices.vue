<script setup lang="ts">
import type { OptionView } from '@flags/domain';
import { computed, useTemplateRef } from 'vue';
import { vReadable } from '../../readAloud/readable';
import { useWording } from '../../wording';
import { answerables, NAME_LOOK } from './answerState';
import { useSize } from './boardGrid';
import StateBadge from './StateBadge.vue';

/**
 * Names to choose from, one under the other, or two by two where the board is wide and every name fits on its line in a column, its
 * badge beside it. `hinted` is the one pointed out. Where there is room (a tablet, a desk) they are larger, to stand by the large
 * picture they ask about. A wrong one goes pale and keeps its shape, so it lines up with the others. Held, a name is read and not chosen.
 */
const { options, hinted = null } = defineProps<{ options: readonly OptionView[]; hinted?: string | null }>();
const emit = defineEmits<{ choose: [code: string] }>();
const { countryLabel } = useWording();

const rows = computed(() => answerables(options, hinted));
/** A name's button but for its look, and the grid's gaps: the hidden sample of two columns has the same. */
const NAME = 'text-label flex min-h-target items-center justify-between gap-2 px-4 py-1.5 text-left font-extrabold roomy:min-h-20 roomy:px-6 roomy:text-title';
const GRID = 'grid gap-3 roomy:gap-4';
const room = useSize(useTemplateRef<HTMLElement>('room'));
/** The sample: two equal columns as wide as the widest name on one line, with a badge beside it, and the gap between them. */
const twoNeed = useSize(useTemplateRef<HTMLElement>('two'), 'border');
/** Two columns fit where the sample fits across the board; until both are measured, they are taken to. */
const twoFit = computed(() => room.value === null || twoNeed.value === null || twoNeed.value.width <= room.value.width);
</script>

<template>
  <div ref="room" class="@container relative">
    <div :class="[GRID, { '@xl:grid-cols-2': twoFit }]">
      <button
        v-for="row in rows"
        :key="row.code"
        v-readable="countryLabel(row.code)"
        type="button"
        class="press-card"
        :class="[NAME, NAME_LOOK[row.state]]"
        :data-state="row.state"
        :disabled="!row.active"
        @click="emit('choose', row.code)"
      >
        <span>{{ countryLabel(row.code) }}</span>
        <StateBadge :state="row.state" />
      </button>
    </div>
    <div class="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden" aria-hidden="true">
      <div ref="two" class="w-max grid-cols-2" :class="GRID" data-two-columns>
        <span v-for="row in rows" :key="row.code" class="border-2" :class="NAME">
          <span>{{ countryLabel(row.code) }}</span>
          <StateBadge state="wrong" />
        </span>
      </div>
    </div>
  </div>
</template>

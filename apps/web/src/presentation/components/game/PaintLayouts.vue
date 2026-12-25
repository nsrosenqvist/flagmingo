<script setup lang="ts">
import type { LayoutView } from '@flags/domain';
import { useId } from 'vue';
import { useI18n } from '../../i18n';
import { asLabel, layoutName } from '../../wording';
import { ANSWER_LOOK } from './answerState';
import BlankPattern from './BlankPattern.vue';
import { blankCards } from './flagChoices';
import PaintShape from './PaintShape.vue';
import StateBadge from './StateBadge.vue';
import TileBoard from './TileBoard.vue';

/**
 * What a flag might look like, blank, to choose from before coloring it: one of them is the flag's. They are laid out as flags to choose
 * from are, each card in the flag's own proportions. Each is named by what it shows; a wrong one fades and says so, the right one is
 * cheered for a moment before the coloring starts.
 */
const { layouts, size } = defineProps<{ layouts: readonly LayoutView[]; size: readonly [number, number] }>();
const emit = defineEmits<{ choose: [index: number] }>();
const { t } = useI18n();
const blank = useId();

function labelOf({ kind, state }: LayoutView): string {
  const name = asLabel(layoutName(kind));
  return state === 'wrong' ? t('play.wrongLayout', { name }) : name;
}
</script>

<template>
  <TileBoard v-slot="{ item: layout, index, place }" :items="layouts" :cards="blankCards(layouts.length, size[0] / size[1])">
    <button
      type="button"
      class="press-card relative flex min-w-0 items-center justify-center"
      :class="ANSWER_LOOK[layout.state]"
      :style="place"
      :data-state="layout.state"
      :data-layout="layout.kind"
      :aria-label="labelOf(layout)"
      :disabled="!layout.active"
      @click="emit('choose', index)"
    >
      <svg :viewBox="`0 0 ${size[0]} ${size[1]}`" class="block size-full overflow-visible" aria-hidden="true">
        <BlankPattern :id="`${blank}-${index}`" :size />
        <PaintShape
          v-for="(shape, part) in layout.shapes"
          :key="part"
          :shape
          :fill="`url(#${blank}-${index})`"
          stroke-width="2"
          vector-effect="non-scaling-stroke"
          stroke-linejoin="round"
          class="stroke-line-strong"
        />
        <rect :width="size[0]" :height="size[1]" fill="none" vector-effect="non-scaling-stroke" stroke-width="1" class="stroke-flag-line" />
      </svg>
      <StateBadge :state="layout.state" class="absolute -top-2 -right-2" />
    </button>
  </TileBoard>
</template>

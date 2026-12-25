<script setup lang="ts">
import type { OptionView } from '@flags/domain';
import { computed } from 'vue';
import { useI18n } from '../../i18n';
import { useWording } from '../../wording';
import { ANSWER_LOOK, answerables, type AnswerState } from './answerState';
import { flagCards } from './flagChoices';
import FlagImage from './FlagImage.vue';
import StateBadge from './StateBadge.vue';
import TileBoard from './TileBoard.vue';

/**
 * Flags to choose from, filling the board: 2, 3, 4 or 6 of them. `hinted` is the one pointed out. A wrong one sinks and says whose flag it
 * is under it, the name the reply says.
 */
const { options, hinted = null } = defineProps<{ options: readonly OptionView[]; hinted?: string | null }>();
const emit = defineEmits<{ choose: [code: string] }>();
const { t } = useI18n();
const { countryLabel } = useWording();

const tiles = computed(() => answerables(options, hinted).map((tile, index) => ({ ...tile, label: labelOf(tile.code, tile.state, index + 1) })));

/** An open flag is a number to a screen reader: its name is the answer. */
function labelOf(code: string, state: AnswerState, n: number): string {
  if (state === 'open') return t('play.flag', { n });
  if (state === 'hinted') return t('play.hintFlag', { n });
  const key = { wrong: 'play.wrongFlag', found: 'play.foundFlag', right: 'play.rightFlag' } as const;
  return t(key[state], { name: countryLabel(code) });
}
</script>

<template>
  <TileBoard v-slot="{ item: tile, place }" :items="tiles" :cards="flagCards(tiles.length)" :key-of="(tile) => tile.code">
    <button
      type="button"
      class="press-card relative flex min-w-0 flex-col items-center gap-1"
      :class="ANSWER_LOOK[tile.state]"
      :style="place"
      :data-state="tile.state"
      :aria-label="tile.label"
      :disabled="!tile.active"
      @click="emit('choose', tile.code)"
    >
      <span class="min-h-0 w-full flex-1"><FlagImage :code="tile.code" /></span>
      <span v-if="tile.state === 'wrong'" class="text-body max-w-full font-extrabold text-balance wrap-break-word" data-name>{{
        countryLabel(tile.code)
      }}</span>
      <StateBadge :state="tile.state" class="absolute -top-2 -right-2" />
    </button>
  </TileBoard>
</template>

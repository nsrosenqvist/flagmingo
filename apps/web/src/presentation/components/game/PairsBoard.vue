<script setup lang="ts">
import type { CardView } from '@flags/domain';
import { computed, onMounted, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from '../../i18n';
import { useWording } from '../../wording';
import { TARGET, type Size } from './boardGrid';
import { namesLeast } from './nameFit';
import { NAME_LINES, NAME_TYPE, PAIRS_INSET, pairsCards } from './pairsBoard';
import FlagImage from './FlagImage.vue';
import StateBadge from './StateBadge.vue';
import TileBoard from './TileBoard.vue';

/**
 * Cards to turn over, 6, 12 or 18, as large as the board allows. Cards keep their places; one that is up or matched doesn't respond.
 * A card that is down carries its country: nothing in the page may tell which.
 */
const { cards, dealt } = defineProps<{
  cards: readonly CardView[];
  /** Every country the level can deal, by code: a card with a name has room for the longest of theirs. */
  dealt: readonly string[];
}>();
const emit = defineEmits<{ turn: [index: number] }>();
const { t } = useI18n();
const { countryLabel, hyphenatedLabel, hyphenatedLabels } = useWording();

// A round with names lays its cards out for the longest name the level can deal, not this round's, so every round has the same rows.
const sample = useTemplateRef<HTMLElement>('sample');
const fontsLoaded = shallowRef(false);
onMounted(() => void document.fonts?.ready.then(() => (fontsLoaded.value = true)));
const named = computed(() => cards.some((card) => card.face === 'name'));
const least = computed<Size>(() => {
  void fontsLoaded.value;
  if (!named.value || sample.value === null) return TARGET;
  const names = namesLeast(sample.value, hyphenatedLabels(dealt), NAME_LINES, PAIRS_INSET);
  return { width: Math.max(TARGET.width, names.width), height: Math.max(TARGET.height, names.height) };
});

function labelOf({ code, state }: CardView, index: number): string {
  if (state === 'down') return t('play.card', { n: index + 1 });
  return state === 'matched' ? t('play.foundFlag', { name: countryLabel(code) }) : countryLabel(code);
}
</script>

<template>
  <div class="relative size-full">
    <span ref="sample" class="invisible absolute" :class="NAME_TYPE" aria-hidden="true" />
    <TileBoard v-slot="{ item: card, index, place }" :items="cards" :cards="pairsCards(cards.length, least)">
      <button
        type="button"
        class="playing-card"
        :class="{ 'animate-turn': card.state !== 'down' }"
        :style="place"
        :data-state="card.state"
        :aria-label="labelOf(card, index)"
        :disabled="card.state !== 'down'"
        @click="emit('turn', index)"
      >
        <template v-if="card.state !== 'down'">
          <FlagImage v-if="card.face === 'flag'" :code="card.code" />
          <span v-else class="text-center" :class="NAME_TYPE">{{ hyphenatedLabel(card.code) }}</span>
          <StateBadge v-if="card.state === 'matched'" state="found" small class="absolute -top-1.5 -right-1.5" />
        </template>
      </button>
    </TileBoard>
  </div>
</template>

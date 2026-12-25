<script setup lang="ts">
import { playPairs, type GameChoice } from '@flags/app';
import { computed } from 'vue';
import FoundFlags from '../../components/game/FoundFlags.vue';
import PairsBoard from '../../components/game/PairsBoard.vue';
import { currentLocale, useI18n } from '../../i18n';
import { useSession } from '../../session';
import PlayLayout from '../PlayLayout.vue';

/** A game of pairs. The bar holds what was said last, or the game's name (`asked`): a card shows a flag, and only the voice would tell whose. */
const { choice } = defineProps<{ choice: GameChoice }>();
const emit = defineEmits<{ again: [] }>();
const { t } = useI18n();
const { session, view, said, asked } = useSession((ports) => playPairs({ ...choice, locale: currentLocale() }, ports));

const progress = computed(() => ({ done: view.value.matched.length, total: view.value.pairs }));
const score = computed(() => (view.value.turns === null ? null : t('play.turns', { n: view.value.turns })));
</script>

<template>
  <PlayLayout v-if="view.over" :said><FoundFlags :codes="view.matched" :score @again="emit('again')" /></PlayLayout>
  <PlayLayout v-else :asked :said :progress @say="session.repeat()">
    <div class="mx-auto h-full max-w-5xl"><PairsBoard :cards="view.cards" :dealt="session.dealt" @turn="session.tap($event)" /></div>
  </PlayLayout>
</template>

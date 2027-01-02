<script setup lang="ts">
import type { GameChoice } from '@flags/app';
import { definitionOf, type ModeId } from '@flags/domain';
import { computed, ref } from 'vue';
import { useServices } from '../services';
import { useSettingsStore } from '../stores/settings';
import ExplorePlay from './play/ExplorePlay.vue';
import PaintPlay from './play/PaintPlay.vue';
import PairsPlay from './play/PairsPlay.vue';
import QuestionsPlay from './play/QuestionsPlay.vue';
import TravelPlay from './play/TravelPlay.vue';

/** A game's screen: each way to play has its own. Playing again is a new one, which needn't say what game it is. */
const { mode, region } = defineProps<{ mode: ModeId; region: string }>();
const { levelOf, home } = useSettingsStore();
const level = levelOf(mode);
const place = useServices().catalog.regionOf(region);
const { play } = definitionOf(mode, level)!;
const rounds = ref(0);
/** What every game starts from; a game is played again with the same, but for the first round's opening. */
const choice = computed<GameChoice>(() => ({ level, region: place, home, firstRound: rounds.value === 0 }));
</script>

<template>
  <ExplorePlay v-if="play === 'explore'" :region="place" />
  <PairsPlay v-else-if="play === 'pairs'" :key="rounds" :choice @again="rounds++" />
  <PaintPlay v-else-if="play === 'paint'" :key="`paint ${rounds}`" :choice @again="rounds++" />
  <TravelPlay v-else-if="play === 'travel'" :key="`travel ${rounds}`" :choice @again="rounds++" />
  <QuestionsPlay v-else :key="`questions ${rounds}`" :mode :choice @again="rounds++" />
</template>

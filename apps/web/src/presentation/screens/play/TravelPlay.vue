<script setup lang="ts">
import { FLIGHT_MS, playTravel, type GameChoice } from '@flags/app';
import { computed } from 'vue';
import FoundFlags from '../../components/game/FoundFlags.vue';
import { useMedia } from '../../desk';
import { turnedTo } from '../../map/oneWorld';
import QuizMap from '../../map/QuizMap.vue';
import { useServices } from '../../services';
import { useSession } from '../../session';
import { firstTryLine } from '../../wording';
import PlayLayout from '../PlayLayout.vue';
import { travelBoardOf } from './travelBoard';

/**
 * A trip on the map: a red dot flies to the country pressed. The bar asks where to, with the country's flag; the flags of the countries it
 * came to are stamped where other games show their progress, and the end shows them all.
 */
const { choice } = defineProps<{ choice: GameChoice }>();
const emit = defineEmits<{ again: [] }>();
const { catalog, deviceRegion } = useServices();
/** As the game opens: a trip doesn't change halfway. */
const still = useMedia('(prefers-reduced-motion: reduce)').value;
const { session, view, said, asked } = useSession((ports) => playTravel({ ...choice, own: deviceRegion, flies: !still }, ports));

/** A map of the whole world has home in its middle, so that the way there and back never runs off its edge. */
const bounds = turnedTo(choice.region.bounds, catalog.countryOf(view.value.start).center[0]);
const board = computed(() => travelBoardOf(view.value, FLIGHT_MS));
const progress = computed(() => ({ done: view.value.stops.length, total: view.value.total, stamps: view.value.stops }));
const score = computed(() => firstTryLine(view.value.firstTry, view.value.total));

/** A press while the traveler flies, or has just landed, goes on: the session knows when it is too soon. */
function tapMap(code: string | null): void {
  if (view.value.stage !== 'asking') session.next();
  else if (code !== null) session.tap(code);
}
</script>

<template>
  <PlayLayout v-if="view.stage === 'over'" :said><FoundFlags :codes="view.stops" :score @again="emit('again')" /></PlayLayout>
  <PlayLayout v-else :asked :flag="view.question?.code ?? null" :said :progress wide @say="session.repeat()">
    <QuizMap
      :bounds
      :states="board.states"
      :lit="board.lit"
      :flagged="board.flagged"
      :traveler="board.traveler"
      :frame="view.frame"
      :asked="view.question?.code ?? view.start"
      motion="returns"
      @tap="tapMap"
    />
  </PlayLayout>
</template>

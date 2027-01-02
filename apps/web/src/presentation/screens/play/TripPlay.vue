<script setup lang="ts">
import { playTravel, TRIP_TIMES, type GameChoice } from '@flags/app';
import type { MapSize } from '@flags/domain';
import { PlaneTakeoff } from '@lucide/vue';
import { computed, nextTick, onMounted, useTemplateRef, watch } from 'vue';
import { useSize } from '../../components/game/boardGrid';
import FoundFlags from '../../components/game/FoundFlags.vue';
import { useReadyFlags } from '../../components/game/readyFlags';
import UiButton from '../../components/ui/UiButton.vue';
import { useMedia } from '../../desk';
import { useI18n } from '../../i18n';
import { turnedTo } from '../../map/oneWorld';
import { mapIn } from '../../map/mapRoom';
import QuizMap from '../../map/QuizMap.vue';
import { useServices } from '../../services';
import { useSession } from '../../session';
import { firstTryLine } from '../../wording';
import PlayLayout from '../PlayLayout.vue';
import { travelBoardOf } from './travelBoard';

/**
 * A trip on the map: a red dot flies to the country asked for. The bar asks where to, by the country's flag, its name or both. On
 * hard the bar is a ticket to remember, and turned over it fills with the flags again as they are reached; while it is up, a button on
 * the map, where there is nothing to press yet, turns it over.
 */
const { choice, map } = defineProps<{ choice: GameChoice; map: MapSize }>();
const emit = defineEmits<{ again: [] }>();
const { t } = useI18n();
const { catalog, deviceRegion } = useServices();
/** As the game opens: a trip doesn't change halfway. */
const still = useMedia('(prefers-reduced-motion: reduce)').value;
const { session, view, said, asked } = useSession((ports) => playTravel({ ...choice, own: deviceRegion, flies: !still, map }, ports));

const ahead = session.askedAhead;
const room = useTemplateRef<HTMLElement>('room');
/** The bar takes the height of the trip's longest line as it is mounted, in the font it is written in: only then is the map's size known, before it is drawn. */
onMounted(async () => {
  await document.fonts?.ready;
  await nextTick();
  if (room.value !== null) session.laidOut(mapIn(room.value.getBoundingClientRect()));
});
/** A turned phone: the countries lit up stay, and the next are chosen for the map as it is then. */
const size = useSize(room);
watch(size, (now) => now && session.onMap(mapIn(now)));
/** A map of the whole world has the start in its middle, so that an easy trip, which stays near it, never runs off its edge. */
const bounds = turnedTo(choice.region.bounds, catalog.countryOf(view.value.start).center[0]);
const board = computed(() => travelBoardOf(view.value, TRIP_TIMES.flight));
const progress = computed(() => ({ done: view.value.stops.length, total: view.value.total }));
const flag = computed(() => (view.value.question?.showsFlag ? view.value.question.code : null));
/** The bar shows the country's flag as the traveler lands, also where the question had none; a ticket turned up shows all of its own. */
useReadyFlags(() => [view.value.question?.code, ...(view.value.ticket?.places ?? []).map((place) => place.flag)].filter((code) => code != null));
const score = computed(() => firstTryLine(view.value.firstTry, view.value.total));

/** A press while the traveler flies, or has just landed, goes on: the session knows when it is too soon. */
function tapMap(code: string | null): void {
  if (view.value.stage !== 'asking') session.next();
  else if (code !== null) session.tap(code);
}
</script>

<template>
  <PlayLayout v-if="view.stage === 'over'" :said><FoundFlags :codes="view.found" :score @again="emit('again')" /></PlayLayout>
  <PlayLayout v-else :asked :flag :ticket="view.ticket" :ahead :said :progress wide @say="session.repeat()">
    <div ref="room" class="relative size-full">
      <QuizMap
        :bounds
        :states="board.states"
        :lit="board.lit"
        :flagged="board.flagged"
        :traveler="board.traveler"
        :frame="view.frame"
        :asked="view.question?.code"
        :motion="view.map"
        :ringed="choice.region.countries"
        @tap="tapMap"
      />
      <div v-if="view.ticket?.isUp" class="play-bars absolute inset-x-0 bottom-6 flex justify-center short:bottom-4">
        <UiButton class="text-bar-label!" :icon="PlaneTakeoff" @click="session.repeat()">{{ t('play.takeOff') }}</UiButton>
      </div>
    </div>
  </PlayLayout>
</template>

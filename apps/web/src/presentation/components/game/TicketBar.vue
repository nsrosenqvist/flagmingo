<script setup lang="ts">
import type { TripView } from '@flags/domain';
import { computed, useTemplateRef } from 'vue';
import { useI18n } from '../../i18n';
import { vReadable } from '../../readAloud/readable';
import type { Words } from '../../wording';
import FlagImage from './FlagImage.vue';
import { useSteadyHeight, type BarLine } from './steadyHeight';

/**
 * A trip's ticket, in the question's place (`QuestionBar`): what to do, and under it the flags to fly to, in order. Turned over, a place
 * is a card's back with its number, and nothing in the page tells which flag it hides; one that was reached shows it. The next place has
 * a sunshine band round it: a ring drawn on the card's own edge, so that it is as wide at the corners; its color lies under
 * the card too, or the white behind would show between the two. A press turns the ticket, over or up again; a hold only
 * says its line.
 *
 * It has no ring while the browser waits for a first tap to speak (`QuestionBar`'s `nudge`): that would invite a press which turns the flags
 * away, and a look at them again costs the first try. Any press lets the game speak, "Fly!" too.
 *
 * It keeps its height as it is turned and its places are reached, whichever of its lines (`among`) is the longest, so that the map under it
 * stands still (`useSteadyHeight`). Three flags share the bar of the narrowest phone.
 */
const { words, ticket, among = [] } = defineProps<{ words: Words; ticket: NonNullable<TripView['ticket']>; among?: readonly BarLine[] }>();
const emit = defineEmits<{ say: [] }>();
const { t } = useI18n();
const steady = useSteadyHeight(useTemplateRef<HTMLElement>('bar'), () => among);
/** While every flag is up they are all the same to look at: only on the way is one of them the next. */
const isNext = (state: string): boolean => state === 'next' && !ticket.isUp;
const columns = computed(() => ({ gridTemplateColumns: `repeat(${ticket.places.length}, minmax(0, calc(22 * var(--spacing))))` }));
</script>

<template>
  <button
    ref="bar"
    v-readable="words.heard"
    type="button"
    class="press-card flex w-full flex-col justify-center gap-2 p-3 text-center short:gap-1 short:p-2"
    :style="steady"
    :aria-label="`${words.heard} ${t('play.turnTicket')}`"
    data-ticket
    @click="emit('say')"
  >
    <span class="text-question min-h-[1lh] leading-tight font-bold text-balance wrap-anywhere" data-question>{{ words.shown }}</span>
    <span class="grid justify-center gap-2" :style="columns">
      <span v-for="({ flag, state }, index) in ticket.places" :key="index" class="h-13 p-1 short:h-11" :data-place="state">
        <span class="block size-full rounded-control" :class="{ 'ring-4 ring-select-ledge': isNext(state), 'bg-select-ledge': isNext(state) && flag === null }">
          <span v-if="flag !== null" class="block size-full" :class="{ 'animate-pop': !ticket.isUp, 'p-1': isNext(state) }"
            ><FlagImage :code="flag" :alt="t('play.questionFlag')"
          /></span>
          <span v-else class="text-label flex size-full items-center justify-center rounded-control bg-card-back font-extrabold text-on-card-back">{{
            index + 1
          }}</span>
        </span>
      </span>
    </span>
  </button>
</template>

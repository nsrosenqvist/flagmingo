<script setup lang="ts">
import { Volume2 } from '@lucide/vue';
import { useTemplateRef } from 'vue';
import { useI18n } from '../../i18n';
import { vReadable } from '../../readAloud/readable';
import type { Words } from '../../wording';
import FlagImage from './FlagImage.vue';
import { useSteadyHeight, type BarLine } from './steadyHeight';

/**
 * The question, in the same place in every mode: the speaker, what is asked, and the flag when it is part of it, centered in the bar, and
 * nothing else. The question keeps the room of two lines on every screen, so the bar is as high for a short question as for a long one
 * and the board under it stands still. What an answer came to is said, not written here: a screen reader hears it from `PlayLayout`'s
 * live region. A press says the question again, and so does a hold.
 *
 * The question is written with a long country name breakable at a syllable (`words.shown`, "Centralafri-kanska") and read out whole
 * (`words.heard`), where a language may say more than the bar has room for. Where the bar is cramped for its own text (`@max-cramped-question`, styles.css: a large system font): the
 * speaker, and the flag where there is one, take the top row and the question the whole width under them, its other words broken where
 * the language hyphenates them, and the bar grows for its lines. A word wider than its room even so breaks anywhere: every letter stays
 * in the bar, none is cut off or hidden under the flag.
 *
 * `nudge`: the question waits for the player's first tap to be said (a browser's page opened by its address or loaded again), so the
 * speaker nudges with the ring of what is there to press, until a tap anywhere lets it speak.
 *
 * `among`: all the game may come to ask, where the map under the bar is to stand still however long a name is: the bar then keeps the
 * height of the longest (`useSteadyHeight`).
 */
const { words, flag = null, nudge = false, among = [] } = defineProps<{ words: Words; flag?: string | null; nudge?: boolean; among?: readonly BarLine[] }>();
const emit = defineEmits<{ say: [] }>();
const { t } = useI18n();
const FLAG_PLACE = 'col-start-3 row-start-1 h-12 w-18 @max-cramped-question:col-start-2 @max-cramped-question:justify-self-end';
const steady = useSteadyHeight(useTemplateRef<HTMLElement>('bar'), () => among, FLAG_PLACE);
</script>

<template>
  <button
    ref="bar"
    v-readable="words.heard"
    type="button"
    class="press-card text-question @container grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-3 p-3 text-left short:py-(--bar-pad,calc(var(--bar-rem)*0.75))"
    :style="steady"
    :aria-label="`${words.heard} ${t('play.sayAgain')}`"
    @click="emit('say')"
  >
    <span
      class="col-start-1 row-start-1 inline-flex size-12 items-center justify-center @max-cramped-question:min-h-target @max-cramped-question:min-w-target rounded-full bg-select text-on-select"
      :class="{ 'animate-nudge ring-4 ring-hint': nudge }"
      data-say
    >
      <Volume2 :size="32" aria-hidden="true" />
    </span>
    <span
      class="text-question col-start-2 row-start-1 flex min-h-[2lh] items-center font-bold text-balance wrap-anywhere @max-cramped-question:col-span-full @max-cramped-question:col-start-1 @max-cramped-question:row-start-2 @max-cramped-question:hyphens-auto"
      data-question
      >{{ words.shown }}</span
    >
    <span v-if="flag !== null" :class="FLAG_PLACE" data-flag><FlagImage :code="flag" :alt="t('play.questionFlag')" /></span>
  </button>
</template>

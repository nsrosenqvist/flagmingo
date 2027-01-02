<script setup lang="ts">
import { playRound, type GameChoice } from '@flags/app';
import type { ModeId } from '@flags/domain';
import { computed, ref, watch } from 'vue';
import FlagChoices from '../../components/game/FlagChoices.vue';
import FlagImage from '../../components/game/FlagImage.vue';
import FoundFlags from '../../components/game/FoundFlags.vue';
import NameChoices from '../../components/game/NameChoices.vue';
import TypedAnswer from '../../components/game/TypedAnswer.vue';
import { currentLocale, useI18n } from '../../i18n';
import { cannotDraw, type MapState } from '../../map/mapLoading';
import QuizMap from '../../map/QuizMap.vue';
import { useSession } from '../../session';
import { unreachable } from '../../unreachable';
import { firstTryLine, useWording } from '../../wording';
import PlayLayout from '../PlayLayout.vue';
import { boardOf, mapStatesOf, type BoardLayout } from './questionBoard';

/** A round of questions, in every mode that asks them: what the question shows and how it is answered decide the board. */
const { mode, choice } = defineProps<{ mode: ModeId; choice: GameChoice }>();
const emit = defineEmits<{ again: [] }>();
/**
 * A picture with options: over them on a phone, beside them on a wide or a sideways screen. Beside them, the picture's top is the
 * first option's, so the room under the question is the same on both sides: a flag hangs from its box's top there (`HANG`).
 */
const BESIDE = 'max-w-6xl grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-1 short:grid-cols-2 short:grid-rows-1';
/** Where the picture stands beside the options (`BESIDE`'s variants), a flag hangs from its box's top rather than its middle. */
const HANG = 'short:items-start lg:items-start';

const { t } = useI18n();
const { sentenceName } = useWording();
const { session, view, said, asked } = useSession((ports) => playRound({ ...choice, mode, locale: currentLocale() }, ports));

const question = computed(() => view.value.question);
const answered = computed(() => view.value.answered?.code ?? null);
const hinted = computed(() => (question.value?.hint ? question.value.code : null));
/** What the board shows besides the words, and where the question is answered: the template draws a branch for each surface. */
const board = computed(() => (question.value === null ? null : boardOf(question.value)));
/** How each country on the map stands. */
const states = computed(() => mapStatesOf(view.value));
/** The map beside the options says which country it shows where the question names it. */
const mapLabel = computed(() => {
  if (question.value === null) return undefined;
  return question.value.named ? t('play.mapOf', { name: sentenceName(question.value.code) }) : t('play.mapLit');
});
/**
 * Options that wait for their map: one that can't be drawn keeps them off, as in a game on the map. They look off while they wait, faded
 * as a disabled control is: at once where the map can't come, after the spinner's half second while it loads, so a map that comes
 * quickly doesn't flicker them.
 */
const mapState = ref<MapState>('loading');
const canAnswer = computed(() => !board.value?.waitsForMap || mapState.value === 'drawn');
/** The options were faded at once, as the map couldn't come: another try keeps them so, rather than brighten them for half a second. */
const faded = ref(false);
watch(mapState, (now) => {
  if (now === 'drawn') faded.value = false;
  else if (cannotDraw(now)) faded.value = true;
});
/**
 * The board's layout, and its picture's box: flags fill the room they get; names and a field take what they need. A flag over names on
 * an upright tablet is not as tall as the room, which would leave sky over and under it, but in a 3:2 box, the two together in the
 * middle, and where they are taller than the room it is the flag that gets smaller; a map over names keeps the room.
 */
const LAYOUTS: Record<BoardLayout, { readonly board: string; readonly picture: string }> = {
  options: { board: 'max-w-5xl grid-rows-[minmax(0,1fr)]', picture: '' },
  'picture-over-flags': { board: `${BESIDE} grid-rows-[minmax(0,3fr)_minmax(0,2fr)]`, picture: '' },
  'picture-beside-words': { board: `${BESIDE} grid-rows-[minmax(var(--least-picture,0px),1fr)_auto]`, picture: '' },
  'flag-over-words': {
    board: `${BESIDE} grid-rows-[minmax(var(--least-picture,0px),1fr)_auto] roomy:max-lg:flex roomy:max-lg:flex-col roomy:max-lg:justify-center`,
    picture: 'roomy:max-lg:aspect-3/2 roomy:max-lg:h-auto roomy:max-lg:min-h-(--least-picture,0px) roomy:max-lg:shrink-(--picture-shrink,1)',
  },
};

/**
 * Over names, which scroll where they must, a picture is never so low that the country on it can't be made out: 88 px, more at a large
 * font. On an upright tablet, where a flag keeps its shape, the flag gives way and not the names (`--picture-shrink`).
 */
const LEAST_PICTURE = '[--least-picture:clamp(88px,20vh,5.5rem)] [--picture-shrink:999999]';

/** A tap on the board, once the question is answered: the round knows when it is too soon to go on. */
function goOn(): void {
  session.next();
}

function tapMap(code: string | null): void {
  if (answered.value !== null) goOn();
  else if (code !== null) session.tap(code);
}

const score = computed(() => firstTryLine(view.value.firstTry, view.value.total));
</script>

<template>
  <PlayLayout v-if="question === null || board === null" :said>
    <FoundFlags :codes="view.found.map(({ code }) => code)" :score @again="emit('again')" />
  </PlayLayout>
  <PlayLayout
    v-else
    :asked
    :flag="board.beside"
    :said
    :progress="view"
    :wide="board.surface === 'map'"
    :list="board.surface === 'names'"
    @say="session.repeat()"
  >
    <QuizMap v-if="board.surface === 'map'" :bounds="choice.region.bounds" :states :motion="board.map" :asked="question.code" @tap="tapMap" />
    <div v-else class="relative h-full">
      <div class="mx-auto grid h-full gap-4" :class="[LAYOUTS[board.layout].board, board.surface === 'names' && LEAST_PICTURE]">
        <div v-if="board.picture" class="h-full min-h-0" :class="LAYOUTS[board.layout].picture">
          <QuizMap
            v-if="board.picture.kind === 'place'"
            :bounds="choice.region.bounds"
            :states
            :lit="[question.code]"
            :motion="board.picture.map"
            :asked="question.code"
            :label="mapLabel"
            @tap="tapMap(null)"
            @state="mapState = $event"
          />
          <FlagImage v-else :code="question.code" :alt="t('play.questionFlag')" raised :class="HANG" />
        </div>
        <fieldset
          :disabled="!canAnswer"
          class="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] transition-opacity"
          :class="{ 'opacity-40': !canAnswer, 'animate-dim': !canAnswer && !faded }"
        >
          <TypedAnswer v-if="board.surface === 'field'" :missed="question.missedText" :right="answered" :hinted @answer="session.type($event)" @next="goOn" />
          <NameChoices v-else-if="board.surface === 'names'" :options="question.options" :hinted @choose="session.tap($event)" />
          <FlagChoices v-else-if="board.surface === 'flags'" :options="question.options" :hinted @choose="session.tap($event)" />
          <template v-else>{{ unreachable(board.surface) }}</template>
        </fieldset>
      </div>
      <!-- A tap anywhere goes on, where the answer does (a written one goes on with its own button). -->
      <button v-if="answered !== null && board.tapGoesOn" type="button" class="absolute inset-0" :aria-label="t('play.next')" @click="goOn" />
    </div>
  </PlayLayout>
</template>

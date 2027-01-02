<script setup lang="ts">
import { ArrowLeft, Volume2, VolumeOff } from '@lucide/vue';
import type { AskedAhead, Line } from '@flags/app';
import type { TripView } from '@flags/domain';
import { computed, onMounted, ref } from 'vue';
import QuestionBar from '../components/game/QuestionBar.vue';
import ReplyToast from '../components/game/ReplyToast.vue';
import RoundProgress from '../components/game/RoundProgress.vue';
import TicketBar from '../components/game/TicketBar.vue';
import IconButton from '../components/ui/IconButton.vue';
import { useI18n } from '../i18n';
import { useNavigation } from '../navigation';
import { useReply } from '../reply';
import { useSettingsStore } from '../stores/settings';
import { useVisibleArea } from '../visibleArea';
import { useVoice } from '../voice';
import { useWording } from '../wording';

/**
 * A screen in play: the way out, how far the round has come, the sound's switch and the question, in the same places in every mode,
 * and the board (the slot) in all the room that is left. On a phone held sideways they share one line; over its keyboard there is only
 * room for the question. `asked` is what the question bar holds, the session's own (`GameSession.asked`), worded here and nowhere else.
 * `said` is what the game said last: a screen reader reads it where the game's own voice isn't heard, and what a tap came to is written
 * for a moment over the progress (`REPLY_PLACE`), and moves nothing. On a desk the bars and the board share the screen's width, their
 * edges in line, unless the board is `wide`: a map takes the whole screen, and its bars go with it.
 */
const {
  asked = null,
  flag = null,
  ticket = null,
  progress = null,
  said = [],
  wide = false,
  ahead = [],
  list = false,
} = defineProps<{
  asked?: readonly Line[] | null;
  flag?: string | null;
  /** A trip's ticket, which then is the question bar (`TicketBar`). */
  ticket?: TripView['ticket'];
  progress?: { readonly done: number; readonly total: number } | null;
  said?: readonly Line[];
  wide?: boolean;
  /** All the bar may come to hold, where its height is to stay as it is (`QuestionBar`'s `among`). */
  ahead?: readonly AskedAhead[];
  /** The board is a list, which sideways needs all the height: the bar gives way (`LIST_PAD`, `LIST_PROGRESS`). */
  list?: boolean;
}>();
const emit = defineEmits<{ say: [] }>();
const { t } = useI18n();
const { heardLines, shownLines, wordsOf } = useWording();
const navigation = useNavigation();
const settings = useSettingsStore();
const { isHeard, waitsForTap } = useVoice();
const visibleArea = useVisibleArea();
// Words that were there before the region was aren't read.
const isOpen = ref(false);
onMounted(() => (isOpen.value = true));
const announced = computed(() => (isOpen.value && !isHeard.value ? heardLines(said) : ''));
const reply = useReply(() => said);
/** The question bar's words, as it shows them and as the voice says them. */
const question = computed(() => (asked === null ? null : wordsOf(asked)));
const among = computed(() => ahead.map(({ lines, hasFlag }) => ({ shown: shownLines(lines), hasFlag })));
/**
 * The progress's place, which is the reply's too: in the bar's row, between the way out and the buttons, the whole row high. Over the
 * keyboard, where the bar is the question alone, the progress hides and the place is a line just under the bar, over the board's
 * picture: the field the player writes in is at the board's foot.
 */
const PROGRESS_PLACE =
  'relative flex min-w-0 flex-1 items-center justify-center self-stretch short:order-1 typing:absolute typing:inset-x-4 typing:top-full typing:mt-1';
/**
 * The progress's room beside a question, sideways. On a phone narrower than 576 px it is what a question on one row with its speaker
 * leaves (it takes 320 px, the buttons and gaps 180), and the progress shows where its segments have room in it.
 */
const PROGRESS_ROOM = 'short:max-w-40 max-[575.98px]:short:max-w-[calc(100vw-500px)]';
/** Over a `list` it gives way under 620 px already, on a low screen: the speaker would stand over the question, two rows high. */
const LIST_PROGRESS = '[@media(max-width:619.98px)_and_(max-height:420px)]:short:max-w-[calc(100vw-500px)]';
/** The question's padding over and under its words on a phone held sideways, over a `list`: 12 px where the screen is 338 px high, 3 at 320. */
const LIST_PAD = '[--bar-pad:clamp(3px,(100dvh-314px)/2,12px)]';
/**
 * The reply over the progress, hung from the top of its place and growing down, over the board's edge, never off the screen. It never
 * reaches a button: sideways, where the question shares the row and the progress has little room, a long name grows back over the end
 * of the question's card, whose words seldom reach it there, and wraps within that.
 */
const REPLY_PLACE = 'z-10 inset-x-0 top-0 min-h-full short:start-auto short:w-max short:min-w-full short:max-w-[calc(100%+10rem)]';
/** The width the bars and the board share on a desk. */
const width = computed(() => (wide ? '' : 'desk:mx-auto desk:w-full desk:max-w-(--screen-width)'));
</script>

<template>
  <div class="screen" :style="visibleArea">
    <header class="play-bars relative flex shrink-0 flex-wrap items-center gap-3 px-4 py-3 short:flex-nowrap short:py-2" :class="[width, list && LIST_PAD]">
      <IconButton class="typing:hidden" :icon="ArrowLeft" :label="t('common.back')" @click="navigation.back()" />
      <div :class="[PROGRESS_PLACE, question !== null && [PROGRESS_ROOM, list && LIST_PROGRESS]]">
        <RoundProgress
          v-if="progress !== null"
          class="max-w-md typing:hidden"
          :class="{ 'max-[559.98px]:short:hidden': question !== null }"
          :done="progress.done"
          :total="progress.total"
        />
        <ReplyToast :reply :class="REPLY_PLACE" />
      </div>
      <div v-if="$slots.controls" class="short:order-2"><slot name="controls" /></div>
      <IconButton
        class="short:order-2 typing:hidden"
        :icon="settings.silent ? VolumeOff : Volume2"
        :label="t('play.sound')"
        :pressed="!settings.silent"
        @click="settings.pressSound()"
      />
      <div v-if="question !== null" class="w-full short:min-w-0 short:flex-1">
        <TicketBar v-if="ticket !== null" :words="question" :ticket :among @say="emit('say')" />
        <QuestionBar v-else :words="question" :flag :among :nudge="waitsForTap" @say="emit('say')" />
      </div>
    </header>
    <p class="sr-only" aria-live="polite">{{ announced }}</p>
    <main class="min-h-0 flex-1 px-(--bar-rem) pt-[calc(var(--bar-rem)/4)] pb-(--bar-rem)" :class="width"><slot /></main>
  </div>
</template>

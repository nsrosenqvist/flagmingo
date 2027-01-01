<script setup lang="ts">
import { playPaint, type GameChoice } from '@flags/app';
import { computed } from 'vue';
import FlagImage from '../../components/game/FlagImage.vue';
import FoundFlags from '../../components/game/FoundFlags.vue';
import PaintBoard from '../../components/game/PaintBoard.vue';
import PaintLayouts from '../../components/game/PaintLayouts.vue';
import PaintPalette from '../../components/game/PaintPalette.vue';
import { useI18n } from '../../i18n';
import { useSession } from '../../session';
import { firstTryLine } from '../../wording';
import PlayLayout from '../PlayLayout.vue';

/**
 * A round of coloring in flags: on hard, first what the flag looks like, then a color and a part, until every part has its own. On easy
 * the flag to copy stands beside the one to color. On a phone held sideways the colors stand three to a row, as all seven fit only so;
 * on easy, where they are at most five and two flags need the width, two to a row. The column is that many swatches,
 * the gaps between them and a little room, so that it holds them at any text size.
 */
const { choice } = defineProps<{ choice: GameChoice }>();
const emit = defineEmits<{ again: [] }>();

const { t } = useI18n();
const { session, view, said, asked } = useSession((ports) => playPaint(choice, ports));

const progress = computed(() => ({ done: view.value.finished, total: view.value.flags }));
const score = computed(() => firstTryLine(view.value.firstTry, view.value.flags));
</script>

<template>
  <PlayLayout v-if="view.over" :said><FoundFlags :codes="view.done" :score @again="emit('again')" /></PlayLayout>
  <PlayLayout v-else :asked :said :progress @say="session.repeat()">
    <div v-if="view.stage === 'layout'" class="mx-auto h-full max-w-5xl">
      <PaintLayouts :layouts="view.layouts" :size="view.size" @choose="session.tap({ kind: 'layout', index: $event })" />
    </div>
    <div
      v-else
      class="mx-auto grid h-full max-w-6xl grid-cols-1 grid-rows-[minmax(0,1fr)_auto] gap-4 short:grid-rows-1"
      :class="
        view.model
          ? 'short:grid-cols-[minmax(0,1fr)_calc(2*var(--spacing-target)+1.5rem)]'
          : 'short:grid-cols-[minmax(0,1fr)_calc(3*var(--spacing-target)+2rem)]'
      "
    >
      <div class="@container-size min-h-0 min-w-0">
        <div class="paint-flags flex size-full gap-4">
          <div v-if="view.model && view.code" class="paint-model min-h-0 min-w-0 p-1" data-model>
            <FlagImage :code="view.code" :alt="t('play.model')" raised />
          </div>
          <div class="paint-board min-h-0 min-w-0 p-1" :style="{ '--ratio': `${view.size[0]} / ${view.size[1]}` }">
            <PaintBoard
              :size="view.size"
              :parts="view.parts"
              :palette="view.palette"
              :finished="view.stage === 'done'"
              @point="(x, y, unitsPerPx) => session.tap({ kind: 'point', x, y, unitsPerPx })"
              @part="session.tap({ kind: 'part', index: $event })"
            />
          </div>
        </div>
      </div>
      <PaintPalette
        :palette="view.palette"
        :brush="view.brush"
        :disabled="!view.picking"
        :pointed="view.nudges > 0"
        @pick="session.tap({ kind: 'color', color: $event })"
      />
    </div>
  </PlayLayout>
</template>

<style scoped>
/*
 * The flag to copy over the one to color, smaller, the two together in the middle; side by side where there is the width. On a phone
 * held upright, 360 px wide, the board is the domain's SMALLEST_BOARD, which decides the flags in the game: a change here that draws it
 * smaller must change that too.
 */
.paint-flags {
  flex-direction: column;
  justify-content: center;
}
.paint-model {
  flex: 0 0 35%;
}
.paint-board {
  flex: 0 1 auto;
  /* The flag's proportions inside the padding, so the board is drawn as large as before. */
  box-sizing: content-box;
  aspect-ratio: var(--ratio);
}
@container (aspect-ratio > 1.4) {
  .paint-flags {
    flex-direction: row;
  }
  .paint-model {
    flex-basis: 40%;
  }
  .paint-board {
    flex: 1 1 0;
    aspect-ratio: auto;
  }
}
</style>

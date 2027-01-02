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
 * the gaps between them and a little room, in px as they are, so that it holds them at any text size.
 *
 * At a large system font, where the words leave little room, the flag to color never gets smaller than a finger can color
 * (`leastHeight`): the colors' gaps and the flag to copy give way first, and then the board scrolls under the question.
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
    <div v-else class="paint-screen scroll-part @container">
      <div
        class="paint mx-auto grid h-full max-w-6xl grid-cols-1 grid-rows-[minmax(var(--least-flags),1fr)_auto] gap-[16px] short:grid-rows-[minmax(max(var(--least-flags),var(--least-colors)),1fr)] short:[--least-model:0px]"
        :class="
          view.model
            ? '[--least-model:72px] @min-[320.01px]:[--least-model:0px] short:grid-cols-[minmax(0,1fr)_calc(2*var(--spacing-target)+24px)]'
            : '[--least-model:0px] short:grid-cols-[minmax(0,1fr)_calc(3*var(--spacing-target)+32px)]'
        "
        :style="{ '--ratio': `${view.size[0]} / ${view.size[1]}`, '--least-height': `${view.leastHeight}px` }"
      >
        <div class="@container-size min-h-0 min-w-0">
          <div class="paint-flags flex size-full gap-[16px]">
            <div v-if="view.model && view.code" class="paint-model min-w-0 p-[4px]" data-model>
              <FlagImage :code="view.code" :alt="t('play.model')" raised />
            </div>
            <div class="paint-board min-w-0 p-[4px]">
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
        <div class="short:@container-size short:[--swatch-gap:clamp(4px,(100cqh-3*var(--spacing-target))/2,12px)]">
          <PaintPalette
            class="h-full"
            :palette="view.palette"
            :brush="view.brush"
            :disabled="!view.picking"
            :pointed="view.nudges > 0"
            @pick="session.tap({ kind: 'color', color: $event })"
          />
        </div>
      </div>
    </div>
  </PlayLayout>
</template>

<style scoped>
/* The game's box, and the room round it that its pieces' edges and rings take (`scroll-part`: 4 px over it, 8 px under it at most). */
.paint-screen {
  height: calc(100% + 0.75rem);
}
/*
 * `--least-model`: what the flag to copy takes of the column, 48 px high with its padding and the gap; none beside it.
 * The least the flag to color and the colors take, kept only at a font larger than the normal one (`--larger`: 0 px at the normal font, and
 * past any size at a larger one): at that one every phone's board is as it was made, the least included.
 */
.paint {
  --larger: calc((1rem - 16px) * 1000);
  --least-board: min(var(--least-height), (100cqw - 8px) / (var(--ratio)), var(--larger));
  --least-flags: calc(min(8px, var(--larger)) + var(--least-board) + min(var(--least-model), var(--larger)));
  /* Beside the flag, three rows of colors, 4 px apart at least. */
  --least-colors: min(3 * var(--spacing-target) + 8px, var(--larger));
}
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
  /* As good as never shrinks, unless the other flag is at its least. */
  flex: 0 1 35%;
  min-height: 0;
}
.paint-board {
  flex: 0 9999 auto;
  min-height: var(--least-board);
  /* The flag's proportions inside the padding, so the board is drawn as large as before. */
  box-sizing: content-box;
  aspect-ratio: var(--ratio);
}
/* Side by side: on a narrower screen the flag to color would be too small for a finger, however low the screen. */
@container (aspect-ratio > 1.4) and (width > 320px) {
  .paint-flags {
    flex-direction: row;
  }
  .paint-model {
    flex-basis: 40%;
  }
  .paint-board {
    flex: 1 1 0;
    min-height: 0;
    aspect-ratio: auto;
  }
}
</style>

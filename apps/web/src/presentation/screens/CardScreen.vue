<script setup lang="ts">
import { computed, useTemplateRef, type CSSProperties } from 'vue';
import { columnOf, gridFor, tracksOf, useSize, type Grid } from '../components/game/boardGrid';
import { CHOICE_CARD } from '../components/ui/choiceCard';
import { ROOMY, THREE_TO_A_ROW, useMedia } from '../desk';
import { cardsOf } from './cardScreen';

/**
 * A screen of big cards (`ChoiceCard`), the one way home and the places lay theirs out: its bar (`bar`), what stands over the cards
 * (`above`), and `count` cards (the slot, each card bound to its `place`). Where there is room (`ROOMY`) the board's one rule (`gridFor`)
 * lays the cards out in the room they really get, measured: the rows and columns that draw them largest, all on the screen; or, where
 * that would draw them under `LEAST_CARD` wide, at least that wide, as many to a row as fit, in rows that scroll (`cardsOf`). The bar and
 * what stands over the cards keep in line with them. A phone's stand two to a row, three on a wide one, and scroll. A short last row stands
 * centered on every screen.
 */
/** `label` names the cards' board, where it needs a name. */
const { count, label } = defineProps<{ count: number; label?: string }>();
defineSlots<{ bar(): unknown; above?(): unknown; default(props: { place: (index: number) => CSSProperties }): unknown }>();

const body = useTemplateRef<HTMLElement>('body');
const above = useTemplateRef<HTMLElement>('above');
const board = useTemplateRef<HTMLElement>('board');
const roomy = useMedia(ROOMY);
const three = useMedia(THREE_TO_A_ROW);
const bodySize = useSize(body);
const aboveSize = useSize(above, 'border');

const px = (n: number): string => `${n}px`;
/**
 * Where there is room and the screen has been measured: the cards' grid and profile, and the width their rows span. Else null. The body
 * keeps its width whatever the cards take (`.screen-cards`), and what stands over the cards is measured in a box of the body's width,
 * only its contents kept in line with the cards, so that what is measured doesn't change with what it lays out. What stands there is
 * a line (the level's choice), as tall however wide.
 */
const layout = computed(() => {
  if (!roomy.value || body.value === null || board.value === null || bodySize.value === null) return null;
  if (above.value !== null && aboveSize.value === null) return null;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const cards = cardsOf(count, rem, parseFloat(getComputedStyle(board.value).columnGap) || 0);
  const over = aboveSize.value ? aboveSize.value.height + (parseFloat(getComputedStyle(body.value).rowGap) || 0) : 0;
  const grid = gridFor({ width: bodySize.value.width, height: bodySize.value.height - over }, cards);
  if (grid.card === null) return null;
  const width = grid.columns * Math.floor(grid.card.width) + (grid.columns - 1) * cards.gap;
  return { grid, cards, width };
});
/** A phone's rows, and any screen's until it has been measured: the cards share its width. */
const phone = computed<Grid>(() => {
  const columns = three.value ? 3 : 2;
  const rows = Math.ceil(count / columns);
  return { columns, rows, last: count - columns * (rows - 1), card: null };
});
/** The bar in line with the cards: as wide as their rows and the body's padding at its sides. */
const barStyle = computed<CSSProperties>(() => {
  if (!layout.value || body.value === null) return {};
  const style = getComputedStyle(body.value);
  return { '--screen-width': px(layout.value.width + (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)) };
});
const aboveStyle = computed<CSSProperties>(() => (layout.value ? { maxWidth: px(layout.value.width) } : {}));
const boardStyle = computed<CSSProperties>(() => {
  const own = { '--card-border': px(CHOICE_CARD.border), '--card-caption': `${CHOICE_CARD.caption}rem` };
  if (!layout.value) return { ...own, gridTemplateColumns: `repeat(${2 * phone.value.columns}, minmax(0, 1fr))` };
  return { ...own, ...tracksOf(layout.value.grid, layout.value.cards), width: px(layout.value.width) };
});
const place = (index: number): CSSProperties => ({ gridColumn: columnOf(layout.value?.grid ?? phone.value, index) });
</script>

<template>
  <div class="screen screen-cards">
    <div class="contents" :style="barStyle"><slot name="bar" /></div>
    <main ref="body" class="screen-body flex flex-col gap-6">
      <div v-if="$slots.above" ref="above" class="w-full">
        <div class="mx-auto" :style="aboveStyle"><slot name="above" /></div>
      </div>
      <section ref="board" :aria-label="label" class="mx-auto grid w-full gap-3" :style="boardStyle" :data-columns="(layout?.grid ?? phone).columns">
        <slot :place />
      </section>
    </main>
  </div>
</template>

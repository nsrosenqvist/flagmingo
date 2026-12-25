<script setup lang="ts" generic="Item">
import { computed, useTemplateRef } from 'vue';
import { columnOf, tracksOf, useBoardGrid, type Cards } from './boardGrid';

/**
 * A board of tiles to press, the one way a game lays out cards to choose from: `items` laid out by the board's one rule (`gridFor`) from
 * the profile its game declares (`cards`), and drawn. The slot draws each tile, a `.press-card` or a `.playing-card`, and binds its
 * `place`; the board gives the cards their padding and border (`--card-padding`, `--card-border`) from the same profile, the numbers
 * it lays them out by.
 */
const {
  items,
  cards,
  keyOf = (_item: Item, index: number) => index,
} = defineProps<{
  items: readonly Item[];
  cards: Cards;
  /** What tells a tile from another, so that a new one is drawn anew: its place, unless given. */
  keyOf?: (item: Item, index: number) => PropertyKey;
}>();
defineSlots<{ default(props: { item: Item; index: number; place: { gridColumn: string } }): unknown }>();

const board = useTemplateRef<HTMLElement>('board');
const grid = useBoardGrid(board, () => cards);
const px = (n: number): string => `${n}px`;
const style = computed(() => ({
  gap: px(cards.gap),
  '--card-padding': px(cards.padding),
  '--card-border': px(cards.border),
  ...tracksOf(grid.value, cards),
}));
</script>

<template>
  <div ref="board" class="grid size-full place-content-center" :style :data-columns="grid.columns">
    <template v-for="(item, index) in items" :key="keyOf(item, index)">
      <slot :item :index :place="{ gridColumn: columnOf(grid, index) }" />
    </template>
  </div>
</template>

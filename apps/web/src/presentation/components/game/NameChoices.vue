<script setup lang="ts">
import type { OptionView } from '@flags/domain';
import { computed, onMounted, shallowRef, useTemplateRef, watch, type CSSProperties } from 'vue';
import { vReadable } from '../../readAloud/readable';
import { useWording } from '../../wording';
import { answerables, NAME_LOOK } from './answerState';
import { useSize } from './boardGrid';
import { namesIn, type NameRow, type NamesLayout } from './nameList';
import StateBadge from './StateBadge.vue';

/**
 * Names to choose from, one under the other, or two by two where the board is wide and every name fits on its line in a column, its
 * badge beside it. `hinted` is the one pointed out. Where there is room (a tablet, a desk) they are larger, to stand by the large
 * picture they ask about. A wrong one goes pale and keeps its shape, so it lines up with the others. Held, a name is read and not chosen.
 *
 * Where the names are taller than their room, they stand closer, then lower, and last scroll in a box of their own (`nameList`), which
 * reaches out over the screen's margins: no ring or ledge is cut off, and the last name in sight is cut by the screen's edge.
 */
const { options, hinted = null } = defineProps<{ options: readonly OptionView[]; hinted?: string | null }>();
const emit = defineEmits<{ choose: [code: string] }>();
const { countryLabel, hyphenatedLabel } = useWording();

const rows = computed(() => answerables(options, hinted));
/** A name's button but for its look, and the grid's gaps: the hidden sample of two columns has the same. */
const NAME =
  'text-label flex min-h-target items-center justify-between gap-2 px-4 py-1.5 text-left font-extrabold short:@max-[18rem]:px-[12px] roomy:min-h-20 roomy:px-6 roomy:text-title';
/**
 * A badge, beside its name. Where the column is narrow (15 times the font's size, 18 on a phone held sideways) it is a
 * small one on the card's corner: beside it the longest names would take a line more, and four of them more than the screen's height.
 */
const BADGE = [
  'short:@max-[18rem]:absolute short:@max-[18rem]:-top-[8px] short:@max-[18rem]:-right-[8px] short:@max-[18rem]:size-[24px] short:@max-[18rem]:*:size-[16px]',
  '@max-[15rem]:absolute @max-[15rem]:-top-[8px] @max-[15rem]:-right-[8px] @max-[15rem]:size-[24px] @max-[15rem]:*:size-[16px]',
];
const GRID = 'grid grid-cols-[minmax(0,1fr)] gap-3 roomy:gap-4';
/** A name's words, whole on their lines; in a list narrow for its font, a word wider than its card breaks, at a syllable where it can. */
const WORDS = 'min-w-0 hyphens-none wrap-anywhere @max-[15rem]:hyphens-manual';
const room = useSize(useTemplateRef<HTMLElement>('room'));
/** The sample: two equal columns as wide as the widest name on one line, with a badge beside it, and the gap between them. */
const twoNeed = useSize(useTemplateRef<HTMLElement>('two'), 'border');
/** Two columns fit where the sample fits across the board; until both are measured, they are taken to. */
const twoFit = computed(() => room.value === null || twoNeed.value === null || twoNeed.value.width <= room.value.width);

/**
 * The names as their styles alone draw them, a badge beside each, out of sight: they give the list its height in the board, and say how high each name's
 * words, or its badge, are. So the list that is seen never sizes the room it is fitted to, and as every name there has a badge's place,
 * nothing moves under a finger when one is marked.
 */
const sample = useTemplateRef<HTMLElement>('sample');
/** As high as the screen's margin under the board (PlayLayout's), to measure. */
const margin = useTemplateRef<HTMLElement>('margin');
const natural = useSize(sample, 'border');
const layout = shallowRef<NamesLayout | null>(null);
function fit(): void {
  if (room.value === null || natural.value === null || sample.value === null) return;
  const heightOf = (part: Element | null | undefined): number => part?.getBoundingClientRect().height ?? 0;
  // One beside another (two columns) makes one row, as high as the higher.
  const lines = new Map<number, NameRow>();
  for (const name of sample.value.children as HTMLCollectionOf<HTMLElement>) {
    const { words, badge } = lines.get(name.offsetTop) ?? { words: 0, badge: 0 };
    const [label, mark] = name.children;
    lines.set(name.offsetTop, { words: Math.max(words, heightOf(label)), badge: Math.max(badge, heightOf(mark)) });
  }
  layout.value = namesIn({ room: room.value.height, margin: heightOf(margin.value) }, natural.value.height, [...lines.values()]);
}
watch([room, natural, rows], fit, { flush: 'post' });
onMounted(() => void document.fonts?.ready.then(fit));
const listStyle = computed<CSSProperties>(() => (layout.value === null ? {} : { gap: `${layout.value.gap}px` }));
const nameStyle = computed<CSSProperties>(() => {
  if (layout.value === null) return {};
  const { least, padding, ledge, tight } = layout.value;
  return { minHeight: `${least}px`, paddingBlock: `${padding}px`, '--depth': `${ledge}px`, ...(tight ? { lineHeight: 1.1 } : {}) };
});

/**
 * A list that scrolls keeps in sight the name that is pointed out or right, or else the one that has the focus, also as it is laid out
 * anew (a phone that is turned); a new question's starts from the first.
 */
const list = useTemplateRef<HTMLElement>('list');
watch(
  [() => rows.value.find(({ state }) => state === 'hinted' || state === 'right')?.code, layout],
  () => {
    if (!layout.value?.scrolls) return;
    (list.value?.querySelector('[data-state="hinted"], [data-state="right"]') ?? list.value?.querySelector(':focus'))?.scrollIntoView({ block: 'nearest' });
  },
  { flush: 'post' },
);
watch(
  () => options.map(({ code }) => code).join(),
  () => list.value?.scrollTo({ top: 0 }),
);
</script>

<template>
  <div ref="room" class="@container relative min-h-0">
    <div ref="list" :class="layout?.scrolls ? 'scroll-list' : 'absolute inset-x-0 top-0'" :data-scrolls="layout?.scrolls || undefined">
      <div :class="[GRID, { '@xl:grid-cols-2': twoFit }]" :style="listStyle">
        <button
          v-for="row in rows"
          :key="row.code"
          v-readable="countryLabel(row.code)"
          type="button"
          class="press-card scroll-my-[12px]"
          :class="[NAME, NAME_LOOK[row.state]]"
          :style="nameStyle"
          :aria-label="countryLabel(row.code)"
          :data-state="row.state"
          :disabled="!row.active"
          @click="emit('choose', row.code)"
        >
          <span :class="WORDS">{{ hyphenatedLabel(row.code) }}</span>
          <StateBadge :class="BADGE" :state="row.state" place />
        </button>
      </div>
    </div>
    <div class="pointer-events-none invisible h-full overflow-hidden" aria-hidden="true">
      <div ref="sample" :class="[GRID, { '@xl:grid-cols-2': twoFit }]" data-sample>
        <span v-for="row in rows" :key="row.code" class="border-2" :class="NAME">
          <span :class="WORDS">{{ hyphenatedLabel(row.code) }}</span>
          <StateBadge :class="BADGE" state="wrong" />
        </span>
      </div>
    </div>
    <div ref="margin" class="pointer-events-none invisible absolute top-0 h-(--bar-rem)" aria-hidden="true" data-margin />
    <div class="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden" aria-hidden="true">
      <div ref="two" class="w-max grid-cols-2" :class="GRID" data-two-columns>
        <span v-for="row in rows" :key="row.code" class="border-2" :class="NAME">
          <span :class="WORDS">{{ hyphenatedLabel(row.code) }}</span>
          <StateBadge :class="BADGE" state="wrong" />
        </span>
      </div>
    </div>
  </div>
</template>

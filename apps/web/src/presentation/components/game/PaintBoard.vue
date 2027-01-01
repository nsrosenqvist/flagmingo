<script setup lang="ts">
import type { PartView, Swatch } from '@flags/domain';
import { computed, useId, useTemplateRef } from 'vue';
import { useI18n } from '../../i18n';
import { asLabel, colorName } from '../../wording';
import BlankPattern from './BlankPattern.vue';
import PaintShape from './PaintShape.vue';
import StateBadge from './StateBadge.vue';

/**
 * A flag to color in, as large as its box allows and in its true proportions: its parts outlined, blank ones striped. A tap anywhere
 * on it gives the point, in the flag's units, and how many of them a screen pixel spans, so that the game can reach a finger's width
 * around it for a thin part. A key gives the part. A part given another color than its own shows its own with the pointing badge on
 * it, which reads on any color in either theme. A finished flag loses its outlines. A blank part's name is a number: its color is the
 * answer. It lies flat on the sky, the paper to paint on (the model beside it is the piece), with an edge in `flag-edge` round it.
 */
const {
  size,
  parts,
  palette,
  finished = false,
} = defineProps<{ size: readonly [number, number]; parts: readonly PartView[]; palette: readonly Swatch[]; finished?: boolean }>();
const emit = defineEmits<{ point: [x: number, y: number, unitsPerPx: number]; part: [index: number] }>();
const { t } = useI18n();
const blank = useId();
const svg = useTemplateRef<SVGSVGElement>('svg');

const ratio = computed(() => size[0] / size[1]);
/** Where each slipped part's badge goes, in percent of the flag. */
const slips = computed(() =>
  parts.flatMap(({ state, anchor }, index) =>
    state === 'slip' ? [{ index, left: `${(anchor.x / size[0]) * 100}%`, top: `${(anchor.y / size[1]) * 100}%` }] : [],
  ),
);

/** A colored part blends from its swatch's shade to the flag's own (`--animate-blend`). */
const swatchOf = ({ color }: PartView) => (color === null ? undefined : { '--swatch': palette.find((swatch) => swatch.color === color)?.shade });

function labelOf({ state, color }: PartView, index: number): string {
  const n = index + 1;
  return state === 'blank' || color === null ? t('play.part', { n }) : t('play.paintedPart', { n, color: asLabel(colorName(color)) });
}

function tap(event: MouseEvent): void {
  const matrix = svg.value?.getScreenCTM?.();
  // A click with no pointer (a key, a screen reader) is on the part it names.
  const part = (event.target as Element).closest('[data-part]')?.getAttribute('data-part');
  if (event.detail === 0 || !matrix) {
    if (part) emit('part', Number(part));
    return;
  }
  const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  emit('point', x, y, 1 / matrix.a);
}
</script>

<template>
  <span class="@container-size flex size-full items-center justify-center">
    <span class="relative block" :class="{ 'animate-pop': finished }" :style="{ aspectRatio: ratio, width: `min(100cqw, ${ratio * 100}cqh)` }">
      <svg
        ref="svg"
        :viewBox="`0 0 ${size[0]} ${size[1]}`"
        class="block size-full touch-manipulation overflow-visible"
        role="group"
        :aria-label="t('play.flagToColor')"
        data-paint-board
        @click="tap"
      >
        <BlankPattern :id="blank" :size />
        <PaintShape
          v-for="(part, index) in parts"
          :key="index"
          :shape="part.shape"
          :data-part="index"
          :data-state="part.state"
          role="button"
          tabindex="0"
          :aria-label="labelOf(part, index)"
          :fill="part.shade ?? `url(#${blank})`"
          :class="{ 'animate-blend': part.color !== null }"
          :style="swatchOf(part)"
          :stroke-width="finished ? 0 : 2"
          vector-effect="non-scaling-stroke"
          stroke-linejoin="round"
          class="stroke-line-strong outline-none focus-visible:stroke-ink focus-visible:stroke-4"
          @keydown.enter.space.prevent="emit('part', index)"
        />
        <rect :width="size[0]" :height="size[1]" fill="none" vector-effect="non-scaling-stroke" stroke-width="1" class="pointer-events-none stroke-flag-edge" />
      </svg>
      <span
        v-for="slip in slips"
        :key="slip.index"
        class="pointer-events-none absolute -translate-1/2"
        :style="{ left: slip.left, top: slip.top }"
        data-slip-badge
      >
        <StateBadge state="hinted" class="animate-nudge ring-2 ring-page" />
      </span>
    </span>
  </span>
</template>

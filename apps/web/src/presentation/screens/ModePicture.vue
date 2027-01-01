<script setup lang="ts">
import { Paintbrush, Pointer, Volume2 } from '@lucide/vue';
import { PAINT_SHADES, type ModeId } from '@flags/domain';
import { computed, useId } from 'vue';
import BlankPattern from '../components/game/BlankPattern.vue';
import { useServices } from '../services';
import { PICTURES } from './modePictures';

/** What a game is about, drawn for someone who can't read its name: flags to choose from, land that is lit, cards in pairs. */
const props = defineProps<{ mode: ModeId }>();
const { flagUrl } = useServices().catalog;
/** The game's picture, as its parts: the template draws parts, never asks which game it is. */
const picture = computed(() => PICTURES[props.mode]);

/** The pairs' four cards, `[x, y, up]`: two up, showing the same flag in their middle, and two down, framed as `.playing-card` is. */
const CARDS = [
  [14, 10, true],
  [90, 10, false],
  [14, 63, false],
  [90, 63, true],
] as const;

/** Five made-up countries that share borders. */
const LAND = [
  'M22 34 44 20 66 26 62 50 40 60 24 52Z',
  'M66 26 100 16 116 30 106 46 62 50Z',
  'M40 60 62 50 76 78 66 100 40 98 30 80Z',
  'M62 50 106 46 112 72 94 88 76 78Z',
  'M116 30 140 36 146 64 130 80 112 72 106 46Z',
] as const;
/** A flag being colored in: its first stripe done, the others blank, and the paints, in the game's own shades. */
const PAINT_STRIPES = [PAINT_SHADES.green, null, null] as const;
const PAINT_SWATCHES = [PAINT_SHADES.green, PAINT_SHADES.yellow, PAINT_SHADES.red] as const;
/**
 * The hand's whole shape, along the middle of Lucide's `pointer` lines. The icon draws its fingers as lines of their own, and a fill closes
 * each with a straight cut that leaves the knuckles see-through, so the white lies under the lines as one shape.
 */
const HAND =
  'M22 14a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L6 14V4a2 2 0 0 1 4 0v5a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0Z';
/** Land on a globe with its middle at (80, 70) and a radius of 44, and the way the red dot has flown over it. */
const GLOBE_LAND = [
  'M30 52C40 34 56 27 70 30L78 40 68 50 72 60 60 74 48 72 42 60Z',
  'M92 28C108 30 118 40 123 54L116 62 104 56 94 46Z',
  'M84 72 104 68 116 80C112 96 102 106 90 112L82 98Z',
] as const;
const FLIGHT = 'M52 60C58 8 104 2 124 40';
/** The blank stripes are hatched as on the board: not white. */
const blank = useId();
/** What the globe's land is cut to. */
const globe = useId();
</script>

<template>
  <svg viewBox="0 0 160 120" class="size-full" aria-hidden="true">
    <g v-if="picture.map" :transform="picture.map.at">
      <rect v-if="picture.map.at" width="160" height="120" rx="12" class="fill-sea" />
      <path
        v-for="(path, index) in LAND"
        :key="path"
        :d="path"
        stroke-width="2"
        stroke-linejoin="round"
        class="stroke-border"
        :class="picture.map.lit.includes(index) ? 'fill-lit' : 'fill-land'"
      />
    </g>
    <template v-if="picture.cards">
      <g v-for="[x, y, up] in CARDS" :key="`${x} ${y}`" stroke-width="2">
        <rect :x :y width="56" height="46" rx="8" :class="up ? 'fill-surface stroke-line-strong' : 'fill-card-back stroke-card-back'" />
        <image v-if="up" :href="flagUrl('SE')" :x="x + 9" :y width="38" height="46" />
        <rect v-else :x="x + 4" :y="y + 4" width="48" height="38" rx="5" class="fill-none stroke-card-trim" />
      </g>
    </template>
    <image v-for="flag in picture.flags" :key="`${flag.code} ${flag.x}`" :href="flagUrl(flag.code)" :x="flag.x" :y="flag.y" :width="flag.width" />
    <text v-if="picture.question" :x="picture.question.x" :y="picture.question.y" text-anchor="middle" class="picture-question">?</text>
    <template v-if="picture.paint">
      <BlankPattern :id="blank" :size="[84, 56]" />
      <rect
        v-for="(shade, index) in PAINT_STRIPES"
        :key="index"
        :x="24 + index * 28"
        y="14"
        width="28"
        height="56"
        stroke-width="2"
        class="stroke-line-strong"
        :fill="shade ?? `url(#${blank})`"
      />
      <circle
        v-for="(shade, index) in PAINT_SWATCHES"
        :key="shade"
        :cx="38 + index * 28"
        cy="94"
        r="11"
        stroke-width="2"
        class="stroke-line-strong"
        :style="{ fill: shade }"
      />
      <Paintbrush :size="36" x="100" y="32" class="picture-fill text-on-tint" />
    </template>
    <template v-if="picture.trip">
      <clipPath :id="globe"><circle cx="80" cy="70" r="44" /></clipPath>
      <circle cx="80" cy="70" r="44" class="fill-sea" />
      <g :clip-path="`url(#${globe})`">
        <path v-for="path in GLOBE_LAND" :key="path" :d="path" stroke-width="2" stroke-linejoin="round" class="fill-land stroke-border" />
      </g>
      <circle cx="80" cy="70" r="44" fill="none" stroke-width="2" class="stroke-border" />
      <path :d="FLIGHT" fill="none" stroke-width="4" stroke-linecap="round" stroke-dasharray="0.1 8" class="stroke-on-tint" />
      <circle cx="124" cy="40" r="11.5" class="map-traveler-line" />
      <circle cx="124" cy="40" r="10" class="map-traveler-edge" />
      <circle cx="124" cy="40" r="7" class="map-traveler-dot" />
    </template>
    <Volume2 v-if="picture.speaker" :size="picture.speaker.size" :x="picture.speaker.x" :y="picture.speaker.y" class="text-on-tint" />
    <template v-if="picture.hand">
      <svg :x="picture.hand.x" :y="picture.hand.y" :width="picture.hand.size" :height="picture.hand.size" viewBox="0 0 24 24">
        <path :d="HAND" class="picture-fill" />
      </svg>
      <Pointer :size="picture.hand.size" :x="picture.hand.x" :y="picture.hand.y" class="text-on-tint" />
    </template>
  </svg>
</template>

<style scoped>
.picture-question {
  fill: var(--on-tint);
  font-size: 44px;
  font-weight: 800;
}
.picture-fill {
  fill: var(--picture-fill);
}
</style>

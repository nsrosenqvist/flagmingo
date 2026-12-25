<script setup lang="ts">
import { shallowRef } from 'vue';
import { useMedia } from '../../desk';

/**
 * Confetti at a round's end, in the game's colors: as the end opens, a burst of strips, dots and squares of several sizes is thrown up
 * from round the mascot, turning, and falls across the whole width past the card to the screen's foot, fading out completely
 * (`animate-confetti-burst` in styles.css). Nothing comes to rest: once the last bit has faded the confetti is taken out, so nothing is
 * left on the screen. Once, by transform and opacity alone, and the same for every finished game. Decoration only: hidden from a screen
 * reader, and over the card but never in the way of a press. With reduced motion there is none.
 *
 * It is placed where it stands, the top of the mascot's box, but fixed to the window and wide as it, so nothing round it clips a bit
 * thrown up or falling past. The bits start round the middle of the mascot (`data-origin`), which is taller where there is room.
 */

/** The bits' looks, all of them over the burst; the white ones (`bg-surface`) show on the sky and are lost on the card, which is fine. */
const COLORS = ['bg-tint-flamingo', 'bg-tint-sun', 'bg-tint-ocean', 'bg-tint-leaf', 'bg-tint-orange', 'bg-tint-grape', 'bg-tint-teal', 'bg-surface'];
/** Strips, dots and squares, each in two sizes. */
const SHAPES = ['h-4 w-1.5', 'size-2.5 rounded-full', 'size-3', 'h-5 w-2', 'size-2 rounded-full', 'size-2'];
/** A number in [0, 1) for each bit and each of its traits that is spread evenly over the bits, with no two traits in step. */
const spread = (bit: number, step: number) => (bit * step) % 1;

const BURST = Array.from({ length: 36 }, (_, bit) => ({
  looks: `${SHAPES[bit % SHAPES.length]} ${COLORS[(bit * 3) % COLORS.length]}`,
  style: {
    left: `calc(50% + ${(spread(bit, 0.302) * 6 - 3).toFixed(2)}rem)`,
    top: `${(spread(bit, 0.718) * 3 - 1.5).toFixed(2)}rem`,
    '--dx': `${(spread(bit, 0.618) * 96 - 48).toFixed(1)}vw`,
    '--up': `${(4.5 + spread(bit, 0.414) * 4.5).toFixed(1)}rem`,
    '--fall': `${(90 + spread(bit, 0.271) * 20).toFixed(0)}dvh`,
    '--spin': `${(bit % 2 === 0 ? 1 : -1) * (1 + (bit % 3))}turn`,
    animationDelay: `${(bit % 5) * 60}ms`,
  },
}));
const still = useMedia('(prefers-reduced-motion: reduce)');
/** How many bits have ended their fall: when all have, the confetti goes. */
const ended = shallowRef(0);
</script>

<template>
  <span v-if="!still && ended < BURST.length" class="pointer-events-none fixed inset-x-0 z-10" aria-hidden="true" data-confetti @animationend="ended++">
    <span class="absolute inset-x-0 top-[4.5rem] roomy:top-28" data-origin>
      <span v-for="(bit, at) in BURST" :key="at" class="absolute animate-confetti-burst" :class="bit.looks" :style="bit.style" />
    </span>
  </span>
</template>

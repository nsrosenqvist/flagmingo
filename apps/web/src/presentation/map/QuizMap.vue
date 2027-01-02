<script setup lang="ts">
import type { MapMotion } from '@flags/domain';
import { LoaderCircle, MapPinOff, RotateCw } from '@lucide/vue';
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import UiButton from '../components/ui/UiButton.vue';
import { useI18n } from '../i18n';
import { useServices } from '../services';
import { whenAway } from '../session';
import { NoWebGL, type Board, type Bounds, type Traveler } from './board';
import { looksOf, type CountryState } from './looks';
import { MapLoading, type MapState } from './mapLoading';
import { readPalette } from './palette';

/**
 * A map of the countries filling its parent, showing `bounds`. `states` says how each country of the question stands; one without a
 * state is land that doesn't respond. `lit` are the countries lit up beside them. A found country shows its flag.
 */
const {
  bounds,
  states = {},
  lit = [],
  motion,
  asked = null,
  label,
  flagged = [],
  frame = null,
  traveler = null,
  ringed = [],
} = defineProps<{
  bounds: Bounds;
  states?: Readonly<Record<string, CountryState>>;
  lit?: readonly string[];
  /** How it moves (`MapMotion`). Settled when the map opens. */
  motion: MapMotion;
  /** The country asked about: a new one is a new question. */
  asked?: string | null;
  /** What a screen reader calls it, where it can say more than “Map”. */
  label?: string | undefined;
  /** The countries that show their flag though they aren't found. */
  flagged?: readonly string[];
  /** The countries a new question's map shows, where the game follows a trip; null for all of `bounds`. */
  frame?: readonly string[] | null;
  /** The red dot that travels, where the game has one. */
  traveler?: Traveler | null;
  /** The countries it keeps room for a ring round, near its edge: those a trip may point out. Settled when the map opens. */
  ringed?: readonly string[];
}>();
/** The country a tap meant, or null: the sea, or land nobody asks about. And how far the map has come, from its start. */
const emit = defineEmits<{ tap: [code: string | null]; state: [state: MapState] }>();
const { t } = useI18n();
const container = useTemplateRef('container');
const services = useServices();
const { countryOf, flagUrl, loadShapes } = services.catalog;
const loading = new MapLoading(services);
const { state } = loading;
const darkness = window.matchMedia('(prefers-color-scheme: dark)');
let board: Board | null = null;

const repaint = (): void => board?.setPalette(readPalette());

/** Both are large, and only the games on a map need them. */
const download = () => Promise.all([import('./maplibre/MapLibreBoard'), loadShapes()]);

/** A try at bringing the map: it downloads (a stalled download goes on, and the next try waits for the same one) and builds it. */
async function open(): Promise<void> {
  const attempt = loading.begin(takeAway);
  const parts = await download().catch((error: unknown) => (attempt.failed(error), null));
  if (!attempt.isCurrent || container.value === null || parts === null) return;
  const [{ MapLibreBoard }, shapes] = parts;
  try {
    board = new MapLibreBoard({
      container: container.value,
      title: label ?? t('play.map'),
      shapes,
      countryOf,
      flagUrl,
      bounds,
      ringed,
      motion,
      frame,
      traveler,
      palette: readPalette(),
      onTap: (code) => emit('tap', code),
      onState: (told) => (told === 'drawn' ? attempt.drawn() : attempt.failed()),
    });
  } catch (error) {
    return error instanceof NoWebGL ? attempt.impossible() : attempt.failed(error);
  }
  if (flagged.length > 0) board.setFlagged(flagged);
  board.setLooks(looksOf(states, lit));
  darkness.addEventListener('change', repaint);
}

async function again(): Promise<void> {
  if (await loading.again()) void open();
}

/** Puts the board away. */
function takeAway(): void {
  darkness.removeEventListener('change', repaint);
  board?.remove();
  board = null;
}

if (document.hidden) loading.hide();
whenAway(
  () => loading.hide(),
  () => loading.show(),
);
onMounted(open);

// A new question first: a map that returns goes back to the region, then shows where the new question is.
watch([() => asked, () => states, () => lit, () => flagged], ([now, , , flags], [before, , , flagsBefore]) => {
  if (now !== before) board?.ask(frame);
  if (flags !== flagsBefore) board?.setFlagged(flags);
  board?.setLooks(looksOf(states, lit));
});
// After the question: a flight is brought into view from where the map then is. And once the map is drawn: a dot alone on the sea says nothing.
watch([() => traveler, state], () => {
  if (traveler !== null && state.value === 'drawn') board?.setTraveler(traveler);
});
watch(
  () => label,
  () => board?.setTitle(label ?? t('play.map')),
);
watch(
  state,
  (now) => {
    emit('state', now);
    if (import.meta.env.VITE_TEST_HOOKS !== 'true') return;
    if (now === 'drawn') window.flagsMap = { positionOf: (code) => board!.positionOf(code) };
    else delete window.flagsMap;
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  loading.dispose();
  takeAway();
  if (import.meta.env.VITE_TEST_HOOKS === 'true') delete window.flagsMap;
});
</script>

<template>
  <div class="piece relative size-full overflow-hidden rounded-card border-4 border-surface bg-sea">
    <!-- MapLibre positions its own container. -->
    <div ref="container" class="size-full" />
    <div v-if="state !== 'drawn'" class="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-ink">
      <p v-if="state === 'loading'" class="animate-late" role="status">
        <LoaderCircle :size="32" class="animate-spin" aria-hidden="true" />
        <span class="sr-only">{{ t('play.mapComing') }}</span>
      </p>
      <template v-else>
        <MapPinOff :size="32" aria-hidden="true" />
        <p class="text-label" role="alert">{{ t(state === 'missing' ? 'play.mapMissing' : 'play.noMap') }}</p>
        <UiButton v-if="state === 'missing'" :icon="RotateCw" @click="again">{{ t('common.tryAgain') }}</UiButton>
      </template>
    </div>
  </div>
</template>

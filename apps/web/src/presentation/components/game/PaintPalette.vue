<script setup lang="ts">
import type { Paint, Swatch } from '@flags/domain';
import { Check } from '@lucide/vue';
import { useI18n } from '../../i18n';
import { colorLabel } from '../../wording';

/**
 * The colors to color with, as round swatches, each named for a screen reader. The one picked has a thick ring and a check: not told by
 * its color alone. A swatch's shade is the game's data (a flag's own red), not one of the page's colors, so it is set inline. `pointed`:
 * a part was tapped before a color was picked, so the swatches nudge, as a hinted answer does, until one is.
 */
const {
  palette,
  brush,
  disabled = false,
  pointed = false,
} = defineProps<{ palette: readonly Swatch[]; brush: Paint | null; disabled?: boolean; pointed?: boolean }>();
const emit = defineEmits<{ pick: [color: Paint] }>();
const { t } = useI18n();
</script>

<template>
  <div
    role="group"
    :data-pointed="pointed || undefined"
    :aria-label="t('play.palette')"
    class="flex flex-wrap content-center-safe items-center justify-center gap-x-[12px] gap-y-(--swatch-gap,12px)"
  >
    <button
      v-for="{ color, shade, name } in palette"
      :key="color"
      type="button"
      class="piece piece-own relative size-target shrink-0 rounded-full border-2 border-line-strong disabled:opacity-60"
      :class="{ 'ring-4 ring-ink ring-offset-2 ring-offset-page': color === brush, 'animate-nudge ring-4 ring-hint': pointed }"
      :style="{ backgroundColor: shade }"
      :aria-label="colorLabel(name)"
      :aria-pressed="color === brush"
      :data-color="color"
      :disabled
      @click="emit('pick', color)"
    >
      <span
        v-if="color === brush"
        class="absolute -top-1.5 -right-1.5 rounded-full border-2 border-select-ledge bg-select p-0.5 text-on-select"
        aria-hidden="true"
      >
        <Check :size="16" :stroke-width="3" />
      </span>
    </button>
  </div>
</template>

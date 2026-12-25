<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue';
import { computed, onMounted, useTemplateRef } from 'vue';
import { useI18n } from '../../i18n';
import { useNavigation } from '../../navigation';
import { forTheEar } from '../../wording';
import IconButton from './IconButton.vue';

/**
 * A screen's bar: back, its title, and room for a control at the end. `home` has no way back, and `start` takes its place (the mascot);
 * its title is the wordmark, larger. Where the bar is cramped (`@max-cramped`, styles.css) `start`, a picture alone, makes way for the
 * title, and a word of the title too wide for the bar breaks at its soft hyphen ("Flag\u00ADmingo") or a syllable rather than run under
 * the control. A screen reader hears the title whole. Its ends are `--bar-inset` (1 rem) inside the screen's width, as a body's are; a
 * screen whose body is a tray as wide as the bar (`.screen-narrow` on a desk) sets it to 0, so the back button lines up with the tray.
 */
const { title, home = false } = defineProps<{ title: string; home?: boolean }>();
const { t } = useI18n();
const navigation = useNavigation();
const heading = useTemplateRef('heading');
// The title as the ear takes it, where that differs from what the eye reads.
const heard = computed(() => (forTheEar(title) === title ? undefined : forTheEar(title)));
// A screen that opens tells a screen reader which it is.
onMounted(() => {
  if (!home) heading.value?.focus();
});
</script>

<template>
  <header class="@container mx-auto flex w-full max-w-(--screen-width) shrink-0 items-center gap-3 px-[var(--bar-inset,1rem)] py-3">
    <IconButton v-if="!home" :icon="ArrowLeft" :label="t('common.back')" @click="navigation.back()" />
    <span v-else-if="$slots.start" class="contents @max-cramped:hidden"><slot name="start" /></span>
    <h1
      ref="heading"
      tabindex="-1"
      class="min-w-0 flex-1 font-black tracking-tight wrap-anywhere outline-none @max-cramped:hyphens-auto"
      :class="home ? 'text-brand' : 'text-title'"
      :aria-label="heard"
    >
      {{ title }}
    </h1>
    <slot />
  </header>
</template>

<script setup lang="ts">
import { linesForFlag } from '@flags/app';
import { House, RotateCw } from '@lucide/vue';
import { onMounted, useTemplateRef, type ComponentPublicInstance } from 'vue';
import { useI18n } from '../../i18n';
import { useNavigation } from '../../navigation';
import { useVoice } from '../../voice';
import { useWording } from '../../wording';
import Confetti from '../ui/Confetti.vue';
import Mascot from '../ui/Mascot.vue';
import UiButton from '../ui/UiButton.vue';
import FlagGallery from './FlagGallery.vue';

/**
 * A game's end: the mascot jumping for joy among a burst of confetti (none in a phone held sideways, where it would hide the mascot), then
 * on a white tray `score` in words where there is one and the flags that were found, each saying its name at a press, then where to go
 * now. Where there is room (`roomy`) they stand together in the middle of the screen; on a phone the buttons keep to the bottom.
 */
const { codes, score } = defineProps<{ codes: readonly string[]; score: string | null }>();
const emit = defineEmits<{ again: [] }>();
const { t } = useI18n();
const { shownLines } = useWording();
const navigation = useNavigation();
const voice = useVoice();
// The board is gone, and the focus with it.
const again = useTemplateRef<ComponentPublicInstance>('again');
onMounted(() => (again.value!.$el as HTMLElement).focus());
</script>

<template>
  <section class="mx-auto flex h-full max-w-5xl flex-col gap-4 roomy:justify-center-safe">
    <div class="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto pb-2 text-center short:flex-row short:items-start roomy:flex-initial">
      <div class="relative flex w-full shrink-0 justify-center short:w-auto">
        <div class="contents short:hidden"><Confetti /></div>
        <Mascot pose="happy" />
      </div>
      <div class="tray piece flex w-full flex-col items-center gap-3 rounded-card bg-surface p-4">
        <h2 class="text-title font-black tracking-tight">{{ shownLines([{ kind: 'round-over' }]) }}</h2>
        <p v-if="score !== null" class="text-label font-extrabold">{{ score }}</p>
        <FlagGallery :codes :label="t('play.found')" @say="voice.say(linesForFlag($event))" />
      </div>
    </div>
    <!-- Two across where both words fit on one line, else one over the other. 11rem holds the longest today, "Spela igen", with about
         5 px to spare at 412 px: a locale with a longer word needs a wider minimum. -->
    <div class="grid shrink-0 grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
      <UiButton ref="again" :icon="RotateCw" @click="emit('again')">{{ t('play.again') }}</UiButton>
      <UiButton kind="quiet" :icon="House" @click="navigation.home()">{{ t('play.home') }}</UiButton>
    </div>
  </section>
</template>

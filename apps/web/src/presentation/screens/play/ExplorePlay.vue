<script setup lang="ts">
import { linesForFlag, linesForOpening, readProgress } from '@flags/app';
import { collected } from '@flags/domain';
import type { Region } from '@flags/countries';
import { Backpack } from '@lucide/vue';
import { computed, onBeforeUnmount, shallowRef } from 'vue';
import FlagGallery from '../../components/game/FlagGallery.vue';
import IconButton from '../../components/ui/IconButton.vue';
import Sheet from '../../components/ui/Sheet.vue';
import { useI18n } from '../../i18n';
import { useServices } from '../../services';
import { whenAway } from '../../session';
import { useSettingsStore } from '../../stores/settings';
import { useVoice } from '../../voice';
import { useWording } from '../../wording';
import PlayLayout from '../PlayLayout.vue';

/** Learn the flags: every flag of the place, each saying its name. The flags the player has found in the games are behind a button. */
const { region } = defineProps<{ region: Region }>();
const { t } = useI18n();
const { byName } = useWording();
const { storage } = useServices();
const settings = useSettingsStore();
const voice = useVoice();
const flags = computed(() => byName(region.countries));
/** Null while the sheet is closed. */
const mine = shallowRef<readonly string[] | null>(null);

function openMine(): void {
  mine.value = byName(collected(readProgress(storage)));
  if (settings.level === 'easy') voice.sayText(t(mine.value.length === 0 ? 'play.noneFound' : 'play.found'));
}

voice.say(linesForOpening(settings.level, 'explore', region));
whenAway(voice.stop);
onBeforeUnmount(voice.stop);
</script>

<template>
  <PlayLayout>
    <template #controls><IconButton :icon="Backpack" :label="t('play.found')" @click="openMine" /></template>
    <div class="scroll-part h-full">
      <FlagGallery class="mx-auto max-w-5xl" :codes="flags" :label="t('modes.explore')" @say="voice.say(linesForFlag($event))" />
    </div>
    <Sheet v-if="mine !== null" :title="t('play.found')" @close="mine = null">
      <p v-if="mine.length === 0" class="text-label">{{ t('play.noneFound') }}</p>
      <FlagGallery v-else :codes="mine" :label="t('play.found')" @say="voice.say(linesForFlag($event))" />
    </Sheet>
  </PlayLayout>
</template>

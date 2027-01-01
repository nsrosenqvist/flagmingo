<script setup lang="ts">
import { linesForChoosing, linesForTile, startOf } from '@flags/app';
import { Settings, Sprout, TreeDeciduous, Trees } from '@lucide/vue';
import { LEVELS, modesFor, type Level, type ModeId } from '@flags/domain';
import { computed } from 'vue';
import ChoiceCard from '../components/ui/ChoiceCard.vue';
import IconButton from '../components/ui/IconButton.vue';
import Mascot from '../components/ui/Mascot.vue';
import SegmentedChoice from '../components/ui/SegmentedChoice.vue';
import TopBar from '../components/ui/TopBar.vue';
import { useI18n } from '../i18n';
import { useNavigation } from '../navigation';
import { useServices } from '../services';
import { useSettingsStore } from '../stores/settings';
import { useVoice } from '../voice';
import CardScreen from './CardScreen.vue';
import { MODE_TINTS } from './modeTints';
import ModePicture from './ModePicture.vue';

const { t } = useI18n();
const { catalog } = useServices();
const navigation = useNavigation();
const settings = useSettingsStore();
const voice = useVoice();
const LEVEL_ICONS = { easy: Sprout, medium: TreeDeciduous, hard: Trees } as const;
const levels = computed(() => LEVELS.map((level) => ({ value: level, label: t(`home.levels.${level}`), icon: LEVEL_ICONS[level] })));
const modes = computed(() => modesFor(settings.level));

/** A level says its name at every press, the one already chosen too: a child who can't read hears what the picture means. */
const sayLevel = (level: Level): void => voice.sayText(t(`home.levels.${level}`));

/** On easy there is no choice of where unless the game needs a small place: where the places come first, the game is named here. */
function open(mode: ModeId): void {
  const start = startOf(mode, settings.level, catalog);
  voice.say(linesForChoosing(settings.level, mode));
  navigation.go(start ? { name: 'play', mode, region: start.id } : { name: 'regions', mode });
}
</script>

<template>
  <CardScreen :count="modes.length" :label="t('home.games')">
    <template #bar>
      <TopBar home :title="t('common.appName')">
        <template #start><Mascot pose="standing" /></template>
        <IconButton :icon="Settings" :label="t('home.settings')" @click="navigation.go({ name: 'settings' })" />
      </TopBar>
    </template>
    <template #above>
      <SegmentedChoice v-model="settings.level" :label="t('home.level')" label-hidden :options="levels" @pick="sayLevel" />
    </template>
    <template #default="{ place }">
      <ChoiceCard
        v-for="(mode, index) in modes"
        :key="mode"
        :label="t(`modes.${mode}`)"
        :reading="linesForTile(settings.level, mode)"
        :tint="MODE_TINTS[mode]"
        :style="place(index)"
        @click="open(mode)"
      >
        <ModePicture :mode="mode" />
      </ChoiceCard>
    </template>
  </CardScreen>
</template>

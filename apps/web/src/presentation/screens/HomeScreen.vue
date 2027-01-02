<script setup lang="ts">
import { linesForChoosing, linesForTile } from '@flags/app';
import { MODES, type ModeId } from '@flags/domain';
import { Settings } from '@lucide/vue';
import ChoiceCard from '../components/ui/ChoiceCard.vue';
import IconButton from '../components/ui/IconButton.vue';
import Mascot from '../components/ui/Mascot.vue';
import TopBar from '../components/ui/TopBar.vue';
import { useI18n } from '../i18n';
import { useNavigation } from '../navigation';
import { entryOf } from '../screenShown';
import { useServices } from '../services';
import { useSettingsStore } from '../stores/settings';
import { useVoice } from '../voice';
import CardScreen from './CardScreen.vue';
import { MODE_TINTS } from './modeTints';
import ModePicture from './ModePicture.vue';

/** Every game, each at a level of its own, which is chosen on its page (`RegionsScreen`). */
const { t } = useI18n();
const { catalog } = useServices();
const navigation = useNavigation();
const settings = useSettingsStore();
const voice = useVoice();

/** The game says its name here, at every level: a child who can't read hears what was pressed. */
function open(mode: ModeId): void {
  voice.say(linesForChoosing(mode));
  navigation.go(entryOf(mode, catalog));
}
</script>

<template>
  <CardScreen :count="MODES.length" :label="t('home.games')">
    <template #bar>
      <TopBar home :title="t('common.appName')">
        <template #start><Mascot pose="standing" /></template>
        <IconButton :icon="Settings" :label="t('home.settings')" @click="navigation.go({ name: 'settings' })" />
      </TopBar>
    </template>
    <template #default="{ place }">
      <ChoiceCard
        v-for="(mode, index) in MODES"
        :key="mode"
        :label="t(`modes.${mode}`)"
        :reading="linesForTile(settings.levelOf(mode), mode)"
        :tint="MODE_TINTS[mode]"
        :style="place(index)"
        @click="open(mode)"
      >
        <ModePicture :mode="mode" />
      </ChoiceCard>
    </template>
  </CardScreen>
</template>

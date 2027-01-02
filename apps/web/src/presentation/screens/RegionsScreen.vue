<script setup lang="ts">
import { linesForStart, regionsFor, startOf } from '@flags/app';
import { levelsOf, type Level, type ModeId } from '@flags/domain';
import { Sprout, TreeDeciduous, Trees } from '@lucide/vue';
import { computed, shallowRef } from 'vue';
import FlagImage from '../components/game/FlagImage.vue';
import ChoiceCard from '../components/ui/ChoiceCard.vue';
import SegmentedChoice from '../components/ui/SegmentedChoice.vue';
import TopBar from '../components/ui/TopBar.vue';
import { useI18n } from '../i18n';
import { useNavigation } from '../navigation';
import { useServices } from '../services';
import { useSettingsStore } from '../stores/settings';
import { useVoice } from '../voice';
import { regionLabel } from '../wording';
import CardScreen from './CardScreen.vue';
import { MODE_TINTS } from './modeTints';
import ModePicture from './ModePicture.vue';

/**
 * A game's own page, where what is chosen before it starts is: its level, where it has more than one, and where in the world it is about,
 * each place told by the flags of its best-known countries; or, at a level with no choice of place, one large card that starts it. Nothing
 * starts by itself. The level marked is the one the game was last played at, and another picked is the game's once it starts.
 */
const { mode } = defineProps<{ mode: ModeId }>();
const FLAGS_SHOWN = 4;
/** Hardly alike, and each from its own continent. */
const WORLD_FLAGS = ['GB', 'JP', 'BR', 'ZA'];
const { t } = useI18n();
const { catalog } = useServices();
const navigation = useNavigation();
const settings = useSettingsStore();
const voice = useVoice();

const LEVEL_ICONS = { easy: Sprout, medium: TreeDeciduous, hard: Trees } as const;
const levels = levelsOf(mode).map((value) => ({ value, label: t(`home.levels.${value}`), icon: LEVEL_ICONS[value] }));
const level = shallowRef(settings.levelOf(mode));
/** A level says its name at every press, the one already marked too: a child who can't read hears what the picture means. */
const sayLevel = (picked: Level): void => voice.sayText(t(`home.levels.${picked}`));

/** Where the game starts at the level marked with no choice of place, which has one card. */
const start = computed(() => startOf(mode, level.value, catalog));
/** The places with a card under a level. */
const placesAt = (at: Level) => {
  const only = startOf(mode, at, catalog);
  return only ? [only] : regionsFor(mode, at, settings.home, catalog);
};
const counts = computed(() => levels.map(({ value }) => placesAt(value).length));
const regions = computed(() =>
  placesAt(level.value).map(({ id, countries }) => ({
    id,
    name: regionLabel(id),
    flags: id === 'world' ? WORLD_FLAGS : [...countries].sort((a, b) => catalog.countryOf(a).tier - catalog.countryOf(b).tier).slice(0, FLAGS_SHOWN),
  })),
);

function play(region: string): void {
  settings.startedAt(mode, level.value);
  navigation.go({ name: 'play', mode, region });
}
</script>

<template>
  <CardScreen :count="regions.length" :counts>
    <template #bar><TopBar :title="t(`modes.${mode}`)" /></template>
    <template v-if="levels.length > 1" #above>
      <SegmentedChoice v-model="level" :label="t('home.level')" label-hidden :options="levels" @pick="sayLevel" />
    </template>
    <template #default="{ place }">
      <ChoiceCard
        v-if="start"
        alone
        :label="t('home.play')"
        :reading="linesForStart(level, mode)"
        :tint="MODE_TINTS[mode]"
        :style="place(0)"
        @click="play(start.id)"
      >
        <ModePicture :mode="mode" />
      </ChoiceCard>
      <template v-else>
        <ChoiceCard v-for="(region, order) in regions" :key="region.id" :label="region.name" :style="place(order)" @click="play(region.id)">
          <span class="grid size-full gap-2 p-3" :class="{ 'grid-cols-2': region.flags.length > 1, 'grid-rows-2': region.flags.length > 2 }">
            <span v-for="(code, index) in region.flags" :key="code" :class="{ 'col-span-2': region.flags.length === 3 && index === 2 }"
              ><FlagImage :code="code"
            /></span>
          </span>
        </ChoiceCard>
      </template>
    </template>
  </CardScreen>
</template>

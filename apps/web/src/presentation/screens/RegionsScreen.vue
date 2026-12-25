<script setup lang="ts">
import { regionsFor } from '@flags/app';
import type { ModeId } from '@flags/domain';
import { computed } from 'vue';
import FlagImage from '../components/game/FlagImage.vue';
import ChoiceCard from '../components/ui/ChoiceCard.vue';
import TopBar from '../components/ui/TopBar.vue';
import { useI18n } from '../i18n';
import { useNavigation } from '../navigation';
import { useServices } from '../services';
import { useSettingsStore } from '../stores/settings';
import { regionLabel } from '../wording';
import CardScreen from './CardScreen.vue';

/** Where in the world a game is about, each place told by the flags of its best-known countries. */
const { mode } = defineProps<{ mode: ModeId }>();
const FLAGS_SHOWN = 4;
/** Hardly alike, and each from its own continent. */
const WORLD_FLAGS = ['GB', 'JP', 'BR', 'ZA'];
const { t } = useI18n();
const { catalog } = useServices();
const navigation = useNavigation();
const settings = useSettingsStore();

const regions = computed(() =>
  regionsFor(mode, settings.level, settings.home, catalog).map(({ id, countries }) => ({
    id,
    name: regionLabel(id),
    flags: id === 'world' ? WORLD_FLAGS : [...countries].sort((a, b) => catalog.countryOf(a).tier - catalog.countryOf(b).tier).slice(0, FLAGS_SHOWN),
  })),
);
</script>

<template>
  <CardScreen :count="regions.length">
    <template #bar><TopBar :title="t(`modes.${mode}`)" /></template>
    <template #default="{ place }">
      <ChoiceCard
        v-for="(region, order) in regions"
        :key="region.id"
        :label="region.name"
        :style="place(order)"
        @click="navigation.go({ name: 'play', mode, region: region.id })"
      >
        <span class="grid size-full gap-2 p-3" :class="{ 'grid-cols-2': region.flags.length > 1, 'grid-rows-2': region.flags.length > 2 }">
          <span v-for="(code, index) in region.flags" :key="code" :class="{ 'col-span-2': region.flags.length === 3 && index === 2 }"
            ><FlagImage :code="code"
          /></span>
        </span>
      </ChoiceCard>
    </template>
  </CardScreen>
</template>

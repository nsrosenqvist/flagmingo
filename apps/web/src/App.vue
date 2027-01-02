<script setup lang="ts">
import { computed, onScopeDispose, watch } from 'vue';
import { updateQuietly } from './presentation/appUpdate';
import { useIconStyle } from './presentation/iconStyle';
import { hashOf, useNavigation } from './presentation/navigation';
import { useReadAloud } from './presentation/readAloud/useReadAloud';
import HomeScreen from './presentation/screens/HomeScreen.vue';
import PlayScreen from './presentation/screens/PlayScreen.vue';
import RegionsScreen from './presentation/screens/RegionsScreen.vue';
import SettingsScreen from './presentation/screens/SettingsScreen.vue';
import SourcesScreen from './presentation/screens/SourcesScreen.vue';
import { screenOf } from './presentation/screenShown';
import { useServices } from './presentation/services';
import { useSettingsStore } from './presentation/stores/settings';

const { catalog, updates } = useServices();
useIconStyle();
const navigation = useNavigation();
const { route } = navigation;
// Sets the game's language before the first screen is drawn.
const settings = useSettingsStore();
// Every control with words on it reads them aloud when it is held (`v-readable`), on every screen.
useReadAloud();
const screen = computed(() => screenOf(route.value, settings.levelOf, settings.home, catalog));
// An address that names what isn't there is made the screen's, so that Back and a reload find what is shown.
watch(
  screen,
  (shown) => {
    if (hashOf(shown) !== hashOf(route.value)) navigation.correct(shown);
  },
  { immediate: true },
);
// A newer version waits for a moment out of a game: the screen shown, which the address alone doesn't say.
onScopeDispose(updateQuietly(updates, screen, document));
</script>

<template>
  <HomeScreen v-if="screen.name === 'home'" />
  <RegionsScreen v-else-if="screen.name === 'regions'" :key="screen.mode" :mode="screen.mode" />
  <PlayScreen v-else-if="screen.name === 'play'" :key="`${screen.mode} ${screen.region}`" :mode="screen.mode" :region="screen.region" />
  <SettingsScreen v-else-if="screen.name === 'settings'" />
  <SourcesScreen v-else />
</template>

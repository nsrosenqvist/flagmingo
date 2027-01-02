import { homeOf, homeRegionOf, isSilent, levelOf, localeOf, playedAt, readSettings, toggleSound, turnHeard, writeSettings, type Settings } from '@flags/app';
import type { Level, ModeId } from '@flags/domain';
import { defineStore } from 'pinia';
import { computed, shallowRef, watch } from 'vue';
import { useGameData } from '../gameData';
import { currentLocale, setLocale, type Locale } from '../i18n';
import { useServices } from '../services';

/** The player's choices, kept on the device as they are made. Changing the language changes the app's at once. */
export const useSettingsStore = defineStore('settings', () => {
  const { settings: catalog, names } = useGameData();
  const { storage, aloud, deviceLanguages, deviceRegion } = useServices();
  const settings = shallowRef(readSettings(storage, catalog));

  function keep(chosen: Settings): void {
    settings.value = chosen;
    writeSettings(storage, chosen);
  }
  const change = (choice: Partial<Pick<Settings, 'language' | 'home'>>): void => keep({ ...settings.value, ...choice });

  const language = computed({ get: () => settings.value.language, set: (chosen) => change({ language: chosen }) });
  const voiceOn = computed({ get: () => settings.value.voice, set: (voice) => keep(turnHeard(settings.value, { voice })) });
  const soundsOn = computed({ get: () => settings.value.sounds, set: (sounds) => keep(turnHeard(settings.value, { sounds })) });
  /** Whether nothing is heard, and a press on a game's sound button, which silences all or brings it back. */
  const silent = computed(() => isSilent(settings.value));
  const pressSound = (): void => keep(toggleSound(settings.value));
  /** The level a game is at, and a game started at one, which is then the game's. */
  const levelOfGame = (mode: ModeId): Level => levelOf(settings.value, mode);
  const startedAt = (mode: ModeId, level: Level): void => keep(playedAt(settings.value, mode, level));
  /** The player's part of the world (ADR 0003): the one chosen, else the device's. */
  const home = computed(() => homeOf(settings.value, deviceRegion, catalog));
  /** The home's id, to choose one by: an id that is no home region changes nothing. */
  const homeId = computed({
    get: () => home.value.id,
    set: (id) => {
      if (homeRegionOf(id, catalog)) change({ home: id });
    },
  });
  /** The language asked for: the one chosen, else the device's. */
  const locale = computed(() => localeOf(settings.value, deviceLanguages, catalog));
  /** The language the words are in now: the one asked for, once its words are here. */
  const shown = computed(() => currentLocale());
  /** The language on its way, while its words are fetched. */
  const coming = shallowRef<Locale | null>(null);
  /** The language last asked for whose words couldn't be fetched, the one before it still shown (`setLocale`); until another is asked. */
  const failed = shallowRef<Locale | null>(null);
  async function show(chosen: Locale): Promise<void> {
    coming.value = chosen;
    failed.value = null;
    const switched = await setLocale(chosen, names);
    // One asked for meanwhile has the say: while the words were fetched (even the same language again), or after `setLocale`
    // answered and before this goes on.
    if (switched === 'overtaken' || coming.value !== chosen) return;
    coming.value = null;
    if (switched === 'failed') failed.value = chosen;
  }
  watch(locale, (chosen) => void show(chosen), { immediate: true, flush: 'sync' });
  /**
   * The language in the picker: the one on its way, else the one shown, so one that couldn't be fetched isn't left there as if it
   * were. Picking it again asks for it again.
   */
  const picked = computed({
    get: () => coming.value ?? shown.value,
    set: (chosen: Locale) => {
      if (chosen !== locale.value) change({ language: chosen });
      else if (chosen !== shown.value) void show(chosen);
    },
  });
  // The one place the switches reach what is heard: the voice's its words, the sounds' its sounds.
  watch(voiceOn, (on) => (aloud.voiceOn = on), { immediate: true, flush: 'sync' });
  watch(soundsOn, (on) => (aloud.soundsOn = on), { immediate: true, flush: 'sync' });

  return { levelOf: levelOfGame, startedAt, language, voiceOn, soundsOn, silent, pressSound, home, homeId, locale, shown, picked, failed };
});

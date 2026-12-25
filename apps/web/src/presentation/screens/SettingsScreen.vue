<script setup lang="ts">
import { BookOpen, MapPin, Volume2 } from '@lucide/vue';
import { homeRegionsIn } from '@flags/app';
import type { Locale } from '@flags/countries';
import { computed, shallowRef, toRef, useId, type Ref } from 'vue';
import SegmentedChoice from '../components/ui/SegmentedChoice.vue';
import SelectChoice from '../components/ui/SelectChoice.vue';
import Sheet from '../components/ui/Sheet.vue';
import TopBar from '../components/ui/TopBar.vue';
import UiButton from '../components/ui/UiButton.vue';
import { useI18n } from '../i18n';
import { useNavigation } from '../navigation';
import { useServices } from '../services';
import { useSettingsStore } from '../stores/settings';
import { useVoice, useVoicesChanged } from '../voice';
import { regionLabel } from '../wording';

const { t } = useI18n();
const navigation = useNavigation();
const settings = useSettingsStore();
const { catalog, voices } = useServices();
const voice = useVoice();
const voicesChanged = useVoicesChanged();

/** Each language by its own name, in the EU's order (by the name in the language itself), so a child finds theirs as it is written. */
const languages = catalog.languages.map(({ locale, endonym }) => ({ value: locale, label: endonym, lang: locale }));
/**
 * The language the game is in: the one chosen, else the device's. Choosing one keeps it, whatever the device's later. The picker shows
 * the one whose words are shown, or on their way: one that couldn't be fetched goes back to the one before it (`settings.picked`).
 */
const language = computed<Locale>({ get: () => settings.picked, set: (locale) => (settings.picked = locale) });
/** What is heard, on or off: the voice and the sound effects each have their words for it, as some languages bend them by the name. */
const onOff = (what: 'voice' | 'sounds') => (['on', 'off'] as const).map((value) => ({ value, label: t(`settings.${what}.${value}`) }));
const choiceOf = (isOn: Ref<boolean>) => computed<'on' | 'off'>({ get: () => (isOn.value ? 'on' : 'off'), set: (value) => (isOn.value = value === 'on') });
const voiceChoice = choiceOf(toRef(settings, 'voiceOn'));
const soundsChoice = choiceOf(toRef(settings, 'soundsOn'));
const homes = computed(() => homeRegionsIn(catalog).map(({ id }) => ({ value: id, label: regionLabel(id) })));
const choosingHome = shallowRef(false);
const homeTitle = useId();
const homeAbout = useId();
/** Whether the device can't say the language the words are in, not the one still on its way. */
const isMute = computed(() => voicesChanged.value >= 0 && voices.hasVoice(settings.shown) === false);
const muteNote = useId();
const failedNote = useId();
const notes = computed(() => [settings.failed && failedNote, isMute.value && muteNote].filter(Boolean).join(' ') || undefined);
</script>

<template>
  <div class="screen screen-narrow">
    <TopBar :title="t('settings.title')" />
    <main class="screen-body">
      <div class="flex flex-col gap-8">
        <section class="flex flex-col items-start">
          <SelectChoice v-model="language" :label="t('settings.language.title')" :options="languages" :describedby="notes" />
          <!--
            Said as it appears, where a language couldn't be fetched or has no voice, and with the picker when it is reached again. Always
            in the page, as a screen reader hears only a region it already knows.
          -->
          <div aria-live="polite">
            <p v-if="settings.failed" :id="failedNote" class="text-body mt-3">{{ t('settings.language.failed') }}</p>
            <p v-if="isMute" :id="muteNote" class="text-body mt-3 text-muted">{{ t('settings.voice.none') }}</p>
          </div>
        </section>
        <section class="flex flex-col items-start gap-3">
          <SegmentedChoice v-model="voiceChoice" :label="t('settings.voice.title')" :options="onOff('voice')" />
          <UiButton v-if="!isMute" kind="quiet" :icon="Volume2" :disabled="!settings.voiceOn" @click="voice.say([{ kind: 'find', code: 'SE' }])">
            {{ t('settings.voice.try') }}
          </UiButton>
        </section>
        <section>
          <!-- Turned on, it is heard: what the sounds are, at once. -->
          <SegmentedChoice
            v-model="soundsChoice"
            :label="t('settings.sounds.title')"
            :options="onOff('sounds')"
            @pick="(picked) => picked === 'on' && voice.say([], 'right')"
          />
        </section>
        <section class="flex flex-col items-start gap-3" :aria-labelledby="homeTitle">
          <h2 :id="homeTitle" class="text-label font-bold">{{ t('settings.home.title') }}</h2>
          <UiButton kind="quiet" :icon="MapPin" aria-haspopup="dialog" @click="choosingHome = true">{{ regionLabel(settings.homeId) }}</UiButton>
        </section>
        <div>
          <UiButton kind="link" :icon="BookOpen" @click="navigation.go({ name: 'sources' })">{{ t('settings.sources.open') }}</UiButton>
        </div>
      </div>
    </main>
    <Sheet v-if="choosingHome" :title="t('settings.home.title')" @close="choosingHome = false">
      <p :id="homeAbout" class="text-body text-muted">{{ t('settings.home.about') }}</p>
      <SegmentedChoice v-model="settings.homeId" :labelledby="homeAbout" stacked :options="homes" @pick="navigation.back()" />
    </Sheet>
  </div>
</template>

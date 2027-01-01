import type { Sound, Voice } from '@flags/app';
import { computed, onScopeDispose, ref, type Ref } from 'vue';
import { currentLocale } from './i18n';
import { useServices } from './services';
import { useSettingsStore } from './stores/settings';
import { useWording } from './wording';

/** What the sessions speak with, and what the screens need besides. */
export interface ScreenVoice extends Voice {
  /** Whether words said are heard: it is on, and the device can speak the language. */
  readonly isHeard: Readonly<Ref<boolean>>;
  /** Whether words said wait for the player's first tap (`DeviceVoices.waitsForTap`): the question bar's speaker then nudges. */
  readonly waitsForTap: Readonly<Ref<boolean>>;
  /** Says words that are on the screen: a mode's name, a region's. */
  sayText(text: string): void;
  /**
   * Says words the player asked to have read, in a voice of the device's own alone: without one they stay unsaid, as with the voice off.
   * `onOver` is told once they are over: said, cut by what is said next, or not said.
   */
  readText(text: string, onOver: () => void): void;
}

/** The device's voice in the game's language, and the game's sounds before it: each silent when the player switched it off. */
export function useVoice(): ScreenVoice {
  const { voices, aloud } = useServices();
  const { heardLines } = useWording();
  const settings = useSettingsStore();
  const hear = (text: string, sound: Sound | null = null): void => aloud.say(text, currentLocale(), sound);
  const changes = useVoicesChanged();
  const isHeard = computed(() => {
    void changes.value;
    return settings.voiceOn && voices.hasVoice(currentLocale()) !== false;
  });
  const waitsForTap = computed(() => {
    void changes.value;
    return isHeard.value && voices.waitsForTap();
  });
  return {
    isHeard,
    waitsForTap,
    get playsSounds() {
      return aloud.soundsOn;
    },
    sayText: (text) => hear(text),
    readText: (text, onOver) => (voices.hasOwnVoice(currentLocale()) === false ? onOver() : aloud.say(text, currentLocale(), null, onOver)),
    say: (lines, sound) => hear(heardLines(lines), sound),
    stop: () => aloud.stop(),
  };
}

/** Counts up when the device's voices change, or its wait for a tap, so that what asks `hasVoice` or `waitsForTap` asks again. */
export function useVoicesChanged(): Readonly<Ref<number>> {
  const changes = ref(0);
  onScopeDispose(useServices().voices.onChange(() => changes.value++));
  return changes;
}

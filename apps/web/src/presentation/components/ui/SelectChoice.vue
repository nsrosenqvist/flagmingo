<script setup lang="ts" generic="T extends string">
import { ChevronDown } from '@lucide/vue';
import { useId } from 'vue';

/**
 * One of a long list of words, chosen in the device's own picker: a native `<select>`, which every phone, browser and screen reader
 * knows. Its label is above it, as a `SegmentedChoice`'s is. An option in another language than the page's says which (`lang`), so a
 * screen reader reads "Ελληνικά" in Greek. `describedby` names what is said about the choice made, as a note under it. It is a white
 * piece, as `SegmentedChoice`'s track is (on a `tray`, the tray's shade), its chevron saying it opens; it doesn't sink when pressed, as
 * what it opens is the device's own list, not a choice made.
 */
const { label, options, describedby } = defineProps<{
  label: string;
  options: readonly { readonly value: T; readonly label: string; readonly lang?: string }[];
  describedby?: string;
}>();
const model = defineModel<T>({ required: true });
const id = useId();
</script>

<template>
  <div class="flex w-full flex-col">
    <label :for="id" class="text-label mb-3 font-bold">{{ label }}</label>
    <div class="relative">
      <select
        :id="id"
        v-model="model"
        :aria-describedby="describedby"
        class="piece text-body min-h-target w-full cursor-pointer appearance-none rounded-card ps-4 pe-12 font-bold text-ink"
      >
        <option v-for="option in options" :key="option.value" :value="option.value" :lang="option.lang">{{ option.label }}</option>
      </select>
      <ChevronDown :size="24" aria-hidden="true" class="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-ink" />
    </div>
  </div>
</template>

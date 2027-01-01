<script setup lang="ts">
import { vReadable } from '../../readAloud/readable';
import { useWording } from '../../wording';
import FlagImage from './FlagImage.vue';

/** Flags with their names, where nothing is asked: the ones found in a round, and the ones to look at in explore. A press says the name, and so does a hold. */
const { codes, label } = defineProps<{ codes: readonly string[]; label: string }>();
const emit = defineEmits<{ say: [code: string] }>();
const { countryLabel } = useWording();
</script>

<template>
  <div class="@container w-full">
    <ul class="grid grid-cols-2 gap-3 @md:grid-cols-3 @2xl:grid-cols-4 @4xl:grid-cols-5" :aria-label="label">
      <li v-for="code in codes" :key="code">
        <button v-readable="countryLabel(code)" type="button" class="press-card flex size-full flex-col items-center gap-2 p-3" @click="emit('say', code)">
          <span class="h-16 w-full"><FlagImage :code="code" /></span>
          <span class="text-body flex grow items-center text-center font-bold">{{ countryLabel(code) }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>

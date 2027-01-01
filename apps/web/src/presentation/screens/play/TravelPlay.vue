<script setup lang="ts">
import type { GameChoice } from '@flags/app';
import type { MapSize } from '@flags/domain';
import { onMounted, shallowRef, useTemplateRef } from 'vue';
import { mapIn } from '../../map/mapRoom';
import PlayLayout from '../PlayLayout.vue';
import TripPlay from './TripPlay.vue';

/**
 * A trip on the map. Which countries are lit up together hangs on how large the map is, so that each can be pressed with a finger: its
 * room is measured first, in the layout it will have, before anything is on the screen.
 */
const { choice } = defineProps<{ choice: GameChoice }>();
const emit = defineEmits<{ again: [] }>();
const map = shallowRef<MapSize | null>(null);
const room = useTemplateRef<HTMLElement>('room');
onMounted(() => (map.value = mapIn(room.value!.getBoundingClientRect())));
</script>

<template>
  <PlayLayout v-if="map === null" :asked="[]" wide><div ref="room" class="size-full" /></PlayLayout>
  <TripPlay v-else :choice :map @again="emit('again')" />
</template>

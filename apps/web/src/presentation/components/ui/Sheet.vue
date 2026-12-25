<script setup lang="ts">
import { X } from '@lucide/vue';
import { onBeforeUnmount, onMounted, useId, useTemplateRef } from 'vue';
import { useI18n } from '../../i18n';
import { useNavigation } from '../../navigation';
import IconButton from './IconButton.vue';

/**
 * A dialog over the screen: at the bottom of a phone, in the middle of anything wider. Mounted is open: show it with `v-if` and
 * drop it at `close`. The device's Back, Escape, the cross and a press outside all close it. The title and the cross stay as a long
 * content scrolls. It is a tray (styles.css): the pieces in it lie a shade off its white.
 */
const { title } = defineProps<{ title: string }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const navigation = useNavigation();
const dialog = useTemplateRef('dialog');
const titleId = useId();
let release = (): void => undefined;

onMounted(() => {
  dialog.value?.showModal();
  release = navigation.openLayer(() => emit('close'));
});
onBeforeUnmount(() => release());

function pressed(event: MouseEvent): void {
  if (event.target === dialog.value) navigation.back();
}
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    class="tray m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-card bg-surface text-ink backdrop:bg-scrim sm:m-auto sm:w-120 sm:rounded-card"
    @cancel.prevent="navigation.back()"
    @click="pressed"
  >
    <div class="flex flex-col gap-4 p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <header class="sticky top-0 z-10 -mx-4 -mt-4 flex items-center justify-between gap-3 bg-surface px-4 pt-4 pb-2">
        <h2 :id="titleId" class="text-title font-black tracking-tight text-balance">{{ title }}</h2>
        <IconButton :icon="X" :label="t('common.close')" @click="navigation.back()" />
      </header>
      <slot />
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { Check, Pointer } from '@lucide/vue';
import { onMounted, ref, useId, useTemplateRef } from 'vue';
import { useI18n } from '../../i18n';
import { useWording } from '../../wording';
import UiButton from '../ui/UiButton.vue';

/**
 * The name, written. `missed` is the last answer, shown back where no country has that name; `right` the country just answered: then the
 * button goes on. `hinted` is the one pointed out after two misses: a press on its name answers with it. The field stays, and keeps the
 * focus and the phone's keyboard, from one question to the next. The browser must not suggest or correct the answer.
 */
const { missed = null, right = null, hinted = null } = defineProps<{ missed?: string | null; right?: string | null; hinted?: string | null }>();
const emit = defineEmits<{ answer: [text: string]; next: [] }>();
const { t } = useI18n();
const { countryLabel } = useWording();
const text = ref('');
const id = useId();
const input = useTemplateRef('input');

// Where there is a real keyboard. On a phone it would open one over the board before the player has seen it.
onMounted(() => {
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) input.value!.focus();
});

function submit(): void {
  if (right !== null) return emit('next');
  const written = text.value.trim();
  if (written === '') return;
  emit('answer', written);
  text.value = '';
}
</script>

<template>
  <form class="flex flex-col gap-3" autocomplete="off" @submit.prevent="submit">
    <!-- The field takes the room the button leaves; where the button's word can't fit beside it (a large font), the button goes under. -->
    <div class="flex flex-wrap gap-2">
      <label :for="id" class="sr-only">{{ t('play.typeLabel') }}</label>
      <input
        :id="id"
        ref="input"
        v-model="text"
        type="text"
        class="text-label min-h-target min-w-0 grow-999 basis-44 rounded-control text-ellipsis border-2 border-line-strong bg-surface px-4 text-ink select-text placeholder:text-muted"
        :placeholder="t('play.typePlaceholder')"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="words"
        spellcheck="false"
        enterkeyhint="done"
      />
      <!-- A press on a button would take the focus from the field, and close the keyboard. -->
      <UiButton type="submit" class="grow" @mousedown.prevent>{{ t(right === null ? 'play.answer' : 'play.next') }}</UiButton>
    </div>
    <UiButton v-if="hinted !== null" kind="quiet" :icon="Pointer" @mousedown.prevent @click="emit('answer', countryLabel(hinted))">
      {{ t('play.hintName', { name: countryLabel(hinted) }) }}
    </UiButton>
    <p v-else class="text-body flex min-h-6 items-center gap-2" :class="right === null ? 'text-muted' : 'font-bold'">
      <template v-if="right !== null"
        ><Check :size="20" :stroke-width="3" class="animate-pop text-right" aria-hidden="true" />{{ countryLabel(right) }}</template
      >
      <!-- What was written may be one long word: it breaks anywhere rather than run past the edge. -->
      <span v-else-if="missed !== null" class="min-w-0 wrap-anywhere">{{ t('play.notThat', { text: missed }) }}</span>
    </p>
  </form>
</template>

<script setup lang="ts" generic="T extends string">
import { useId, type Component } from 'vue';
import { vReadable } from '../../readAloud/readable';

/**
 * One of a few short choices, side by side in a track: a setting, the level. Native radio buttons: the arrow keys and screen readers
 * know them. The track is a white piece (on a `tray`, the tray's shade off white, so it still stands out), and the chosen option a
 * select piece on it, raised on its ledge: the track's room under the options is the room over them and at their sides with that ledge
 * added, so the chosen one sits evenly in it, and it doesn't rise under a mouse, which would take from the room over it (`segments`);
 * stacked, the gap between two options holds the ledge too. An option with an `icon` shows it above its word and is a 56 px target, for
 * a child who picks by the picture. Side by side where the track is cramped for its words (`@max-cramped`, styles.css: a large system
 * font), each option is as wide as its word, which breaks rather than push the last option off the screen. `labelHidden` leaves the
 * label to screen readers where the options say enough; `labelledby` names the choice by text already on screen instead, with no label
 * of its own. An option held says its words, and isn't chosen.
 *
 * `pick` is for what is said aloud or to close what holds the choice. Side by side, it is every press and every change, the option
 * already chosen too. `stacked` lays many options out one under another, the chosen one `autofocus` (a `Sheet` that holds them focuses
 * it as it opens, which scrolls it into view), and picks only on a deliberate press: a pointer's, Enter or Space. An arrow key moves
 * the choice and picks nothing, so a keyboard can go down a long list without what holds it closing at every step.
 */
const {
  label = '',
  labelledby,
  options,
  labelHidden = false,
  stacked = false,
} = defineProps<
  {
    options: readonly { readonly value: T; readonly label: string; readonly icon?: Component }[];
    labelHidden?: boolean;
    stacked?: boolean;
  } & ({ label: string; labelledby?: never } | { label?: never; labelledby: string })
>();
const model = defineModel<T>({ required: true });
const emit = defineEmits<{ pick: [value: T] }>();
const name = useId();

function changed(value: T): void {
  if (!stacked) emit('pick', value);
}

/**
 * A press on the option already chosen changes nothing, so it fires no `change`: only its click tells. An arrow key clicks too, with
 * no count of presses (`detail` 0): stacked, only a pointer's press, counted, picks.
 */
function clicked(value: T, event: MouseEvent): void {
  if (stacked ? event.detail > 0 : model.value === value) chosen(value);
}

/** Enter, and Space on the option already chosen, do nothing of their own to a radio button. */
function pressed(value: T, event: KeyboardEvent): void {
  if (!stacked) return;
  event.preventDefault();
  chosen(value);
}

function chosen(value: T): void {
  model.value = value;
  emit('pick', value);
}
</script>

<template>
  <fieldset class="@container w-full" :aria-labelledby="labelledby">
    <legend v-if="!labelledby" class="text-label mb-3 font-bold" :class="{ 'sr-only': labelHidden }">{{ label }}</legend>
    <div
      class="segments piece flex rounded-card p-1.5 pb-[calc(0.375rem+var(--piece-depth))]"
      :class="stacked ? 'flex-col gap-[calc(0.25rem+var(--piece-depth))]' : 'gap-1'"
    >
      <label
        v-for="option in options"
        :key="option.value"
        v-readable="option.label"
        class="text-body flex flex-1 cursor-pointer items-center rounded-control border-2 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
        :class="[
          model === option.value ? 'piece piece-select font-extrabold' : 'border-transparent font-bold text-muted hover:border-line-strong hover:text-ink',
          option.icon ? 'min-h-target flex-col gap-1 py-2 short:flex-row short:gap-2 short:py-1' : 'min-h-12',
          stacked
            ? 'justify-start px-4 text-start'
            : 'justify-center px-2 text-center @max-cramped:min-w-0 @max-cramped:flex-auto @max-cramped:px-0 @max-cramped:wrap-anywhere @max-cramped:hyphens-auto',
        ]"
      >
        <input
          v-model="model"
          type="radio"
          class="sr-only"
          :name="name"
          :value="option.value"
          :autofocus="stacked && model === option.value"
          @change="changed(option.value)"
          @click="clicked(option.value, $event)"
          @keydown.enter="pressed(option.value, $event)"
          @keydown.space="pressed(option.value, $event)"
        />
        <component :is="option.icon" v-if="option.icon" :size="32" aria-hidden="true" class="shrink-0" />
        {{ option.label }}
      </label>
    </div>
  </fieldset>
</template>

import type { Line } from '@flags/app';
import type { Directive } from 'vue';
import { forTheEar } from '../wording';

/** What a control says when it is asked to read itself aloud: lines to word, or words that are on it. */
export type Reading = readonly Line[] | string;

/** What each control with `v-readable` says; null for one that says the words on it. */
const readings = new WeakMap<Element, Reading | null>();
const gone = new Set<(control: HTMLElement) => void>();

/**
 * A control with words on it, which the player can have read aloud without pressing it (`useReadAloud`, which listens once for the whole
 * app and decides when). `v-readable` alone says the words on the control; its value says more, or the words as the ear takes them. Never on
 * a control whose words are kept from the player: a flag to choose, a country on the map.
 */
export const vReadable: Directive<HTMLElement, Reading | undefined> = {
  mounted(control, { value }) {
    readings.set(control, value ?? null);
    // For styles.css: a long press on it opens nothing of the device's.
    control.dataset.readable = '';
  },
  updated(control, { value }) {
    readings.set(control, value ?? null);
  },
  beforeUnmount(control) {
    readings.delete(control);
    for (const tell of gone) tell(control);
  },
};

/** The control at `place`, or round it, that can be read aloud now; none for one that doesn't respond to a press either. */
export function readableAt(place: EventTarget | null): HTMLElement | null {
  const control = place instanceof Element ? place.closest<HTMLElement>('[data-readable]') : null;
  return control === null || control.matches(':disabled') ? null : control;
}

/** What the control says now. */
export const readingOf = (control: HTMLElement): Reading => readings.get(control) ?? forTheEar(control.textContent).replaceAll(/\s+/g, ' ').trim();

/** Calls `tell` as a control leaves the page. Answers what ends it. */
export function whenGone(tell: (control: HTMLElement) => void): () => void {
  gone.add(tell);
  return () => void gone.delete(tell);
}

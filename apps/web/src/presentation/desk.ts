import { onScopeDispose, shallowRef, type Ref } from 'vue';

/**
 * Room to fill: wider than a phone held upright and taller than one held sideways, so a tablet either way and a desk. The `roomy` variant
 * in styles.css is the same query, for what CSS lays out; this is for a screen laid out in script.
 */
export const ROOMY = '(min-width: 36rem) and (min-height: 40rem)';

/** A phone wide enough for three big cards to a row: held sideways, or a small tablet upright that isn't `ROOMY`. */
export const THREE_TO_A_ROW = '(min-width: 40rem)';

/** A phone held sideways: the `short` variant in styles.css. */
export const SIDEWAYS = '(max-height: 30rem) and (min-width: 36rem)';

/** Whether the window matches `query`, as it changes. */
export function useMedia(query: string): Readonly<Ref<boolean>> {
  const list = window.matchMedia(query);
  const matches = shallowRef(list.matches);
  const change = (event: MediaQueryListEvent): void => {
    matches.value = event.matches;
  };
  list.addEventListener('change', change);
  onScopeDispose(() => list.removeEventListener('change', change));
  return matches;
}

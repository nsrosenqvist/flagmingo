import { computed, onMounted, onScopeDispose, shallowRef, watch, type CSSProperties, type Ref, type ShallowRef } from 'vue';

/** What a bar may come to hold: its words as they are shown, and whether a flag stands beside them. */
export interface BarLine {
  readonly shown: string;
  readonly hasFlag: boolean;
}

/**
 * Keeps a question bar as high as the highest of `lines` makes it, so that the map under it stands still all through a game. Measured on
 * a copy of the bar, by the browser that lays it out, at each width it gets. The lines name countries that are answers: the copy is in the
 * page only while this measures, before anything is drawn or anyone could look.
 * `flagPlace`: the classes of the flag's place, in a bar that has one.
 */
export function useSteadyHeight(
  bar: Readonly<ShallowRef<HTMLElement | null>>,
  lines: () => readonly BarLine[],
  flagPlace: string | null = null,
): Readonly<Ref<CSSProperties>> {
  const height = shallowRef(0);
  const measure = (): void => {
    if (bar.value !== null) height.value = highest(bar.value, lines(), flagPlace);
  };
  // As wide as the window lets it be: no observer of the bar itself, which would meet the height it has just been given.
  window.addEventListener('resize', measure);
  onScopeDispose(() => window.removeEventListener('resize', measure));
  onMounted(() => {
    measure();
    void document.fonts?.ready.then(measure);
  });
  watch(lines, measure, { flush: 'post' });
  return computed(() => (height.value > 0 ? { minHeight: `${height.value}px` } : {}));
}

function highest(bar: HTMLElement, lines: readonly BarLine[], flagPlace: string | null): number {
  if (lines.length === 0) return 0;
  const { width } = bar.getBoundingClientRect();
  const copy = bar.cloneNode(true) as HTMLElement;
  copy.inert = true;
  Object.assign(copy.style, { position: 'absolute', visibility: 'hidden', width: `${width}px`, minHeight: '' });
  copy.querySelector('[data-flag]')?.remove();
  const flag = document.createElement('span');
  flag.className = flagPlace ?? '';
  const words = copy.querySelector('[data-question]')!;
  bar.after(copy);
  const heights = lines.map(({ shown, hasFlag }) => {
    words.textContent = shown;
    if (hasFlag && flagPlace !== null) copy.append(flag);
    else flag.remove();
    return copy.getBoundingClientRect().height;
  });
  copy.remove();
  return Math.max(0, ...heights);
}

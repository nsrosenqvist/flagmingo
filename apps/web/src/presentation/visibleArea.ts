import { onScopeDispose, shallowRef, type CSSProperties, type Ref } from 'vue';

/**
 * Where a screen has to be to stay in sight above the keyboard. iOS lays the keyboard over the page and scrolls the page under it;
 * elsewhere the page itself gets shorter (`interactive-widget` in index.html), and this is null.
 */
export function useVisibleArea(): Readonly<Ref<CSSProperties | null>> {
  const style = shallowRef<CSSProperties | null>(null);
  const viewport = window.visualViewport;
  if (!viewport) return style;
  const fit = (): void => {
    const isCovered = viewport.scale === 1 && viewport.height < window.innerHeight - 1;
    style.value = isCovered ? { height: `${viewport.height}px`, transform: `translateY(${viewport.offsetTop}px)` } : null;
  };
  const events = ['resize', 'scroll'] as const;
  for (const event of events) viewport.addEventListener(event, fit);
  onScopeDispose(() => {
    for (const event of events) viewport.removeEventListener(event, fit);
  });
  return style;
}

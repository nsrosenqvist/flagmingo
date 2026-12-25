import { afterEach, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useVisibleArea } from '../src/presentation/visibleArea';

afterEach(() => vi.unstubAllGlobals());

it('is the part of the page above a keyboard that lies over it', () => {
  const viewport = Object.assign(new EventTarget(), { scale: 1, height: window.innerHeight, offsetTop: 0 });
  vi.stubGlobal('visualViewport', viewport);
  const scope = effectScope();
  const area = scope.run(useVisibleArea)!;
  const becomes = (change: object) => {
    Object.assign(viewport, change).dispatchEvent(new Event('resize'));
    return area.value;
  };
  expect(becomes({})).toBeNull();
  expect(becomes({ height: 300, offsetTop: 120 })).toEqual({ height: '300px', transform: 'translateY(120px)' });
  // Zoomed in by hand: the player looks at a part of the page.
  expect(becomes({ scale: 2 })).toBeNull();
  scope.stop();
  expect(becomes({ scale: 1 })).toBeNull();
});

it('is the whole page where the browser can’t tell', () => {
  vi.stubGlobal('visualViewport', null);
  expect(effectScope().run(useVisibleArea)!.value).toBeNull();
});

import { watch } from 'vue';
import { useServices } from '../../services';

/**
 * Keeps flags that will be shown, or shown again, loaded while the screen is up, so that each is drawn in the first frame it is on the
 * page. The browser lets go of a picture soon after it has left the page, and the next `<img>` of it is an empty box until the file is
 * read once more: the app's own server tells it to ask again each time. The pictures are only held here: nothing in the page tells of a
 * flag that is still hidden.
 */
export function useReadyFlags(codes: () => readonly string[]): void {
  const { flagUrl } = useServices().catalog;
  const held = new Map<string, HTMLImageElement>();
  watch(
    codes,
    (now) => {
      for (const code of now) {
        if (held.has(code)) continue;
        const image = new Image();
        image.src = flagUrl(code);
        held.set(code, image);
      }
    },
    { immediate: true },
  );
}

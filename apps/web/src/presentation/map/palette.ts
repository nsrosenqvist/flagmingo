/** The map's colors, from the `--map-*` tokens in styles.css: MapLibre paints a canvas and can't read CSS itself. */
const ROLES = ['sea', 'scenery', 'open', 'lit', 'lit-line', 'found', 'wrong', 'border', 'strong'] as const;
export type Palette = Readonly<Record<(typeof ROLES)[number], string>>;

export function readPalette(element: Element = document.documentElement): Palette {
  const styles = getComputedStyle(element);
  return Object.fromEntries(ROLES.map((role) => [role, styles.getPropertyValue(`--map-${role}`).trim() || 'gray'])) as Palette;
}

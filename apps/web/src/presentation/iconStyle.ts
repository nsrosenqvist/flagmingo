import { setLucideProps } from '@lucide/vue';

/** Lucide's icons drawn a little heavier than their own 2, to sit with Inter at its heaviest (docs/ui.md). A root component calls it. */
export const useIconStyle = (): void => setLucideProps({ strokeWidth: 2.5 });

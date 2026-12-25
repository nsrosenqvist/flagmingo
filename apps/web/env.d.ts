/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

interface ImportMetaEnv {
  /** `true` in the e2e build only: what a test does through `window`, below. */
  readonly VITE_TEST_HOOKS?: string;
}

interface Window {
  /** Where a country on the map is. */
  flagsMap?: { positionOf(code: string): { x: number; y: number } };
  /** Set by the test before the app starts: the same round every time. */
  flagsSeed?: number;
}

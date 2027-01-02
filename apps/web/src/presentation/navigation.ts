import { hasChoices, MODES, type ModeId } from '@flags/domain';
import { inject, readonly, ref, type InjectionKey, type Ref } from 'vue';

/** The screens. The address holds which one is open (`#/play/map-find/nordics`), so a reload stays there. */
export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'regions'; readonly mode: ModeId }
  | { readonly name: 'play'; readonly mode: ModeId; readonly region: string }
  | { readonly name: 'settings' }
  | { readonly name: 'sources' };

const modeOf = (text: string | undefined): ModeId | undefined => MODES.find((mode) => mode === text);

/** The screen an address opens; home for one that names none. */
export function parseRoute(hash: string): Route {
  const [name, first, second] = hash.replace(/^#?\/?/, '').split('/');
  const mode = modeOf(first);
  if (name === 'settings') return { name };
  if (name === 'sources') return { name };
  if (name === 'regions' && mode !== undefined) return { name, mode };
  if (name === 'play' && mode !== undefined && second !== undefined && second !== '') return { name, mode, region: second };
  return { name: 'home' };
}

export function hashOf(route: Route): string {
  if (route.name === 'home') return '#/';
  if (route.name === 'regions') return `#/regions/${route.mode}`;
  if (route.name === 'play') return `#/play/${route.mode}/${route.region}`;
  return `#/${route.name}`;
}

export interface Navigation {
  readonly route: Readonly<Ref<Route>>;
  go(route: Route): void;
  /** Closes what opened last: a sheet, else the screen. */
  back(): void;
  /** The address as the screen shown has it, where it named another: nothing is opened, and Back goes where it did. */
  correct(route: Route): void;
  /** `back`, unless nothing is left to close: false at home, where Back leaves the app. */
  backUnlessHome(): boolean;
  /** Home, with nothing behind it: Back from there leaves the app. */
  home(): void;
  /** Something opened over the screen: Back calls `close`. Returns what to call when it goes away by itself. */
  openLayer(close: () => void): () => void;
}

/** Where Back goes from a screen with nothing under it, opened straight by its address: from a game to its page, if it has one, else home. */
const parentOf = (route: Route): Route => (route.name === 'play' && hasChoices(route.mode) ? { name: 'regions', mode: route.mode } : { name: 'home' });

/** The parts of the window it needs. */
export interface NavigationWindow {
  readonly location: { readonly hash: string };
  readonly history: Pick<History, 'state' | 'pushState' | 'replaceState' | 'back' | 'go'>;
  addEventListener(type: 'popstate', listener: () => void): void;
}

/**
 * Screens and sheets on the browser's own history, so the device's Back, the browser's and the button on the screen are one thing.
 * Each entry knows how many of ours are under it: at the bottom (a link opened straight into a screen) Back goes to `parentOf` instead.
 */
export function createNavigation(win: NavigationWindow = window): Navigation {
  const route = ref<Route>(parseRoute(win.location.hash));
  const layers: (() => void)[] = [];
  const depth = (): number => (win.history.state as { depth?: number } | null)?.depth ?? 0;

  let isGoingHome = false;

  /** In the place of the entry shown, as deep as it is. */
  const show = (next: Route): void => {
    win.history.replaceState({ depth: depth() }, '', hashOf(next));
    route.value = next;
  };
  const showHome = (): void => show({ name: 'home' });

  win.addEventListener('popstate', () => {
    layers.pop()?.();
    // The first entry may be another screen, opened by its address.
    if (isGoingHome) {
      isGoingHome = false;
      return showHome();
    }
    route.value = parseRoute(win.location.hash);
  });

  const back = (): void => {
    if (depth() > 0) return win.history.back();
    show(parentOf(route.value));
  };

  return {
    route: readonly(route),
    go(next) {
      // A screen opened from a sheet takes the sheet's place: Back goes to where the sheet was opened.
      if (layers.length > 0) win.history.replaceState({ depth: depth() }, '', hashOf(next));
      else win.history.pushState({ depth: depth() + 1 }, '', hashOf(next));
      layers.length = 0;
      route.value = next;
    },
    back,
    correct: show,
    backUnlessHome() {
      if (depth() === 0 && route.value.name === 'home') return false;
      back();
      return true;
    },
    home() {
      if (depth() === 0) return showHome();
      isGoingHome = true;
      win.history.go(-depth());
    },
    openLayer(close) {
      win.history.pushState({ depth: depth() + 1 }, '');
      layers.push(close);
      return () => {
        const at = layers.indexOf(close);
        if (at === -1) return;
        layers.splice(at, 1);
        win.history.back();
      };
    },
  };
}

export const NAVIGATION: InjectionKey<Navigation> = Symbol('navigation');

export function useNavigation(): Navigation {
  const navigation = inject(NAVIGATION);
  if (navigation === undefined) throw new Error('No navigation provided');
  return navigation;
}

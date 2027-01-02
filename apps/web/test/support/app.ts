import { Aloud, type Sound, type SoundPlayer, type Timer } from '@flags/app';
import type { Locale } from '@flags/countries';
import { MODES, type Level, type ModeId } from '@flags/domain';
import { mount, type ComponentMountingOptions, type DOMWrapper, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { vi } from 'vitest';
import { nextTick, type Component } from 'vue';
import { packagedCatalog } from '../../src/infrastructure/countries/packagedCatalog';
import type { AppUpdates } from '../../src/presentation/appUpdate';
import { GAME_DATA, type GameData } from '../../src/presentation/gameData';
import { setLocale } from '../../src/presentation/i18n';
import { createNavigation, NAVIGATION, type Navigation, type NavigationWindow } from '../../src/presentation/navigation';
import { SERVICES, type DeviceSpeaker, type Page, type ScreenCatalog } from '../../src/presentation/services';

/** A browser's history for one page: happy-dom's doesn't go back. */
export class FakeWindow implements NavigationWindow {
  private readonly entries: { state: unknown; hash: string }[];
  private at = 0;
  private readonly listeners: (() => void)[] = [];

  public constructor(hash = '') {
    this.entries = [{ state: null, hash }];
  }

  public get location(): { hash: string } {
    return { hash: this.entries[this.at]!.hash };
  }

  public get history(): NavigationWindow['history'] {
    const { entries } = this;
    return {
      state: entries[this.at]!.state,
      pushState: (state, _title, url) => {
        entries.splice(this.at + 1, Infinity, { state, hash: url === undefined || url === null ? this.location.hash : String(url) });
        this.at++;
      },
      replaceState: (state, _title, url) => {
        entries[this.at] = { state, hash: url === undefined || url === null ? this.location.hash : String(url) };
      },
      back: () => this.back(),
      go: (delta = 0) => this.move(delta),
    };
  }

  public addEventListener(_type: 'popstate', listener: () => void): void {
    this.listeners.push(listener);
  }

  /** The device's Back. */
  public back(): void {
    this.move(-1);
  }

  private move(delta: number): void {
    if (this.at + delta < 0) return;
    this.at += delta;
    for (const listener of this.listeners) listener();
  }
}

/** A device's voice that writes down what it was asked to say. */
export class FakeSpeaker implements DeviceSpeaker {
  public readonly said: string[] = [];
  public stops = 0;
  public voices: Partial<Record<Locale, boolean | null>> = { 'en-US': true, sv: true };
  private waiting = false;
  private readonly listeners = new Set<() => void>();

  /** The language's voice is one that needs the network. */
  public online = false;
  public readonly letSpeak = vi.fn();
  private onOver: (() => void) | undefined;

  public speak(text: string, _locale: Locale, onOver?: () => void): void {
    this.said.push(text);
    this.onOver = onOver;
  }

  /** The last line is said to its end: here a line never ends by itself. */
  public ends(): void {
    this.onOver?.();
  }

  public stop(): void {
    this.stops++;
  }

  public hasVoice(locale: Locale): boolean | null {
    return this.voices[locale] ?? null;
  }

  public hasOwnVoice(locale: Locale): boolean | null {
    const has = this.hasVoice(locale);
    return has === null ? null : has && !this.online;
  }

  public onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public waitsForTap(): boolean {
    return this.waiting;
  }

  public voicesArrive(voices: FakeSpeaker['voices']): void {
    this.voices = voices;
    for (const listener of this.listeners) listener();
  }

  /** A line starts waiting for the player's first tap (a browser's page opened by its address), or stops. */
  public waitForTap(waiting: boolean): void {
    this.waiting = waiting;
    for (const listener of this.listeners) listener();
  }
}

/** The game's sounds, written down as they are played. Words that follow one are said at once, unless `tailMs` says to wait. */
export class FakeSounds implements SoundPlayer {
  public readonly played: Sound[] = [];
  public tailMs = 0;
  /** The one not cut yet: here a sound never ends by itself. */
  public playing: Sound | null = null;

  public play(sound: Sound): number {
    this.played.push(sound);
    this.playing = sound;
    return this.tailMs;
  }

  public stop(): void {
    this.playing = null;
  }
}

/** Time that passes when the test says so. */
export class FakeTimer implements Timer {
  private now = 0;
  private waiting: { readonly at: number; readonly run: () => void; cancelled: boolean }[] = [];

  public after(milliseconds: number, run: () => void): () => void {
    const entry = { at: this.now + milliseconds, run, cancelled: false };
    this.waiting.push(entry);
    return () => {
      entry.cancelled = true;
      this.waiting = this.waiting.filter((other) => other !== entry);
    };
  }

  public get isIdle(): boolean {
    return this.waiting.length === 0;
  }

  public async pass(milliseconds: number): Promise<void> {
    this.now += milliseconds;
    // In the order they come due, as a real clock's; one that an earlier one cancels doesn't run.
    const due = this.waiting.filter(({ at }) => at <= this.now).sort((one, other) => one.at - other.at);
    this.waiting = this.waiting.filter((entry) => !due.includes(entry));
    for (const entry of due) if (!entry.cancelled) entry.run();
    await nextTick();
  }
}

/** Newer versions of the app, that come when the test says so. */
export class FakeUpdates implements AppUpdates {
  public readonly apply = vi.fn();
  public readonly check = vi.fn();
  private listener: ((atStart: boolean) => void) | undefined;

  public onReady(listener: (atStart: boolean) => void): void {
    this.listener = listener;
  }

  /** A newer version is ready: `atStart` when it was already waiting as the page loaded. */
  public arrives(atStart: boolean): void {
    this.listener?.(atStart);
  }
}

/** The page the game runs in, which loads again only while the site answers. */
export class FakePage implements Page {
  public reachable = true;
  public reloads = 0;

  public async reloadIfReachable(): Promise<boolean> {
    if (this.reachable) this.reloads++;
    return this.reachable;
  }
}

/** Settings kept with every game last played at a level, for a visit that opens any of them there. A game without the level opens at its easiest. */
export const everyGameAt = (level: Level) => ({ levels: Object.fromEntries(MODES.map((mode) => [mode, level])) as Record<ModeId, Level> });

export interface Device {
  readonly window: FakeWindow;
  readonly navigation: Navigation;
  readonly speaker: FakeSpeaker;
  readonly sounds: FakeSounds;
  readonly timer: FakeTimer;
  readonly updates: FakeUpdates;
  readonly page: FakePage;
  readonly kept: Map<string, string>;
  readonly plugins: NonNullable<ComponentMountingOptions<unknown>['global']>;
}

/**
 * The app around a component: a device with its own history, storage and voice, set to Sweden in English. `kept` is what an earlier
 * visit stored.
 */
export function device({
  hash = '',
  kept = {},
  region = 'SE',
  languages = ['en-US'],
  catalog = {},
}: {
  hash?: string;
  kept?: Readonly<Record<string, unknown>>;
  /** The country the device is set to. */
  region?: string | null;
  /** The languages the device is set to, its first choice first. */
  languages?: readonly string[];
  /** What the screens' catalog answers in place of the real one's: shapes that don't come. */
  catalog?: Partial<ScreenCatalog>;
} = {}): Device {
  setLocale('en-US', packagedCatalog);
  const window = new FakeWindow(hash);
  const navigation = createNavigation(window);
  const speaker = new FakeSpeaker();
  const timer = new FakeTimer();
  const sounds = new FakeSounds();
  const updates = new FakeUpdates();
  const aloud = new Aloud({ speaker, sounds, timer });
  const page = new FakePage();
  const stored = new Map(Object.entries(kept).map(([key, value]) => [key, JSON.stringify(value)]));
  const storage = { read: (key: string) => stored.get(key) ?? null, write: (key: string, value: string) => void stored.set(key, value) };
  return {
    window,
    navigation,
    speaker,
    sounds,
    timer,
    updates,
    page,
    kept: stored,
    plugins: {
      plugins: [createPinia()],
      provide: {
        [SERVICES as symbol]: {
          catalog: { ...packagedCatalog, ...catalog },
          voices: speaker,
          aloud,
          storage,
          timer,
          random: () => 0,
          deviceLanguages: languages,
          deviceRegion: region,
          updates,
          page,
        },
        [GAME_DATA as symbol]: { games: packagedCatalog, settings: packagedCatalog, names: packagedCatalog } satisfies GameData,
        [NAVIGATION as symbol]: navigation,
      },
    },
  };
}

/** Mounts a component in the app; its props and slots as Vue Test Utils takes them. */
export function mountInApp(
  component: Component,
  options: { props?: object; slots?: object; on?: Device; attach?: boolean } = {},
): VueWrapper & { device: Device } {
  const on = options.on ?? device();
  const wrapper = mount(component, {
    props: options.props as never,
    slots: options.slots as never,
    global: on.plugins,
    ...(options.attach ? { attachTo: document.body } : {}),
  });
  return Object.assign(wrapper as unknown as VueWrapper, { device: on });
}

/**
 * What a browser does when a radio button is pressed (`presses` 1: a finger or a mouse) or reached by an arrow key (`presses` 0):
 * it checks it, clicks it with that count, and tells of a change if it wasn't checked. happy-dom's click alone checks nothing.
 */
export async function chooseRadio(input: Pick<DOMWrapper<Element>, 'element' | 'trigger'>, presses: 0 | 1 = 1): Promise<void> {
  const radio = input.element as HTMLInputElement;
  const was = radio.checked;
  radio.checked = true;
  await input.trigger('click', { detail: presses });
  if (!was) await input.trigger('change');
}

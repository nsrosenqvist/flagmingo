// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { BrowserPage, type PageWindow } from '../../src/infrastructure/browserPage';
import { reloadOnceForMissingChunks, type ChunkStorage } from '../../src/infrastructure/missingChunks';
import { FakeTimer } from '../support/app';

const OLD = 'https://flags.test/assets/index-old.js';
const NEW = 'https://flags.test/assets/index-new.js';
const pageOf = (entry: string): string => `<!doctype html><script type="module" crossorigin src="${new URL(entry).pathname}"></script>`;

/** A tab on a site: its session storage outlives a reload, its listeners don't. */
class FakeTab {
  public readonly stored = new Map<string, string>();
  public readonly storage: ChunkStorage = {
    getItem: (key) => this.stored.get(key) ?? null,
    setItem: (key, value) => void this.stored.set(key, value),
  };
  public reloads = 0;
  /** What the site serves at the page's address now; `null`: it can't be reached. */
  public served: string | null = pageOf(NEW);
  /** Whether the site answers with an error. */
  public broken = false;
  public readonly asked: Array<{ url: string; cache: string }> = [];
  private listeners: Array<() => Promise<void>> = [];

  /** The page as it comes up, built as `build`. */
  public load(build: string, storage: () => ChunkStorage = () => this.storage): void {
    this.listeners = [];
    const window: PageWindow = {
      fetch: async (url, { cache }) => {
        this.asked.push({ url, cache });
        if (this.served === null) throw new TypeError('Failed to fetch');
        const served = this.served;
        return { ok: !this.broken, text: async () => served };
      },
      location: { href: 'https://flags.test/#/play/map-find/nordics', reload: () => void this.reloads++ },
    };
    reloadOnceForMissingChunks(
      { addEventListener: (_type, listener) => void this.listeners.push(listener) },
      new BrowserPage(window, new FakeTimer()),
      storage,
      build,
    );
  }

  /** Vite couldn't load a chunk. */
  public async missChunk(): Promise<void> {
    await Promise.all(this.listeners.map((listener) => listener()));
  }
}

describe('a chunk that is missing', () => {
  it('loads the page again, once, where the site serves another build', async () => {
    const tab = new FakeTab();
    tab.load(OLD);
    await tab.missChunk();
    expect(tab.reloads).toBe(1);
    expect(tab.asked).toEqual([{ url: 'https://flags.test/#/play/map-find/nordics', cache: 'no-store' }]);

    await tab.missChunk();
    expect(tab.reloads).toBe(1);
  });

  it('lets the error through where the page that came back is the same build and still misses it', async () => {
    const tab = new FakeTab();
    tab.load(OLD);
    await tab.missChunk();
    tab.load(OLD);
    await tab.missChunk();
    expect(tab.reloads).toBe(1);
  });

  it('loads the page again for each new release, but at most twice a tab, so two builds served by turns can’t keep it loading', async () => {
    const tab = new FakeTab();
    tab.load(OLD);
    await tab.missChunk();
    tab.load(NEW);
    tab.served = pageOf('https://flags.test/assets/index-newer.js');
    await tab.missChunk();
    expect(tab.reloads).toBe(2);

    tab.load(OLD);
    tab.served = pageOf(NEW);
    await tab.missChunk();
    expect(tab.reloads).toBe(2);
  });

  it('lets the error through where the tab keeps something it can’t read', async () => {
    const tab = new FakeTab();
    tab.stored.set('flags.reloadedFor', '{');
    tab.load(OLD);
    await tab.missChunk();
    expect(tab.reloads).toBe(0);
  });

  it('keeps the page where the site still serves this build: the chunk failed for another reason', async () => {
    const tab = new FakeTab();
    tab.served = pageOf(OLD);
    tab.load(OLD);
    await tab.missChunk();
    expect(tab.reloads).toBe(0);
    expect(tab.stored.size).toBe(0);
  });

  it('keeps the page where the site can’t be reached, rather than show the browser’s error page', async () => {
    const tab = new FakeTab();
    tab.served = null;
    tab.load(OLD);
    await tab.missChunk();
    expect(tab.reloads).toBe(0);
  });

  it('keeps the page where the site answers with an error', async () => {
    const tab = new FakeTab();
    tab.broken = true;
    tab.load(OLD);
    await tab.missChunk();
    expect(tab.reloads).toBe(0);
  });

  it('never loads the page again where the tab keeps nothing', async () => {
    const tab = new FakeTab();
    tab.load(OLD, () => {
      throw new DOMException('Storage is off', 'SecurityError');
    });
    await tab.missChunk();
    expect(tab.reloads).toBe(0);
  });

  it('never loads the page again where the tab can read but not write', async () => {
    const tab = new FakeTab();
    tab.storage.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
    tab.load(OLD);
    await tab.missChunk();
    expect(tab.reloads).toBe(0);
  });
});

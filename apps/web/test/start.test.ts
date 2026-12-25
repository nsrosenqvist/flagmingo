import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent, h, onMounted } from 'vue';
import { startApp } from '../src/presentation/start';

describe('starting the app', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });
  const Drawn = defineComponent({ render: () => h('p', 'Home') });
  const notStarted = () => createApp(defineComponent({ render: () => h('p', 'Not started') }));
  const shown = (): string | null | undefined => document.getElementById('app')?.textContent;

  it('mounts the app it makes', async () => {
    let made = false;
    await startApp(
      async () => {
        await Promise.resolve();
        made = true;
        return createApp(Drawn);
      },
      notStarted,
      document,
    );
    expect(made).toBe(true);
    expect(document.getElementById('app')?.textContent).toBe('Home');
  });

  it('shows that it failed when making the app fails, and lets the error go on', async () => {
    const failure = new Error('no language');
    await expect(startApp(() => Promise.reject(failure), notStarted, document)).rejects.toBe(failure);
    expect(shown()).toBe('Not started');
  });

  // Vue catches an error in a component's setup or first render: a production build only logs it, and mount returns. The start must
  // see it all the same, so it listens as Vue reports it, which a development build does the same way once a handler is set.
  it.each([
    [
      'setup',
      defineComponent({
        setup: () => {
          throw new Error('no settings');
        },
      }),
    ],
    [
      'first render',
      defineComponent({
        render: () => {
          throw new Error('no settings');
        },
      }),
    ],
    [
      'mounted hook',
      defineComponent({
        setup: () => {
          onMounted(() => {
            throw new Error('no settings');
          });
          return () => null;
        },
      }),
    ],
  ])('is a failed start when a component’s %s fails, though mount returns', async (_, Failing) => {
    const app = createApp(defineComponent({ render: () => h(Failing) }));
    const mount = vi.spyOn(app, 'mount');
    await expect(startApp(() => app, notStarted, document)).rejects.toThrow('no settings');
    expect(mount).toHaveReturned();
    expect(shown()).toBe('Not started');
  });

  it('keeps a screen that was drawn, though a part of it failed', async () => {
    const Part = defineComponent({
      setup: () => {
        throw new Error('no voice');
      },
    });
    const app = createApp(defineComponent({ render: () => h('main', ['Home', h(Part)]) }));
    await expect(startApp(() => app, notStarted, document)).rejects.toThrow('no voice');
    expect(shown()).toBe('Home');
  });

  it('gives the app back its own error handler once mounted, and lets it hear the start’s errors too', async () => {
    const own = vi.fn();
    const app = createApp(
      defineComponent({
        setup: () => {
          throw new Error('no voice');
        },
      }),
    );
    app.config.errorHandler = own;
    await expect(startApp(() => app, notStarted, document)).rejects.toThrow('no voice');
    expect(own).toHaveBeenCalledWith(expect.objectContaining({ message: 'no voice' }), expect.anything(), expect.any(String));
    expect(app.config.errorHandler).toBe(own);
    const quiet = createApp(Drawn);
    document.body.innerHTML = '<div id="app"></div>';
    await startApp(() => quiet, notStarted, document);
    expect(quiet.config.errorHandler).toBeUndefined();
  });

  it('shows that it failed, and tells the start’s own error, though taking the app down fails too', async () => {
    const told = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = createApp(
      defineComponent({
        setup: () => {
          throw new Error('no settings');
        },
      }),
    );
    vi.spyOn(app, 'unmount').mockImplementation(() => {
      throw new Error('no end');
    });
    await expect(startApp(() => app, notStarted, document)).rejects.toThrow('no settings');
    expect(shown()).toBe('Not started');
    expect(told).toHaveBeenCalledWith(expect.objectContaining({ message: 'no end' }));
    told.mockRestore();
  });

  it('tells the start’s own error, though the screen for it fails too', async () => {
    const told = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = () => {
      throw new Error('no screen');
    };
    await expect(startApp(() => Promise.reject(new Error('no language')), broken, document)).rejects.toThrow('no language');
    expect(told).toHaveBeenCalledWith(expect.objectContaining({ message: 'no screen' }));
    told.mockRestore();
  });
});

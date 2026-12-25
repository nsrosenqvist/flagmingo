import type { App } from 'vue';

/**
 * The one owner of the app's start: `create` makes it, with everything it needs (its language fetched, the device's services, the
 * player's settings), and it is mounted into `#app`. Until then the page shows its own color alone (index.html draws nothing of its own,
 * and Android's splash goes at the first frame).
 *
 * A start that fails with nothing drawn shows `failed` in the app's place; one that failed only in part keeps the screen it drew. Either
 * way the returned promise rejects with the start's error; unhandled, it goes on to the console. An error Vue catches while mounting (a
 * component's setup, a first render) is a failed start too: in a production build Vue only logs it, and mount returns as if all were
 * well, so the start listens with `app.config.errorHandler` while it mounts, and gives the app back its own handler afterwards
 * (docs/features/app-shell.md).
 */
export async function startApp(create: () => App | Promise<App>, failed: () => App, page: Pick<Document, 'getElementById'>): Promise<void> {
  let app: App | undefined;
  try {
    app = await create();
    mountOrThrow(app);
  } catch (error) {
    // What Vue leaves where a component failed is a comment, not an element.
    if (!page.getElementById('app')?.childElementCount) {
      attempt(() => app?.unmount());
      attempt(() => failed().mount('#app'));
    }
    throw error;
  }
}

/** Mounts the app, and throws the first error Vue caught while it did. */
function mountOrThrow(app: App): void {
  const own = app.config.errorHandler;
  const failures: unknown[] = [];
  app.config.errorHandler = (error, instance, info) => {
    // The first is the start's own error; any after it go to the console as Vue's would.
    if (own) own(error, instance, info);
    else if (failures.length > 0) console.error(error);
    failures.push(error);
  };
  try {
    app.mount('#app');
  } finally {
    app.config.errorHandler = own;
  }
  if (failures.length > 0) throw failures[0];
}

/** Runs a step of the rescue. An error of its own goes to the console, so that the start's stays the one told. */
function attempt(step: () => unknown): void {
  try {
    step();
  } catch (error) {
    console.error(error);
  }
}

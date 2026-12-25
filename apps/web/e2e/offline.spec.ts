import { expect, test } from '@playwright/test';
import { asked, open, question, tapCountry, yes } from './support/game.ts';

// The dev server has no service worker: only the build does (src/infrastructure/offline).
test.skip(!process.env['E2E_PREVIEW'], 'needs the build (E2E_PREVIEW=1)');
test.use({ serviceWorkers: 'allow' });

test('the game starts and plays a map round with no network, once its service worker holds the build', async ({ page, context }) => {
  await page.goto('/');
  // The worker takes the page over once its install has the whole build.
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        if (navigator.serviceWorker.controller !== null) return done();
        navigator.serviceWorker.addEventListener('controllerchange', () => done(), { once: true });
      }),
  );

  // The context's routes see the worker's own requests as well as the page's: any request that leaves the browser now fails, and is listed,
  // so a file the copy lacks fails the round even where the worker would ask the site for it.
  const reachedNetwork: string[] = [];
  await context.route('**', (route) => {
    reachedNetwork.push(route.request().url());
    return route.abort('internetdisconnected');
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Easy' })).toBeVisible();

  await open(page, 'Easy', 'Find on the map', 'The Nordics');
  const code = await asked(page);
  await tapCountry(page, code);
  await expect(question(page)).toContainText(yes(code));
  expect(reachedNetwork).toEqual([]);
});

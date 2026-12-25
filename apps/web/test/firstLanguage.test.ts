import type { Locale } from '@flags/countries';
import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import { packagedCatalog } from '../src/infrastructure/countries/packagedCatalog';
import NotStarted from '../src/presentation/screens/NotStarted.vue';
import { FakePage } from './support/app';

/** Starts in Swedish, on a fresh page, while the names of `gone` can't be fetched. */
async function startWithout(...gone: Locale[]) {
  vi.resetModules();
  const { loadFirstLanguage } = await import('../src/presentation/firstLanguage');
  const { i18n } = await import('../src/presentation/i18n');
  const here = new Set<Locale>();
  const loadNames = async (locale: Locale): Promise<void> => {
    if (gone.includes(locale)) throw new Error('offline');
    here.add(locale);
  };
  await loadFirstLanguage('sv', 'en-US', { ...packagedCatalog, hasNames: (locale) => here.has(locale), loadNames });
  return { names: [...here], words: i18n.global.availableLocales };
}

it('starts in the player’s language, and fetches no other', async () => {
  expect(await startWithout()).toEqual({ names: ['sv'], words: ['en-US', 'sv'] });
});

it('starts in English where the player’s can’t be fetched', async () => {
  expect(await startWithout('sv')).toEqual({ names: ['en-US'], words: ['en-US'] });
});

it('doesn’t start where no language’s names came: a game would name countries it has no names for', async () => {
  await expect(startWithout('sv', 'en-US')).rejects.toThrow('offline');
});

it('says that it couldn’t start, and loads the page again at a press, once the site answers', async () => {
  const asked: ((answers: boolean) => void)[] = [];
  const page = new FakePage();
  vi.spyOn(page, 'reloadIfReachable').mockImplementation(() => new Promise((resolve) => asked.push(resolve)));
  const screen = mount(NotStarted, { props: { page }, attachTo: document.body });
  const alert = () => screen.get('[role="alert"]');
  const first = alert().element;
  expect(alert().text()).toBe('Couldn’t start the game.');
  const again = screen.get('button');
  again.element.focus();
  await again.trigger('click');
  expect(again.attributes('aria-disabled')).toBe('true');
  expect(screen.get('[role="status"]').text()).toBe('The game is loading');
  await again.trigger('click');
  expect(asked).toHaveLength(1);
  // The site doesn't answer: the alert comes anew, for a screen reader to read again, and the button is there for another try.
  asked[0]!(false);
  await flushPromises();
  expect(screen.find('[role="status"]').exists()).toBe(false);
  expect(alert().element).not.toBe(first);
  expect(again.attributes('aria-disabled')).toBeUndefined();
  expect(document.activeElement).toBe(again.element);
  // It answers, and the page is on its way: nothing more to press.
  await again.trigger('click');
  asked[1]!(true);
  await flushPromises();
  expect(again.attributes('aria-disabled')).toBe('true');
  screen.unmount();
});

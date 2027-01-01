import { afterEach, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import QuestionBar from '../../src/presentation/components/game/QuestionBar.vue';
import TicketBar from '../../src/presentation/components/game/TicketBar.vue';
import { mountInApp } from '../support/app';

afterEach(() => void vi.restoreAllMocks());

/** A browser whose bars are `width` wide, and a line high for every ten letters, or every five beside a flag. */
function measuredBy(width: number): { resize: (width: number) => Promise<void>; seen: string[] } {
  let now = width;
  const seen: string[] = [];
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (!this.inert) return { width: now } as DOMRect;
    const words = this.querySelector('[data-question]')!.textContent!;
    seen.push(words);
    const room = (this.querySelector(':scope > [class*="w-18"]') === null ? 10 : 5) * (Number.parseInt(this.style.width) / 300);
    return { height: 20 * Math.ceil(words.length / room) } as DOMRect;
  });
  const resize = async (to: number) => {
    now = to;
    window.dispatchEvent(new Event('resize'));
    await nextTick();
  };
  return { resize, seen };
}

const words = { shown: 'Till Island!', heard: 'Flyg till Island!' };
const among = [
  { shown: 'Till Island!', hasFlag: true },
  { shown: 'Tillbaka till Storbritannien!', hasFlag: false },
  { shown: 'Till Storbritannien!', hasFlag: true },
];

it('keeps the bar as high as its longest line makes it at the width it has, and leaves none of the lines in the page', async () => {
  const { resize, seen } = measuredBy(300);
  const bar = mountInApp(QuestionBar, { props: { words, flag: 'IS', among }, attach: true });
  const style = () => (bar.get('button').element as HTMLElement).style.minHeight;
  await nextTick();
  expect(style()).toBe('80px');
  expect(seen.slice(0, 3)).toEqual(among.map(({ shown }) => shown));
  await resize(600);
  expect(style()).toBe('40px');
  expect(document.body.innerHTML).not.toContain('Storbritannien');
  expect(document.querySelectorAll('[data-question]')).toHaveLength(1);
  bar.unmount();
});

it('has the ticket’s words alone on their row, whatever the country’s flag, and a bar with nothing to come as high as its question', async () => {
  measuredBy(300);
  const ticket = { isUp: false, places: [{ flag: null, state: 'next' as const }] };
  const bar = mountInApp(TicketBar, { props: { words, ticket, among }, attach: true });
  await nextTick();
  expect((bar.get('button').element as HTMLElement).style.minHeight).toBe('60px');
  bar.unmount();
  const plain = mountInApp(QuestionBar, { props: { words, flag: null }, attach: true });
  await nextTick();
  expect((plain.get('button').element as HTMLElement).style.minHeight).toBe('');
  plain.unmount();
});

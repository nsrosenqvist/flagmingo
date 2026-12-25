import { replyChange, type Line } from '@flags/app';
import { onScopeDispose, shallowRef, watch, type ShallowRef } from 'vue';
import { useServices } from './services';
import { useWording } from './wording';

/** How long a reply stays before it fades, and how long it fades. */
export const REPLY_MS = 2500;
export const FADE_MS = 300;

/** A reply in the top bar, in words. `id` is new for every tap answered, also when its words are the same as the last one's. */
export interface Reply {
  readonly id: number;
  readonly text: string;
  readonly isFading: boolean;
}

/**
 * What a tap came to, from what the game says (`replyChange`), for as long as it is written in the top bar (`ReplyToast`), with the voice
 * on or off. A reply stays `REPLY_MS`, fades `FADE_MS` and is gone. The next one replaces it at once, and a question, a right answer or
 * the end takes it away. Words said before the screen was there are not a reply to anything it shows.
 */
export function useReply(said: () => readonly Line[]): Readonly<ShallowRef<Reply | null>> {
  const { timer } = useServices();
  const { shownLines } = useWording();
  const reply = shallowRef<Reply | null>(null);
  let count = 0;
  let cancel = (): void => undefined;
  watch(said, (lines) => {
    const change = replyChange(lines);
    if (change.kind === 'kept') return;
    cancel();
    if (change.kind === 'cleared') {
      reply.value = null;
      return;
    }
    const shown: Reply = { id: ++count, text: shownLines(change.lines), isFading: false };
    reply.value = shown;
    cancel = timer.after(REPLY_MS, () => {
      reply.value = { ...shown, isFading: true };
      cancel = timer.after(FADE_MS, () => (reply.value = null));
    });
  });
  onScopeDispose(() => cancel());
  return reply;
}

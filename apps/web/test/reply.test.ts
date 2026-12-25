import type { Line } from '@flags/app';
import { describe, expect, it } from 'vitest';
import { defineComponent, h, type PropType } from 'vue';
import { FADE_MS, REPLY_MS, useReply, type Reply } from '../src/presentation/reply';
import { mountInApp } from './support/app';

/** A screen that says what it is given, and keeps the reply where the test can read it. */
function screen() {
  let reply: { readonly value: Reply | null } = { value: null };
  const Host = defineComponent({
    props: { said: { type: Array as PropType<readonly Line[]>, default: () => [] } },
    setup(props) {
      reply = useReply(() => props.said);
      return () => h('p');
    },
  });
  const wrapper = mountInApp(Host);
  return {
    wrapper,
    timer: wrapper.device.timer,
    reply: () => reply.value,
    say: async (lines: readonly Line[]) => wrapper.setProps({ said: lines }),
  };
}

const NO: Line = { kind: 'thats', code: 'NO' };
const PICK: Line = { kind: 'pick-color' };

describe('the reply to a tap', () => {
  it('is what a tap came to, in words, for a while; then it fades, and is gone', async () => {
    const { reply, say, timer } = screen();
    expect(reply()).toBeNull();
    await say([NO, { kind: 'here', code: 'SE' }]);
    expect(reply()).toEqual({ id: 1, text: 'That’s Norway.', isFading: false });
    await timer.pass(REPLY_MS - 1);
    expect(reply()?.isFading).toBe(false);
    await timer.pass(1);
    expect(reply()).toEqual({ id: 1, text: 'That’s Norway.', isFading: true });
    await timer.pass(FADE_MS);
    expect(reply()).toBeNull();
    expect(timer.isIdle).toBe(true);
  });

  it('is replaced at once by the next tap’s, also in the same words, which stays its own time', async () => {
    const { reply, say, timer } = screen();
    await say([PICK]);
    await timer.pass(REPLY_MS);
    expect(reply()?.isFading).toBe(true);
    // The same words again are a new tap answered: each cue is said anew.
    await say([PICK]);
    expect(reply()).toEqual({ id: 2, text: 'Pick a color first.', isFading: false });
    await timer.pass(FADE_MS);
    expect(reply()?.id).toBe(2);
    await timer.pass(REPLY_MS - FADE_MS - 1);
    expect(reply()?.isFading).toBe(false);
    await say([NO]);
    expect(reply()).toEqual({ id: 3, text: 'That’s Norway.', isFading: false });
  });

  it('goes at once with a question, a right answer or the end, stays where nothing is said, and ends its time with the screen', async () => {
    const { reply, say, timer, wrapper } = screen();
    await say([NO]);
    await say([]);
    expect(reply()?.text).toBe('That’s Norway.');
    await say([{ kind: 'right', code: 'SE' }]);
    expect(reply()).toBeNull();
    expect(timer.isIdle).toBe(true);
    await say([PICK]);
    wrapper.unmount();
    expect(timer.isIdle).toBe(true);
  });
});

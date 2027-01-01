// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { HeldLine } from '../../src/infrastructure/speech/HeldLine';

function heldLine() {
  let ready = false;
  const say = vi.fn();
  const line = new HeldLine(() => ready, say);
  return { line, say, ready: () => (ready = true) };
}

describe('a line asked for before the speaker can say it', () => {
  it('is said at once when the speaker is ready', () => {
    const { line, say, ready } = heldLine();
    ready();
    const over = vi.fn();
    line.speak('Hej', 'sv', over);
    expect(say).toHaveBeenCalledWith('Hej', 'sv', over);
  });

  it('is kept, the newest only, and said once when the speaker becomes ready', () => {
    const { line, say, ready } = heldLine();
    line.speak('One', 'en-US');
    const over = vi.fn();
    line.speak('Två', 'sv', over);
    expect(say).not.toHaveBeenCalled();
    ready();
    expect(line.release()).toBe(true);
    expect(line.release()).toBe(false);
    expect(say.mock.calls).toEqual([['Två', 'sv', over]]);
  });

  it('is forgotten when speech is stopped', () => {
    const { line, say, ready } = heldLine();
    line.speak('One', 'en-US');
    line.forget();
    ready();
    expect(line.release()).toBe(false);
    expect(say).not.toHaveBeenCalled();
  });

  it('is nothing when blank: it neither speaks nor replaces the line kept, and is over at once', () => {
    const { line, say, ready } = heldLine();
    line.speak('One', 'en-US');
    line.speak(' ', 'en-US');
    ready();
    const over = vi.fn();
    line.speak('', 'sv', over);
    expect(over).toHaveBeenCalledOnce();
    line.release();
    expect(say.mock.calls).toEqual([['One', 'en-US', undefined]]);
  });
});

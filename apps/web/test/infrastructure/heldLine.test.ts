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
    line.speak('Hej', 'sv');
    expect(say).toHaveBeenCalledWith('Hej', 'sv');
  });

  it('is kept, the newest only, and said once when the speaker becomes ready', () => {
    const { line, say, ready } = heldLine();
    line.speak('One', 'en-US');
    line.speak('Två', 'sv');
    expect(say).not.toHaveBeenCalled();
    ready();
    expect(line.release()).toBe(true);
    expect(line.release()).toBe(false);
    expect(say.mock.calls).toEqual([['Två', 'sv']]);
  });

  it('is forgotten when speech is stopped', () => {
    const { line, say, ready } = heldLine();
    line.speak('One', 'en-US');
    line.forget();
    ready();
    expect(line.release()).toBe(false);
    expect(say).not.toHaveBeenCalled();
  });

  it('is nothing when blank: it neither speaks nor replaces the line kept', () => {
    const { line, say, ready } = heldLine();
    line.speak('One', 'en-US');
    line.speak(' ', 'en-US');
    ready();
    line.speak('', 'sv');
    line.release();
    expect(say.mock.calls).toEqual([['One', 'en-US']]);
  });
});

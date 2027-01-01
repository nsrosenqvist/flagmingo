import { beforeEach, describe, expect, it } from 'vitest';
import { SLIDE } from '../../src/presentation/map/taps';
import { HOLD_MS, Holds } from '../../src/presentation/readAloud/Holds';
import { FakeTimer } from '../support/app';

let timer: FakeTimer;
let held: string[];
let holds: Holds<string>;

beforeEach(() => {
  timer = new FakeTimer();
  held = [];
  holds = new Holds<string>(timer, (target) => void held.push(target));
});

describe('a finger on a control', () => {
  it('holds it after half a second, still down, and then is no press', async () => {
    holds.press(1, 0, 0, 'Europe');
    await timer.pass(HOLD_MS - 1);
    expect(held).toEqual([]);
    await timer.pass(1);
    expect(held).toEqual(['Europe']);
    expect(holds.release(1)).toBe(true);
  });

  it('taps it when it comes up sooner', async () => {
    holds.press(1, 0, 0, 'Europe');
    await timer.pass(HOLD_MS - 1);
    expect(holds.release(1)).toBe(false);
    await timer.pass(HOLD_MS);
    expect([held, timer.isIdle]).toEqual([[], true]);
  });

  it('may tremble as far as a child’s tap may, and no further', async () => {
    holds.press(1, 0, 0, 'Europe');
    holds.move(1, SLIDE, 0);
    await timer.pass(HOLD_MS);
    expect(held).toEqual(['Europe']);
    holds.press(2, 0, 0, 'Asia');
    holds.move(2, 0, SLIDE + 1);
    await timer.pass(HOLD_MS);
    expect([held, holds.release(2)]).toEqual([['Europe'], false]);
  });

  it('that slides off once it was held is still no press', async () => {
    holds.press(1, 0, 0, 'Europe');
    await timer.pass(HOLD_MS);
    holds.move(1, 300, 300);
    expect([held, holds.release(1)]).toEqual([['Europe'], true]);
  });

  it('holds as soon as the phone says so, once', async () => {
    holds.hold();
    holds.press(1, 0, 0, 'Europe');
    await timer.pass(400);
    holds.hold();
    await timer.pass(HOLD_MS);
    holds.hold();
    expect(held).toEqual(['Europe']);
  });

  it('holds nothing once the browser scrolls, or its control is gone', async () => {
    holds.press(1, 0, 0, 'Europe');
    holds.cancel();
    holds.press(1, 0, 0, 'Asia');
    holds.forget('Europe');
    holds.forget('Asia');
    await timer.pass(HOLD_MS);
    expect([held, holds.release(1)]).toEqual([[], false]);
  });

  it('is told from another finger', async () => {
    holds.press(1, 0, 0, 'Europe');
    holds.move(2, 300, 300);
    expect(holds.release(2)).toBe(false);
    await timer.pass(HOLD_MS);
    expect(held).toEqual(['Europe']);
  });
});

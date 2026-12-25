// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SLIDE, Taps } from '../../src/presentation/map/taps';

describe('a tap', () => {
  it('is a finger down and up again, where it came down', () => {
    const taps = new Taps();
    taps.press(1, 10, 20);
    taps.move(1, 10 + SLIDE, 20);
    expect(taps.release(1, 10 + SLIDE, 20)).toEqual({ x: 10, y: 20 });
  });

  it('is not a finger that slid further, even back again', () => {
    const taps = new Taps();
    taps.press(1, 10, 20);
    taps.move(1, 10, 21 + SLIDE);
    expect(taps.release(1, 10, 20)).toBeNull();
    taps.press(2, 10, 20);
    expect(taps.release(2, 11 + SLIDE, 20)).toBeNull();
  });

  it('is not a pinch, by either finger', () => {
    const taps = new Taps();
    taps.press(1, 10, 20);
    taps.press(2, 50, 20);
    expect(taps.release(2, 50, 20)).toBeNull();
    expect(taps.release(1, 10, 20)).toBeNull();
    taps.press(3, 10, 20);
    expect(taps.release(3, 10, 20)).toEqual({ x: 10, y: 20 });
  });

  it('is not a finger the page took, nor a mouse’s other button', () => {
    const taps = new Taps();
    taps.press(1, 10, 20);
    taps.cancel(1);
    expect(taps.release(1, 10, 20)).toBeNull();
    taps.press(2, 10, 20, false);
    expect(taps.release(2, 10, 20)).toBeNull();
  });

  it('heeds no other pointer’s moves or lifts', () => {
    const taps = new Taps();
    taps.press(1, 10, 20);
    taps.move(9, 500, 500);
    expect(taps.release(9, 500, 500)).toBeNull();
    expect(taps.release(1, 10, 20)).toEqual({ x: 10, y: 20 });
  });
});

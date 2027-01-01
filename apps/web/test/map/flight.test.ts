import { describe, expect, it } from 'vitest';
import { arcBetween, eased, flown } from '../../src/presentation/map/flight';

const at = (x: number, y: number) => ({ x, y });

describe('a flight’s way', () => {
  it('rises over the straight line, whichever way it goes, and no higher than it must', () => {
    for (const [from, to] of [
      [at(0, 100), at(200, 100)],
      [at(200, 100), at(0, 100)],
    ] as const) {
      const half = flown(arcBetween(from, to), 0.5).to;
      expect(half.x).toBeCloseTo(100);
      expect(half.y).toBeCloseTo(60);
    }
    expect(flown(arcBetween(at(0, 500), at(4000, 500)), 0.5).to.y).toBeCloseTo(410);
  });

  it('bends aside where it goes straight up or down', () => {
    const half = flown(arcBetween(at(50, 0), at(50, 200)), 0.5).to;
    expect(half.y).toBeCloseTo(100);
    expect(Math.abs(half.x - 50)).toBeCloseTo(40);
  });

  it('is a point where it goes nowhere', () => {
    expect(arcBetween(at(5, 5), at(5, 5))).toEqual({ from: at(5, 5), over: at(5, 5), to: at(5, 5) });
  });

  it('is drawn from where it left to where the traveler is', () => {
    const arc = arcBetween(at(0, 100), at(200, 100));
    expect(flown(arc, 0)).toEqual({ from: arc.from, over: arc.from, to: arc.from });
    expect(flown(arc, 1)).toEqual(arc);
  });

  it('is off at once, lands softly, and stays where it landed', () => {
    expect([eased(0), eased(1), eased(2), eased(-1)]).toEqual([0, 1, 1, 0]);
    expect(eased(0.1)).toBeGreaterThan(0.2);
    expect(1 - eased(0.9)).toBeLessThan(0.02);
  });
});

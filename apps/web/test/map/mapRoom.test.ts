import { expect, it } from 'vitest';
import { mapIn } from '../../src/presentation/map/mapRoom';

it('is the room inside the map’s edge, and the smallest phone’s map before anything is laid out', () => {
  expect(mapIn({ width: 700, height: 198 })).toEqual({ width: 692, height: 190 });
  expect(mapIn({ width: 0, height: 0 })).toEqual({ width: 320, height: 440 });
});

// @vitest-environment node
import { expect, it } from 'vitest';
import { unreachable } from '../src/presentation/unreachable';

it('takes no case of a union, and throws where one comes anyway', () => {
  const surface = 'drag' as 'map' | 'drag';
  if (surface === 'map') return;
  // @ts-expect-error A case without its branch doesn't typecheck.
  expect(() => unreachable(surface)).toThrow('No branch for drag');
});

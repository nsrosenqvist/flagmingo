import { describe, expect, it } from 'vitest';
import { homeRegionOf, regionsFor, startOf } from '../src/index';
import { MemoryCatalog } from './fixtures';

const catalog = new MemoryCatalog();
const from = (home: string) => regionsFor('map-find', 'easy', homeRegionOf(home, catalog)!, catalog).map(({ id }) => id);

describe('the places of a game', () => {
  it('have the player’s home first of the small regions, and the rest in their order', () => {
    expect(from('nordics').slice(0, 3)).toEqual(['nordics', 'western-europe', 'north-america-big']);
    expect(from('north-america-big').slice(0, 3)).toEqual(['north-america-big', 'nordics', 'western-europe']);
  });

  it('are none at a level that doesn’t have the game', () => {
    expect(regionsFor('name-flag', 'easy', homeRegionOf('nordics', catalog)!, catalog)).toEqual([]);
    expect(startOf('name-flag', 'easy', catalog)).toBeUndefined();
  });

  it('are the world where there is no choice of where, and the player’s to pick elsewhere', () => {
    expect(startOf('pairs', 'easy', catalog)?.id).toBe('world');
    expect(startOf('pairs', 'medium', catalog)).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { homeRegionOf, placesFor, regionsFor, startOf } from '../src/index';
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

  it('are on its page that one alone where there is no choice, whatever regions the game suits, and else all there are to pick', () => {
    const on = (level: 'easy' | 'medium') => placesFor('pairs', level, homeRegionOf('nordics', catalog)!, catalog).map(({ id }) => id);
    expect(on('easy')).toEqual(['world']);
    expect(on('medium')).toEqual(regionsFor('pairs', 'medium', homeRegionOf('nordics', catalog)!, catalog).map(({ id }) => id));
    expect(on('medium')).toContain('europe');
  });
});

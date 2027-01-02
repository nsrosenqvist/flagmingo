import { describe, expect, it } from 'vitest';
import { definitionOf, hasChoices, LEVELS, levelsOf, MODES, modesFor, placeOf } from '../src/index';

describe('the modes', () => {
  it('stand with those of easy first, for a child who can’t read', () => {
    expect(MODES.slice(0, modesFor('easy').length)).toEqual(modesFor('easy'));
  });

  it('have the levels there are to choose between: one with the very rules of an easier one is no choice', () => {
    const only = Object.fromEntries(MODES.map((mode) => [mode, levelsOf(mode)]).filter(([, levels]) => levels!.length < 3));
    expect(only).toEqual({ 'which-flag': ['easy'], explore: ['easy'], 'name-flag': ['medium', 'hard'], 'name-country': ['medium', 'hard'] });
  });

  it('have something to choose before they start, a level or a place, but for Learn the flags', () => {
    expect(MODES.filter((mode) => !hasChoices(mode))).toEqual(['explore']);
  });

  it('offers at each level the modes of the ADR', () => {
    expect(modesFor('easy')).toEqual(['find-flag', 'which-flag', 'map-find', 'pairs', 'paint', 'travel', 'explore']);
    expect(modesFor('medium')).toEqual(['find-flag', 'map-find', 'pairs', 'paint', 'travel', 'explore', 'name-flag', 'name-country']);
    expect(modesFor('hard')).toEqual(['find-flag', 'map-find', 'pairs', 'paint', 'travel', 'explore', 'name-flag', 'name-country']);
  });

  it('has a definition exactly where a level offers the mode', () => {
    for (const level of LEVELS) {
      for (const mode of MODES) {
        const definition = definitionOf(mode, level);
        expect(definition !== null).toBe(modesFor(level).includes(mode));
        if (definition) expect(definition).toMatchObject({ mode, level });
      }
    }
  });

  it('asks nothing of a child who cannot read on easy', () => {
    for (const mode of modesFor('easy')) {
      const definition = definitionOf(mode, 'easy')!;
      expect(definition.scored).toBe(false);
      if (definition.play === 'pairs') expect(definition.faces).toEqual(['flag', 'flag']);
      if (definition.play === 'paint') expect(definition).toMatchObject({ model: true, palette: 'own', chooseLayout: false });
      if (definition.play === 'travel') expect(definition).toMatchObject({ course: 'outward', clues: { new: ['name', 'flag'], back: ['name', 'flag'] } });
      if (definition.play !== 'questions') continue;
      // Heard: the name is said. The answer is a picture: a flag or a country.
      expect(definition.clues).toContain('name');
      expect(['flags', 'map']).toContain(definition.answer);
      expect(definition.map).not.toBe('free');
    }
  });

  it('lets the map be pinched in wherever the child taps it, easy too, and stands it still only on a small region answered by options', () => {
    for (const level of LEVELS) {
      for (const mode of modesFor(level)) {
        const definition = definitionOf(mode, level)!;
        if (definition.play !== 'questions') continue;
        if (definition.answer === 'map') expect(['returns', 'free']).toContain(definition.map);
        if (definition.map !== 'still') continue;
        expect(definition.regions).toEqual(['small']);
        expect(definition.answer).not.toBe('map');
      }
    }
  });

  it('takes an easy map back to the whole region at each question, and leaves a harder one where the player moved it', () => {
    for (const level of LEVELS) {
      for (const mode of modesFor(level)) {
        const definition = definitionOf(mode, level)!;
        if (definition.play !== 'questions' || definition.map === null || definition.map === 'still') continue;
        expect(definition.map).toBe(level === 'easy' ? 'returns' : 'free');
      }
    }
  });

  it('grows only on easy, and never past four', () => {
    for (const level of LEVELS) {
      for (const mode of modesFor(level)) {
        const definition = definitionOf(mode, level)!;
        if (definition.play !== 'questions' || !definition.options) continue;
        const { start, max } = definition.options;
        expect([start, max]).toEqual(level === 'easy' ? [2, 4] : [max, max]);
      }
    }
  });

  it('never offers the name as an option, or asks to write it, where the name is a clue', () => {
    for (const level of LEVELS) {
      for (const mode of modesFor(level)) {
        const definition = definitionOf(mode, level)!;
        if (definition.play === 'questions' && definition.clues.includes('name')) expect(['names', 'typed']).not.toContain(definition.answer);
        if (definition.play === 'questions' && definition.clues.includes('flag')) expect(definition.answer).not.toBe('flags');
        // Which flag is asked for is said: a flag is never asked for by a picture alone.
        if (definition.play === 'questions' && definition.answer === 'flags') expect(definition.clues).toContain('name');
      }
    }
  });

  it('starts a game on the whole world with no choice of place on easy where it suits it, and at any level where it is all it suits', () => {
    const started = Object.fromEntries(LEVELS.map((level) => [level, modesFor(level).filter((mode) => placeOf(definitionOf(mode, level)!) === 'world')]));
    expect(started).toEqual({ easy: ['find-flag', 'pairs', 'paint', 'travel', 'explore'], medium: ['paint'], hard: ['paint'] });
    for (const level of LEVELS) for (const mode of modesFor(level)) expect([null, 'world']).toContain(placeOf(definitionOf(mode, level)!));
  });
});

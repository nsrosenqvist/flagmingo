import { definitionOf, MODES, type Level, type ModeId } from '../src/index';

/** The modes a level has. */
export const modesFor = (level: Level): readonly ModeId[] => MODES.filter((mode) => definitionOf(mode, level) !== null);

import type { Region } from '@flags/countries';
import { definitionOf, placeOf, type Level, type ModeId } from '@flags/domain';
import type { SettingsCatalog } from './ports';

/** The parts of the world there are to choose from. */
export type Places = Pick<SettingsCatalog, 'regions'>;

/**
 * Where a game can be played at a level, the suggested kind of place first, and the player's home first of its kind (ADR 0003). None
 * when the level doesn't have the game.
 */
export const regionsFor = (mode: ModeId, level: Level, home: Region, { regions }: Places): readonly Region[] =>
  (definitionOf(mode, level)?.regions ?? []).flatMap((kind) => {
    const ofKind = regions.filter((region) => region.kind === kind);
    const at = ofKind.find((region) => region.id === home.id);
    return at ? [at, ...ofKind.filter((region) => region !== at)] : ofKind;
  });

/** The place a game starts in with no choice of where (`placeOf`), or none where the player picks. */
export function startOf(mode: ModeId, level: Level, { regions }: Places): Region | undefined {
  const definition = definitionOf(mode, level);
  const kind = definition && placeOf(definition);
  return kind ? regions.find((region) => region.kind === kind) : undefined;
}

/** The places a game's page offers at a level: the one it starts in where there is no choice (`startOf`), else those to pick from (`regionsFor`). */
export function placesFor(mode: ModeId, level: Level, home: Region, places: Places): readonly Region[] {
  const start = startOf(mode, level, places);
  return start ? [start] : regionsFor(mode, level, home, places);
}

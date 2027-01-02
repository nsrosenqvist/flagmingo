// @vitest-environment node
import { toPlane } from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { packagedCatalog } from '../../src/infrastructure/countries/packagedCatalog';
import { clearSide, plantedSide, plantedWidth, type Flagged } from '../../src/presentation/map/planted';
import { placesOf } from '../../src/presentation/map/shapes';
import { FLAG_BOX } from '../../src/presentation/map/sizes';

const { countryOf, loadShapes } = packagedCatalog;
const places = placesOf(await loadShapes(), (code) => countryOf(code).center);
const placeOf = (code: string) => places.find((place) => place.code === code)!;

/** A country's flag, in the country's middle, where the dot stands, or on its center, where any other flag lies. */
const flagOf = (code: string, where: 'middle' | 'center' = 'middle'): Flagged => ({
  ...placeOf(code),
  center: toPlane(...countryOf(code)[where]),
  flagRatio: countryOf(code).flagRatio,
});
const groundOf = (zoom: number, ...toPress: string[]) => ({ zoom, around: places, toPress: toPress.map(placeOf) });
/** The zoom a phone shows Europe at. */
const EUROPE = 2;

it('is wide enough to tell, however small its country', () => {
  const here = { code: 'here', center: { x: 0.5, y: 0.5 }, landSide: 0.02 };
  expect(plantedWidth({ ...here, landSide: 0 }, 2, [])).toBe(30);
  expect(plantedWidth(here, 8, [])).toBe(FLAG_BOX.width);
});

describe('the flag where a traveler stands', () => {
  it('stands over the dot, and under it where it would cover a country to press', () => {
    expect(plantedSide(flagOf('DE'), groundOf(1.5))).toBe('over');
    expect(plantedSide(flagOf('DE'), groundOf(1.5, 'DK'))).toBe('under');
    expect(plantedSide(flagOf('DE'), groundOf(1.5, 'CH'))).toBe('over');
  });

  it('covers no part of it either, though its middle would show', () => {
    expect(plantedSide(flagOf('IT'), groundOf(3.4, 'SI'))).toBe('under');
    expect(plantedSide(flagOf('IT'), groundOf(3.4, 'SI', 'FR'))).toBe('under');
  });

  it('covers the less of two, where it covers one on either side', () => {
    expect(plantedSide(flagOf('AT'), groundOf(3.5, 'DE', 'SI'))).toBe('over');
    expect(plantedSide(flagOf('AT'), groundOf(3.5, 'CZ', 'IT'))).toBe('under');
  });
});

describe('the flag of a country just pressed', () => {
  const standing = (code: string, side: 'over' | 'under' | null) => ({
    at: toPlane(...countryOf(code).middle),
    flag: side === null ? null : { ...flagOf(code), side },
  });

  it('lies on its middle, where the dot and its flag leave it in sight', () => {
    expect(clearSide(flagOf('ES', 'center'), standing('XK', 'over'), groundOf(EUROPE))).toBe(null);
  });

  it('stands beside it, clear of both', () => {
    expect(clearSide(flagOf('AL', 'center'), standing('XK', 'over'), groundOf(EUROPE))).toBe('under');
    expect(clearSide(flagOf('CZ', 'center'), standing('AT', 'over'), groundOf(EUROPE))).toBe('over');
    expect(clearSide(flagOf('AL', 'center'), standing('XK', null), groundOf(EUROPE))).toBe('under');
  });

  it('keeps off a country to press, where both sides are as clear', () => {
    const pressed = flagOf('CH', 'center');
    const onIt = { at: pressed.center, flag: null };
    expect(clearSide(pressed, onIt, groundOf(3))).toBe('over');
    expect(clearSide(pressed, onIt, groundOf(3, 'DE'))).toBe('under');
  });
});

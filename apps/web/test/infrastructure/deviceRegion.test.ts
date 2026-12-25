// @vitest-environment node
import { expect, it } from 'vitest';
import { deviceRegion } from '../../src/infrastructure/deviceRegion';

it.each([
  [['sv-SE', 'en-US'], 'SE'],
  [['en-US'], 'US'],
  [['en-GB'], 'GB'],
  [['sv'], 'SE'],
  [['en'], 'US'],
  [['pt-BR'], 'BR'],
  [['es-419'], 'ES'],
  [['zh-Hant'], 'TW'],
  [[], null],
  [['not a language'], null],
])('a device set to %j is in %s', (languages, region) => {
  expect(deviceRegion(languages)).toBe(region);
});

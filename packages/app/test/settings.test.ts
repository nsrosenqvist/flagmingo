import { describe, expect, it } from 'vitest';
import { MODES } from '@flags/domain';
import {
  DEFAULT_SETTINGS,
  homeOf,
  homeRegionsIn,
  isSilent,
  levelOf,
  localeOf,
  playedAt,
  readSettings,
  toggleSound,
  turnHeard,
  writeSettings,
  type Settings,
} from '../src/index';
import { MemoryCatalog, MemoryStore } from './fixtures';

const catalog = new MemoryCatalog();
const KEY = 'settings.v1';

describe('the settings', () => {
  it('come back as they were kept', () => {
    const store = new MemoryStore();
    const settings: Settings = {
      language: 'sv',
      voice: false,
      sounds: true,
      silenced: null,
      levels: { pairs: 'medium', 'find-flag': 'hard' },
      home: 'western-europe',
    };
    writeSettings(store, settings);
    expect(readSettings(store, catalog)).toEqual(settings);
    expect([...store.values.keys()]).toEqual([KEY]);
  });

  it.each([null, '', '{', 'null', '7', '[]', '"sv"', '{"language":"tlh","voice":"yes","sounds":1,"levels":"hard","home":"atlantis"}', '{"home":"europe"}'])(
    'are the defaults from %s',
    (kept) => {
      const store = new MemoryStore();
      if (kept !== null) store.write(KEY, kept);
      expect(readSettings(store, catalog)).toEqual(DEFAULT_SETTINGS);
    },
  );

  it('keep what is understood next to what is not', () => {
    const store = new MemoryStore();
    store.write(KEY, '{"language":"tlh","voice":true,"sounds":false,"levels":{"pairs":"hard"},"home":"nordics","extra":1}');
    expect(readSettings(store, catalog)).toEqual({
      language: 'device',
      voice: true,
      sounds: false,
      silenced: null,
      levels: { pairs: 'hard' },
      home: 'nordics',
    });
  });

  it.each([
    [{ voice: false }, false],
    [{ voice: true }, true],
    [{ voice: false, sounds: 'on' }, false],
    [{ voice: false, sounds: true }, true],
    [{ voice: true, sounds: false }, false],
  ])('take the sounds from the voice where they were kept before the sounds had their own switch: %j', (kept, sounds) => {
    const store = new MemoryStore();
    store.write(KEY, JSON.stringify(kept));
    expect(readSettings(store, catalog)).toMatchObject({ voice: kept.voice, sounds });
  });
});

describe('a game’s level', () => {
  it('is its easiest until it has been played', () => {
    expect(MODES.map((mode) => [mode, levelOf(DEFAULT_SETTINGS, mode)]).filter(([, level]) => level !== 'easy')).toEqual([
      ['name-flag', 'medium'],
      ['name-country', 'medium'],
    ]);
  });

  it('is the one it was last played at, and no other game’s', () => {
    const played = playedAt(playedAt(playedAt(DEFAULT_SETTINGS, 'pairs', 'medium'), 'paint', 'hard'), 'pairs', 'hard');
    expect(played.levels).toEqual({ pairs: 'hard', paint: 'hard' });
    expect([levelOf(played, 'pairs'), levelOf(played, 'travel')]).toEqual(['hard', 'easy']);
  });

  it.each([
    [
      'one of a level there isn’t, or that the game doesn’t have',
      { pairs: 'nightmare', 'name-flag': 'easy', 'which-flag': 'hard', paint: 'medium' },
      { paint: 'medium' },
    ],
    ['one that is its game’s only way to play', { explore: 'hard' }, {}],
    ['a game there isn’t', { chess: 'easy', toString: 'easy' }, {}],
    ['something else than levels', ['easy'], {}],
    ['none', undefined, {}],
  ])('leaves out %s', (_what, levels, understood) => {
    const store = new MemoryStore();
    // The one level of every game, which an earlier version kept, is no game's.
    store.write(KEY, JSON.stringify({ level: 'hard', levels }));
    expect(readSettings(store, catalog)).toEqual({ ...DEFAULT_SETTINGS, levels: understood });
  });
});

describe('a game’s sound button', () => {
  const heard = (voice: boolean, sounds: boolean): Settings => ({ ...DEFAULT_SETTINGS, voice, sounds });
  const told = ({ voice, sounds }: Settings) => [voice, sounds];
  /** As the next start finds them. */
  const restarted = (settings: Settings) => {
    const store = new MemoryStore();
    writeSettings(store, settings);
    return readSettings(store, catalog);
  };

  it.each([
    [true, true],
    [true, false],
    [false, true],
  ])('silences all with anything on, and brings back what was on, also after a restart: voice %s, sounds %s', (voice, sounds) => {
    const silenced = toggleSound(heard(voice, sounds));
    expect([told(silenced), isSilent(silenced)]).toEqual([[false, false], true]);
    expect(toggleSound(silenced)).toEqual(heard(voice, sounds));
    expect(toggleSound(restarted(silenced))).toEqual(heard(voice, sounds));
  });

  it('brings back both where both were turned off in the settings, or before the button knew', () => {
    const off = turnHeard(turnHeard(heard(true, false), { voice: false }), { sounds: false });
    expect(told(toggleSound(off))).toEqual([true, true]);
    const store = new MemoryStore();
    store.write(KEY, '{"voice":false}');
    expect(told(toggleSound(readSettings(store, catalog)))).toEqual([true, true]);
  });

  it('leaves a choice in the settings alone: it turns that one on, and forgets what was silenced', () => {
    const chosen = turnHeard(toggleSound(heard(true, false)), { sounds: true });
    expect(told(chosen)).toEqual([false, true]);
    expect(told(toggleSound(turnHeard(chosen, { sounds: false })))).toEqual([true, true]);
  });

  it.each([null, 7, {}, { voice: false, sounds: false }, { voice: 'yes' }])('brings back both where what it silenced was kept as %j', (silenced) => {
    const store = new MemoryStore();
    store.write(KEY, JSON.stringify({ voice: false, sounds: false, silenced }));
    expect(told(toggleSound(readSettings(store, catalog)))).toEqual([true, true]);
  });

  it('has nothing to bring back while something is on, whatever was kept', () => {
    const store = new MemoryStore();
    store.write(KEY, JSON.stringify({ voice: true, sounds: false, silenced: { voice: false, sounds: true } }));
    expect(readSettings(store, catalog).silenced).toBeNull();
  });
});

describe('the language', () => {
  it.each([
    [['sv'], 'sv'],
    [['sv-SE', 'en'], 'sv'],
    [['sv-FI'], 'sv'],
    [['SV_se'], 'sv'],
    [['en-GB', 'sv'], 'en-US'],
    [['nb-NO', 'sv'], 'sv'],
    [['svc'], 'en-US'],
    [['de-AT'], 'de'],
    [['en-GB'], 'en-US'],
    [['pt-BR'], 'pt-PT'],
    [['el-GR'], 'el'],
    [['nb'], 'en-US'],
    [['nb', 'nn', 'de-DE'], 'de'],
    [[], 'en-US'],
  ])('follows the device: %j is %s', (languages, locale) => {
    expect(localeOf(DEFAULT_SETTINGS, languages, catalog)).toBe(locale);
  });

  it('is the chosen one, whatever the device says', () => {
    expect(localeOf({ ...DEFAULT_SETTINGS, language: 'en-US' }, ['sv-SE'], catalog)).toBe('en-US');
    expect(localeOf({ ...DEFAULT_SETTINGS, language: 'sv' }, ['en-US'], catalog)).toBe('sv');
    expect(localeOf({ ...DEFAULT_SETTINGS, language: 'el' }, ['en-US'], catalog)).toBe('el');
  });

  it('is kept: "device" and every language the game is in, and nothing else', () => {
    const kept = (language: unknown) => {
      const store = new MemoryStore();
      store.write('settings.v1', JSON.stringify({ language }));
      return readSettings(store, catalog).language;
    };
    expect(['device', 'de', 'pt-PT', 'en-US', 'sv'].map(kept)).toEqual(['device', 'de', 'pt-PT', 'en-US', 'sv']);
    expect(['pt', 'en', 'nb', 7].map(kept)).toEqual(['device', 'device', 'device', 'device']);
  });
});

describe('the home region', () => {
  it('is one of the small regions, in their order', () => {
    expect(homeRegionsIn(catalog).map((region) => region.id)).toEqual(['nordics', 'western-europe', 'north-america-big']);
  });

  it.each([
    ['SE', 'nordics'],
    ['se', 'nordics'],
    ['DE', 'western-europe'],
    ['US', 'north-america-big'],
    // Places that aren't one of the countries, and no place at all.
    ['PR', 'north-america-big'],
    ['419', 'north-america-big'],
    [null, 'north-america-big'],
  ])('follows the device: %s is at home in %s', (region, home) => {
    expect(homeOf(DEFAULT_SETTINGS, region, catalog).id).toBe(home);
  });

  it('is the chosen one, whatever the device says', () => {
    expect(homeOf({ ...DEFAULT_SETTINGS, home: 'western-europe' }, 'SE', catalog).id).toBe('western-europe');
  });

  it.each(['europe', 'world', 'atlantis'])('is the device’s for a chosen %s, which is no home region', (home) => {
    expect(homeOf({ ...DEFAULT_SETTINGS, home }, 'SE', catalog).id).toBe('nordics');
  });
});

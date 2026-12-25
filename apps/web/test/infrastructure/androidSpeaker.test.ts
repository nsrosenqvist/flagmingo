// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { AndroidSpeaker, type PhoneVoice, type SpeechPlugin } from '../../src/infrastructure/speech/AndroidSpeaker';

const ENGLISH: PhoneVoice = { id: 'english', lang: 'en-US', localService: true };
const SWEDISH: PhoneVoice = { id: 'swedish', lang: 'sv-SE', localService: true };
const SWEDISH_ONLINE: PhoneVoice = { id: 'swedish-online', lang: 'sv-SE', localService: false };
const NEW_SWEDISH: PhoneVoice = { id: 'new-swedish', lang: 'sv-SE', localService: true };

/** The phone's engine: `tells` is its `voices` event; `startingOver` while another engine starts. */
class FakePlugin implements SpeechPlugin {
  public tells: (told: { voices: readonly PhoneVoice[] }) => void = () => undefined;
  public readonly did: string[] = [];
  public readonly list = vi.fn(async () => undefined);
  public startingOver = false;

  public async speak({ text, voice, rate }: { text: string; voice: string; rate: number }): Promise<{ starting: boolean }> {
    if (this.startingOver) return { starting: true };
    this.did.push(`${voice} at ${rate}: ${text}`);
    return { starting: false };
  }

  public async stop(): Promise<void> {
    this.did.push('stop');
  }

  public async addListener(_event: 'voices', listener: FakePlugin['tells']): Promise<void> {
    this.tells = listener;
  }
}

let plugin: FakePlugin;
let speaker: AndroidSpeaker;

beforeEach(() => {
  plugin = new FakePlugin();
  speaker = new AndroidSpeaker(catalog, plugin);
});

describe('once the engine has started', () => {
  beforeEach(() => plugin.tells({ voices: [SWEDISH_ONLINE, ENGLISH, SWEDISH] }));

  it('says a line in the game’s language, a little slower, in a voice on the phone, with no tap before it', () => {
    speaker.speak('Var ligger Sverige?', 'sv');
    speaker.speak('Where is Sweden?', 'en-US');
    expect(plugin.did).toEqual(['swedish at 0.9: Var ligger Sverige?', 'english at 0.9: Where is Sweden?']);
  });

  it('leaves the line being said alone for a blank one', () => {
    speaker.speak(' ', 'sv');
    expect(plugin.did).toEqual([]);
  });

  it('stops', () => {
    speaker.stop();
    expect(plugin.did).toEqual(['stop']);
  });
});

describe('while the engine starts', () => {
  it('asks for the voices, and doesn’t know of any yet', () => {
    expect(plugin.list).toHaveBeenCalledOnce();
    expect(speaker.hasVoice('sv')).toBeNull();
    // The phone speaks without a tap.
    speaker.speak('Hej', 'sv');
    expect(speaker.waitsForTap()).toBe(false);
  });

  it('keeps the newest line and says it once the engine has started, one time', () => {
    speaker.speak('One', 'en-US');
    speaker.speak('Två', 'sv');
    expect(plugin.did).toEqual([]);
    plugin.tells({ voices: [ENGLISH, SWEDISH] });
    plugin.tells({ voices: [ENGLISH, SWEDISH] });
    expect(plugin.did).toEqual(['swedish at 0.9: Två']);
  });

  it('forgets the line when it is stopped', () => {
    speaker.speak('One', 'en-US');
    speaker.stop();
    plugin.tells({ voices: [ENGLISH] });
    expect(plugin.did).toEqual(['stop']);
  });
});

describe('when another engine is chosen in the phone’s settings', () => {
  beforeEach(() => {
    plugin.tells({ voices: [ENGLISH, SWEDISH] });
    plugin.startingOver = true;
  });

  it('keeps the line the new engine couldn’t say yet, and says it in the new engine’s voice once it has started', async () => {
    speaker.speak('Var ligger Sverige?', 'sv');
    await vi.waitFor(() => expect(speaker.hasVoice('sv')).toBeNull());
    plugin.startingOver = false;
    plugin.tells({ voices: [NEW_SWEDISH] });
    expect(plugin.did).toEqual(['new-swedish at 0.9: Var ligger Sverige?']);
  });

  it('keeps the newest line only, and nothing once speech was stopped', async () => {
    speaker.speak('One', 'sv');
    speaker.speak('Two', 'sv');
    await vi.waitFor(() => expect(speaker.hasVoice('sv')).toBeNull());
    plugin.startingOver = false;
    plugin.tells({ voices: [NEW_SWEDISH] });
    plugin.startingOver = true;
    speaker.speak('Three', 'sv');
    speaker.stop();
    await Promise.resolve();
    plugin.startingOver = false;
    plugin.tells({ voices: [NEW_SWEDISH] });
    expect(plugin.did).toEqual(['new-swedish at 0.9: Two', 'stop']);
  });
});

describe('without a voice on the phone', () => {
  it('says nothing in a language that has no voice, cutting what was being said', () => {
    plugin.tells({ voices: [SWEDISH_ONLINE] });
    speaker.speak('Hello', 'en-US');
    expect(plugin.did).toEqual(['stop']);
  });

  it('says so, and hears of a language that is installed later', () => {
    const changed = vi.fn();
    const end = speaker.onChange(changed);
    plugin.tells({ voices: [ENGLISH] });
    expect([speaker.hasVoice('sv'), speaker.hasVoice('en-US')]).toEqual([false, true]);
    plugin.tells({ voices: [ENGLISH, SWEDISH] });
    expect(speaker.hasVoice('sv')).toBe(true);
    expect(changed).toHaveBeenCalledTimes(2);
    end();
    plugin.tells({ voices: [] });
    expect(speaker.hasVoice('en-US')).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
  });
});

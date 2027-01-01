import { describe, expect, it } from 'vitest';
import { Aloud } from '../src/index';
import { HandTimer, HeardSounds, HeardSpeaker } from './fixtures';

const device = (lead = 200) => {
  const speaker = new HeardSpeaker();
  const sounds = new HeardSounds(lead);
  const timer = new HandTimer();
  return { speaker, sounds, timer, aloud: new Aloud({ speaker, sounds, timer }) };
};

describe('what is heard', () => {
  it('says words at once without a sound', () => {
    const { aloud, speaker, sounds } = device();
    aloud.say('Can you find Finland?', 'en-US');
    expect(speaker.said).toEqual(['en-US: Can you find Finland?']);
    expect(sounds.played).toEqual([]);
  });

  it('plays the sound first, and says the words on its tail', () => {
    const { aloud, speaker, sounds, timer } = device(250);
    aloud.say('Finland', 'sv', 'right');
    expect([sounds.played, speaker.said]).toEqual([['right'], []]);
    timer.pass(249);
    expect(speaker.said).toEqual([]);
    timer.pass(1);
    expect(speaker.said).toEqual(['sv: Finland']);
    expect(timer.waiting).toBe(0);
  });

  it('says the words at once when the sound is not played', () => {
    const { aloud, speaker, timer } = device(0);
    aloud.say('Finland', 'en-US', 'right');
    expect(speaker.said).toEqual(['en-US: Finland']);
    expect(timer.waiting).toBe(0);
  });

  it('cuts nothing for nothing to hear', () => {
    const { aloud, speaker } = device();
    aloud.say('Finland', 'en-US');
    aloud.say('', 'en-US');
    expect([speaker.said, speaker.stops]).toEqual([['en-US: Finland'], 1]);
  });

  it('plays a sound alone', () => {
    const { aloud, speaker, sounds, timer } = device();
    aloud.say('', 'en-US', 'end');
    expect(sounds.played).toEqual(['end']);
    timer.pass(1000);
    expect(speaker.said).toEqual([]);
  });

  it('cuts what is playing and the words still waiting, at a new one and at stop', () => {
    const { aloud, speaker, sounds, timer } = device();
    aloud.say('Finland', 'en-US', 'right');
    aloud.say('Sweden', 'en-US', 'turn');
    expect(sounds.stops).toBe(2);
    timer.pass(200);
    expect(speaker.said).toEqual(['en-US: Sweden']);
    aloud.say('Norway', 'en-US', 'turn');
    aloud.stop();
    timer.pass(200);
    expect(speaker.said).toEqual(['en-US: Sweden']);
    expect([sounds.stops, speaker.stops, timer.waiting]).toEqual([4, 4, 0]);
  });

  describe('the end of words', () => {
    const over = (at: string[], name: string) => () => void at.push(name);

    it('is told once: when they are said', () => {
      const { aloud, speaker, timer } = device();
      const ended: string[] = [];
      aloud.say('Finland', 'en-US', 'right', over(ended, 'Finland'));
      timer.pass(200);
      expect(ended).toEqual([]);
      speaker.ends[0]!();
      speaker.ends[0]!();
      aloud.stop();
      expect(ended).toEqual(['Finland']);
    });

    it('is told when they are cut, said or still waiting, before the next are said; a late end of theirs is not the next’s', () => {
      const { aloud, speaker, timer } = device();
      const ended: string[] = [];
      aloud.say('Finland', 'en-US', null, over(ended, 'Finland'));
      aloud.say('Sweden', 'en-US', 'right', over(ended, 'Sweden'));
      expect(ended).toEqual(['Finland']);
      aloud.say('Norway', 'en-US', null, over(ended, 'Norway'));
      speaker.ends[0]!();
      timer.pass(200);
      expect(ended).toEqual(['Finland', 'Sweden']);
      aloud.voiceOn = false;
      expect(ended).toEqual(['Finland', 'Sweden', 'Norway']);
    });

    it('is told at once where nothing is said', () => {
      const { aloud } = device();
      const ended: string[] = [];
      aloud.voiceOn = false;
      aloud.say('Finland', 'en-US', null, over(ended, 'silent'));
      aloud.say('Finland', 'en-US', 'right', over(ended, 'a sound alone'));
      expect(ended).toEqual(['silent', 'a sound alone']);
    });
  });

  it('says words at once with the sounds off, and plays none', () => {
    const { aloud, speaker, sounds, timer } = device();
    aloud.soundsOn = false;
    aloud.say('Finland', 'en-US', 'right');
    expect([aloud.soundsOn, sounds.played, speaker.said, timer.waiting]).toEqual([false, [], ['en-US: Finland'], 0]);
    aloud.say('', 'en-US', 'end');
    expect(sounds.played).toEqual([]);
    aloud.soundsOn = true;
    aloud.say('Sweden', 'en-US', 'right');
    expect([sounds.played, speaker.said]).toEqual([['right'], ['en-US: Finland']]);
  });

  it('plays sounds with the voice off, and says nothing: words alone don’t cut a sound', () => {
    const { aloud, speaker, sounds, timer } = device();
    aloud.voiceOn = false;
    aloud.say('Play again?', 'en-US', 'end');
    const { stops } = sounds;
    aloud.say('Finland', 'en-US');
    expect([aloud.voiceOn, sounds.played, sounds.stops, timer.waiting]).toEqual([false, ['end'], stops, 0]);
    timer.pass(1000);
    expect(speaker.said).toEqual([]);
    aloud.voiceOn = true;
    aloud.say('Norway', 'en-US');
    expect(speaker.said).toEqual(['en-US: Norway']);
  });

  it('cuts only the words when the voice is turned off, also those still waiting', () => {
    const { aloud, speaker, sounds, timer } = device();
    aloud.say('Finland', 'en-US', 'right');
    const before = [sounds.stops, speaker.stops] as const;
    aloud.voiceOn = false;
    expect([sounds.stops, speaker.stops, timer.waiting]).toEqual([before[0], before[1] + 1, 0]);
    timer.pass(200);
    expect(speaker.said).toEqual([]);
  });

  it('cuts only the sound when the sounds are turned off: words waiting are still said', () => {
    const { aloud, speaker, sounds, timer } = device();
    aloud.say('Finland', 'en-US', 'right');
    const before = [sounds.stops, speaker.stops] as const;
    aloud.soundsOn = false;
    expect([sounds.stops, speaker.stops]).toEqual([before[0] + 1, before[1]]);
    timer.pass(200);
    expect(speaker.said).toEqual(['en-US: Finland']);
  });
});

// @vitest-environment node
import { flushPromises } from '@vue/test-utils';
import { PAUSE_MS, type Sound } from '@flags/app';
import { describe, expect, it, vi } from 'vitest';
import { SOUND_FILES, WebAudioSounds, type AudioOut, type SoundFile } from '../../src/infrastructure/sound/WebAudioSounds';

/** A Web Audio context whose decoded sounds are the bytes' first value, and whose sources write down what they do. */
class FakeAudio {
  public state: AudioContextState = 'suspended';
  public readonly destination = {} as AudioDestinationNode;
  public readonly sources: { buffer: AudioBuffer | null; started: boolean; stopped: boolean; onended: (() => void) | null }[] = [];
  public resume = vi.fn(() => {
    this.state = 'running';
    return Promise.resolve();
  });
  public decodeAudioData = (data: ArrayBuffer) =>
    new Uint8Array(data)[0] === 0 ? Promise.reject(new Error('not audio')) : Promise.resolve({ duration: new Uint8Array(data)[0]! } as AudioBuffer);
  public createBufferSource = () => {
    const source = {
      buffer: null as AudioBuffer | null,
      started: false,
      stopped: false,
      onended: null as (() => void) | null,
      connect: vi.fn(),
      start: () => void (source.started = true),
      stop: () => void (source.stopped = true),
    };
    this.sources.push(source);
    return source as unknown as AudioBufferSourceNode;
  };
}

const FILES: Record<Sound, SoundFile> = {
  right: { url: 'r', tailMs: 250 },
  end: { url: 'e', tailMs: 500 },
  turn: { url: 'bad', tailMs: 100 },
  wrong: { url: 'w', tailMs: 200 },
};

async function soundsOn(audio: FakeAudio | null = new FakeAudio()) {
  const page = new EventTarget();
  const asked: string[] = [];
  const load = (url: string) => {
    asked.push(url);
    return Promise.resolve(new Uint8Array([url === 'bad' ? 0 : url.length]).buffer);
  };
  const sounds = new WebAudioSounds(audio as unknown as AudioOut | null, FILES, load, page);
  await flushPromises();
  return { sounds, audio: audio!, page, asked };
}

describe('the game’s sounds', () => {
  it('are bundled with the app, each with a tail early in the pause before the game goes on, so the name after it is heard', () => {
    expect(Object.keys(SOUND_FILES).sort()).toEqual(['end', 'right', 'turn', 'wrong']);
    for (const [sound, { url, tailMs }] of Object.entries(SOUND_FILES)) {
      expect(url).toMatch(/\.mp3$|^data:audio\/mpeg/);
      expect(tailMs).toBeGreaterThan(0);
      // Two thirds of the pause, at least, are left for the name. Nothing follows the end by itself: its words may wait for it.
      if (sound !== 'end') expect(tailMs).toBeLessThanOrEqual(PAUSE_MS / 3);
    }
  });

  it('are loaded once, at the start, and played at once with the time to their tail', async () => {
    const { sounds, audio, asked } = await soundsOn();
    expect(asked).toEqual(['r', 'e', 'bad', 'w']);
    expect(sounds.play('right')).toBe(250);
    expect(audio.sources).toHaveLength(1);
    expect(audio.sources[0]).toMatchObject({ buffer: { duration: 1 }, started: true });
    expect(sounds.play('end')).toBe(500);
    expect(audio.sources[0]!.stopped).toBe(true);
    expect(asked).toHaveLength(4);
  });

  it('skip a sound that couldn’t be loaded, so that words are said at once', async () => {
    const { sounds, audio } = await soundsOn();
    expect(sounds.play('turn')).toBe(0);
    expect(audio.sources).toHaveLength(0);
    const silent = await soundsOn(null);
    expect(silent.sounds.play('right')).toBe(0);
    silent.sounds.stop();
  });

  it('wake the audio at a tap, and at a sound played while it sleeps', async () => {
    const { sounds, audio, page } = await soundsOn();
    page.dispatchEvent(new Event('click'));
    expect(audio.resume).toHaveBeenCalledTimes(1);
    page.dispatchEvent(new Event('click'));
    expect(audio.resume).toHaveBeenCalledTimes(1);
    audio.state = 'interrupted' as AudioContextState;
    sounds.play('right');
    expect(audio.resume).toHaveBeenCalledTimes(2);
  });

  it('stop, and forget a sound that has ended', async () => {
    const { sounds, audio } = await soundsOn();
    sounds.play('right');
    sounds.stop();
    expect(audio.sources[0]!.stopped).toBe(true);
    sounds.play('end');
    audio.sources[1]!.onended!();
    sounds.stop();
    expect(audio.sources[1]!.stopped).toBe(false);
    audio.sources[0]!.onended!();
  });
});

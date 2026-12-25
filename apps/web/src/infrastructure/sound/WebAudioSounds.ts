import type { Sound, SoundPlayer } from '@flags/app';
import end from './files/end.mp3';
import right from './files/right.mp3';
import turn from './files/turn.mp3';
import wrong from './files/wrong.mp3';

/** A sound's file, bundled with the app (`docs/data-sources.md`), and when its tail begins: words may start then, as it rings out. */
export interface SoundFile {
  readonly url: string;
  readonly tailMs: number;
}

export const SOUND_FILES: Readonly<Record<Sound, SoundFile>> = {
  // One steel drum note, 0.62 s, that rings out from 0.1 s.
  right: { url: right, tailMs: 200 },
  // Four steel drum notes rising, and a crowd's applause under them, 3.3 s: it fades from 1.8 s, and words come over it.
  end: { url: end, tailMs: 2000 },
  // A card slid on felt, 0.22 s.
  turn: { url: turn, tailMs: 100 },
  // A quick, low flutter with no tune, 0.14 s.
  wrong: { url: wrong, tailMs: 120 },
};

/** The parts of Web Audio the sounds use. */
export type AudioOut = Pick<AudioContext, 'state' | 'resume' | 'decodeAudioData' | 'createBufferSource' | 'destination'>;

const browserAudio = (): AudioOut | null => (typeof AudioContext === 'undefined' ? null : new AudioContext());
const download = async (url: string): Promise<ArrayBuffer> => (await fetch(url)).arrayBuffer();

/**
 * The game's sounds through Web Audio: each file is fetched and decoded once, at the start, so a tap plays its sound at once. The
 * app's own files, from its own origin: also offline, and in the Android app. A sound not loaded yet, or one that couldn't be, is
 * skipped, and words that follow it are said at once.
 *
 * Browsers start the audio suspended until a tap. Each tap wakes it should it be suspended: also after the app was out of sight.
 */
export class WebAudioSounds implements SoundPlayer {
  private readonly buffers = new Map<Sound, AudioBuffer>();
  private playing: AudioBufferSourceNode | null = null;

  public constructor(
    private readonly audio: AudioOut | null = browserAudio(),
    private readonly files: Readonly<Record<Sound, SoundFile>> = SOUND_FILES,
    load: (url: string) => Promise<ArrayBuffer> = download,
    page: EventTarget = window,
  ) {
    if (audio === null) return;
    for (const [sound, { url }] of Object.entries(files) as [Sound, SoundFile][]) {
      load(url)
        .then((data) => audio.decodeAudioData(data))
        .then(
          (buffer) => void this.buffers.set(sound, buffer),
          () => undefined,
        );
    }
    page.addEventListener('click', () => this.wake(), { capture: true });
  }

  public play(sound: Sound): number {
    this.stop();
    const buffer = this.buffers.get(sound);
    if (this.audio === null || buffer === undefined) return 0;
    this.wake();
    const source = this.audio.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audio.destination);
    source.onended = () => {
      if (this.playing === source) this.playing = null;
    };
    source.start();
    this.playing = source;
    return this.files[sound].tailMs;
  }

  public stop(): void {
    this.playing?.stop();
    this.playing = null;
  }

  private wake(): void {
    if (this.audio !== null && this.audio.state !== 'running') this.audio.resume().catch(() => undefined);
  }
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { BrowserSpeaker, type Synthesis } from '../../src/infrastructure/speech/BrowserSpeaker';

const voice = (lang: string, localService = true, name = lang) => ({ lang, localService, name }) as SpeechSynthesisVoice;

class FakeSynthesis {
  public voices = [voice('en-US'), voice('sv-SE')];
  public readonly lines: SpeechSynthesisUtterance[] = [];
  public readonly cancel = vi.fn();
  public readonly listeners = new Set<unknown>();
  public speak = (line: SpeechSynthesisUtterance) => void this.lines.push(line);
  public getVoices = () => this.voices;
  public addEventListener = (_type: string, listener: unknown) => void this.listeners.add(listener);
  public removeEventListener = (_type: string, listener: unknown) => void this.listeners.delete(listener);
  public get said(): string[] {
    return this.lines.map((line) => line.text);
  }
}

const tap = (page: EventTarget) => page.dispatchEvent(new Event('click'));

function speakerOn(synthesis: FakeSynthesis | null = new FakeSynthesis(), tapped = true) {
  const page = new EventTarget();
  const speaker = new BrowserSpeaker(catalog, synthesis as unknown as Synthesis | null, (text) => ({ text }) as SpeechSynthesisUtterance, page);
  if (tapped) {
    tap(page);
    synthesis?.lines.splice(0);
    speaker.stop();
    synthesis?.cancel.mockClear();
  }
  return { speaker, page, synthesis: synthesis! };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('speaking', () => {
  it('says a line in the language’s voice, a little slower', () => {
    const { speaker, synthesis } = speakerOn();
    speaker.speak('Hej', 'sv');
    expect(synthesis.lines[0]).toMatchObject({ text: 'Hej', lang: 'sv-SE', rate: 0.9, voice: { lang: 'sv-SE' } });
  });

  it('cuts the line being said for a new one, and only then', () => {
    const { speaker, synthesis } = speakerOn();
    speaker.speak('One', 'en-US');
    expect(synthesis.cancel).not.toHaveBeenCalled();
    speaker.speak('Two', 'en-US');
    expect(synthesis.cancel).toHaveBeenCalledOnce();
    // The cut line tells its end late: the new one goes on.
    synthesis.lines[0]!.onend?.({} as SpeechSynthesisEvent);
    speaker.stop();
    expect(synthesis.cancel).toHaveBeenCalledTimes(2);
  });

  it('has nothing to cut once the line ended', () => {
    const { speaker, synthesis } = speakerOn();
    speaker.speak('One', 'en-US');
    synthesis.lines[0]!.onend?.({} as SpeechSynthesisEvent);
    speaker.stop();
    expect(synthesis.cancel).not.toHaveBeenCalled();
  });

  it('tells when a line is over by itself: said, failed or given up, or with no voice to say it', () => {
    const { speaker, synthesis } = speakerOn();
    const over = vi.fn();
    speaker.speak('One', 'en-US', over);
    synthesis.lines[0]!.onend?.({} as SpeechSynthesisEvent);
    expect(over).toHaveBeenCalledTimes(1);
    speaker.speak('Two', 'en-US', over);
    synthesis.lines[1]!.onerror?.({} as SpeechSynthesisErrorEvent);
    expect(over).toHaveBeenCalledTimes(2);
    speaker.speak('Three', 'en-US', over);
    vi.advanceTimersByTime(60_000);
    expect(over).toHaveBeenCalledTimes(3);
    speaker.speak('Hallo', 'de', over);
    speaker.speak(' ', 'en-US', over);
    expect(over).toHaveBeenCalledTimes(5);
  });

  it('tells nothing of a line that was cut: who cuts it knows', () => {
    const { speaker, synthesis } = speakerOn();
    const over = vi.fn();
    speaker.speak('One', 'en-US', over);
    speaker.speak('Two', 'en-US', over);
    synthesis.lines[0]!.onerror?.({} as SpeechSynthesisErrorEvent);
    speaker.stop();
    synthesis.lines[1]!.onerror?.({} as SpeechSynthesisErrorEvent);
    expect(over).not.toHaveBeenCalled();
  });

  it('gives up on a line whose end never comes', () => {
    const { speaker, synthesis } = speakerOn();
    speaker.speak('One', 'en-US');
    vi.advanceTimersByTime(60_000);
    expect(synthesis.cancel).toHaveBeenCalledOnce();
  });

  it('stays silent without a voice for the language, and for no words', () => {
    const { speaker, synthesis } = speakerOn();
    synthesis.voices = [voice('de-DE')];
    speaker.speak('Hello', 'en-US');
    speaker.speak('  ', 'en-US');
    expect(synthesis.said).toEqual([]);
  });

  it('goes by the language alone until the browser lists its voices', () => {
    const { speaker, synthesis } = speakerOn();
    synthesis.voices = [];
    speaker.speak('Hello', 'en-US');
    expect(synthesis.lines[0]).toMatchObject({ text: 'Hello', lang: 'en-US' });
  });

  it('says nothing where the browser can’t speak', () => {
    const { speaker } = speakerOn(null);
    expect(() => speaker.speak('Hello', 'en-US')).not.toThrow();
    expect(speaker.hasVoice('en-US')).toBe(false);
  });
});

describe('before the first tap', () => {
  it('keeps the newest line and says it at the tap', () => {
    const { speaker, page, synthesis } = speakerOn(new FakeSynthesis(), false);
    speaker.speak('One', 'en-US');
    speaker.speak('Two', 'en-US');
    expect(synthesis.said).toEqual([]);
    tap(page);
    expect(synthesis.said).toEqual(['Two']);
  });

  it('forgets a line that was stopped', () => {
    const { speaker, page, synthesis } = speakerOn(new FakeSynthesis(), false);
    speaker.speak('One', 'en-US');
    speaker.stop();
    tap(page);
    expect(synthesis.said).not.toContain('One');
  });

  it('lets what the tapped control says go first', () => {
    const synthesis = new FakeSynthesis();
    const { speaker, page } = speakerOn(synthesis, false);
    speaker.speak('Waiting', 'en-US');
    // The speaker's capturing listener has heard the tap when the control speaks.
    page.addEventListener('click', () => speaker.speak('Control', 'en-US'), { capture: true });
    tap(page);
    expect(synthesis.said).toEqual(['Control']);
  });

  it('tells while a line waits for the tap, so the screen can show where to tap', () => {
    const { speaker, page } = speakerOn(new FakeSynthesis(), false);
    const told = vi.fn();
    speaker.onChange(told);
    expect(speaker.waitsForTap()).toBe(false);
    speaker.speak('One', 'en-US');
    speaker.speak('Two', 'en-US');
    expect([speaker.waitsForTap(), told.mock.calls.length]).toEqual([true, 1]);
    tap(page);
    expect([speaker.waitsForTap(), told.mock.calls.length]).toEqual([false, 2]);
    speaker.speak('Three', 'en-US');
    expect(told).toHaveBeenCalledTimes(2);
  });

  it('stops waiting for the tap with the line that was stopped, and never waits where the browser can’t speak', () => {
    const { speaker } = speakerOn(new FakeSynthesis(), false);
    speaker.speak('One', 'en-US');
    speaker.stop();
    expect(speaker.waitsForTap()).toBe(false);
    const mute = speakerOn(null, false).speaker;
    mute.speak('One', 'en-US');
    expect(mute.waitsForTap()).toBe(false);
  });

  it('says it too at a touch that made no click, as a held control’s, once', () => {
    const { speaker, page, synthesis } = speakerOn(new FakeSynthesis(), false);
    const over = vi.fn();
    speaker.speak('Held', 'en-US', over);
    speaker.letSpeak();
    expect([synthesis.said, speaker.waitsForTap()]).toEqual([['Held'], false]);
    synthesis.lines[0]!.onend?.({} as SpeechSynthesisEvent);
    expect(over).toHaveBeenCalledOnce();
    speaker.letSpeak();
    expect(synthesis.lines).toHaveLength(1);
    // The first click opens the voice as ever, with a silent line.
    tap(page);
    expect(synthesis.lines[1]).toMatchObject({ volume: 0 });
  });

  it('opens the voice with a silent line when nobody has anything to say', () => {
    const { page, synthesis } = speakerOn(new FakeSynthesis(), false);
    tap(page);
    tap(page);
    expect(synthesis.lines).toHaveLength(1);
    expect(synthesis.lines[0]).toMatchObject({ volume: 0 });
  });
});

describe('the device’s voices', () => {
  it('are known once listed', () => {
    const { speaker, synthesis } = speakerOn();
    expect(speaker.hasVoice('sv')).toBe(true);
    synthesis.voices = [voice('en-US')];
    expect(speaker.hasVoice('sv')).toBe(false);
    synthesis.voices = [];
    expect(speaker.hasVoice('sv')).toBeNull();
  });

  it('are the device’s own, or need the network', () => {
    const { speaker, synthesis } = speakerOn();
    synthesis.voices = [voice('en-US'), voice('sv-SE', false)];
    expect([speaker.hasOwnVoice('en-US'), speaker.hasOwnVoice('sv'), speaker.hasOwnVoice('de')]).toEqual([true, false, false]);
    synthesis.voices = [];
    expect(speaker.hasOwnVoice('sv')).toBeNull();
    expect(speakerOn(null).speaker.hasOwnVoice('sv')).toBe(false);
  });

  it('tell when they change, until nobody listens', () => {
    const { speaker, synthesis } = speakerOn();
    const end = speaker.onChange(() => undefined);
    expect(synthesis.listeners.size).toBe(1);
    end();
    expect(synthesis.listeners.size).toBe(0);
  });
});

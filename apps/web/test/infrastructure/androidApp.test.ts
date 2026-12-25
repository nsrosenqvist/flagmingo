import { Capacitor } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answerAndroidBack } from '../../src/infrastructure/androidBack';
import { AndroidSpeaker } from '../../src/infrastructure/speech/AndroidSpeaker';
import { BrowserSpeaker } from '../../src/infrastructure/speech/BrowserSpeaker';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { createSpeaker } from '../../src/infrastructure/speech/createSpeaker';

const phone = { addListener: vi.fn(async () => undefined), list: vi.fn(async () => undefined) };
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'web' }, registerPlugin: () => phone }));

afterEach(() => {
  vi.restoreAllMocks();
  delete window.flagsBack;
});

describe('in the Android app', () => {
  it('the phone’s engine speaks, and the phone’s Back asks the page', () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    expect(createSpeaker(catalog)).toBeInstanceOf(AndroidSpeaker);
    const goBack = vi.fn(() => true);
    answerAndroidBack(goBack, () => 1_000);
    expect(window.flagsBack?.(1_000)).toBe(true);
    expect(goBack).toHaveBeenCalledOnce();
  });

  it('a Back the page reads after the phone stopped waiting closes nothing', () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    const goBack = vi.fn(() => true);
    answerAndroidBack(goBack, () => 1_001);
    expect(window.flagsBack?.(1_000)).toBe(false);
    expect(goBack).not.toHaveBeenCalled();
  });
});

describe('in a browser', () => {
  it('the browser speaks, and Back is the history’s', () => {
    expect(createSpeaker(catalog)).toBeInstanceOf(BrowserSpeaker);
    answerAndroidBack(() => true);
    expect(window.flagsBack).toBeUndefined();
  });
});

import type { DeviceSpeaker } from '../../presentation/services';
import { isAndroidApp } from '../isAndroidApp';
import { AndroidSpeaker } from './AndroidSpeaker';
import { BrowserSpeaker } from './BrowserSpeaker';
import type { SpokenLanguages } from './voices';

/** The device's voice: the phone's speech engine in the Android app, whose WebView has none, and the browser's elsewhere. */
export const createSpeaker = (languages: SpokenLanguages): DeviceSpeaker => (isAndroidApp() ? new AndroidSpeaker(languages) : new BrowserSpeaker(languages));

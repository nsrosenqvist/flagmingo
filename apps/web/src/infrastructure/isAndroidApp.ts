import { Capacitor } from '@capacitor/core';

/** Whether this is the Android app, and not a browser (also one on an Android phone). */
export const isAndroidApp = (): boolean => Capacitor.getPlatform() === 'android';

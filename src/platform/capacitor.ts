import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { Platform } from './types';

/** Native shell (Capacitor). Loaded only inside the app, so the web bundle does not carry it. */
export function createCapacitorPlatform(): Platform {
  return {
    name: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
    storage: {
      async get(key) { return (await Preferences.get({ key })).value; },
      async set(key, value) { await Preferences.set({ key, value }); },
    },
    onPause(listener) { void App.addListener('pause', listener); },
    onResume(listener) { void App.addListener('resume', listener); },
    onBack(handler) { void App.addListener('backButton', () => { if (!handler()) void App.minimizeApp(); }); },
  };
}

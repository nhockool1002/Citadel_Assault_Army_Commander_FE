import type { KeyValueStore, Platform } from './types';

/** localStorage can be missing, full or blocked, so every call is guarded. */
const storage: KeyValueStore = {
  async get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  async set(key, value) { try { localStorage.setItem(key, value); } catch { /* play on without saving */ } },
};

export function createWebPlatform(): Platform {
  return {
    name: 'web',
    storage,
    onPause(listener) {
      document.addEventListener('visibilitychange', () => { if (document.hidden) listener(); });
      window.addEventListener('pagehide', listener);
    },
    onResume(listener) { document.addEventListener('visibilitychange', () => { if (!document.hidden) listener(); }); },
    onBack() { /* the browser's own back button is left alone */ },
  };
}

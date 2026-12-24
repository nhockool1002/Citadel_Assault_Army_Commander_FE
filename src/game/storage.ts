import { createInitialState, type GameState } from './state';

const KEY = 'citadel-assault.save.v1';

/** Local save until the backend exists. Storage can be missing or full, so every access is guarded. */
export function loadState(now: number): GameState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as GameState;
      if (saved && saved.version === 1) return { ...createInitialState(now), ...saved };
    }
  } catch { /* fall through to a new city */ }
  return createInitialState(now);
}

export function saveState(state: GameState): void {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* play on without saving */ }
}

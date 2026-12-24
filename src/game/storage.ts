import type { KeyValueStore } from '../platform';
import { createInitialState, type GameState } from './state';

const KEY = 'citadel-assault.save.v3';

/** Local save until the backend exists. Works against whatever store the platform provides. */
export async function loadState(store: KeyValueStore, now: number): Promise<GameState> {
  try {
    const raw = await store.get(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as GameState;
      if (saved && saved.version === 3) { const fresh = createInitialState(now); return { ...fresh, ...saved, colours: { ...fresh.colours, ...saved.colours } }; }
    }
  } catch { /* unreadable save: start a new city */ }
  return createInitialState(now);
}

export function saveState(store: KeyValueStore, state: GameState): void {
  void store.set(KEY, JSON.stringify(state)).catch(() => { /* play on without saving */ });
}

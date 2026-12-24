import { createInitialState, type GameState } from './state';

/** Where the mock backend keeps a player's city on the device. */
export const SAVE_KEY = 'citadel-assault.save.v3';

/** Accept a stored city, filling in anything a newer version of the game added. Null when it is not a usable save. */
export function normaliseSave(saved: unknown, now: number): GameState | null {
  const s = saved as GameState | null;
  if (!s || typeof s !== 'object' || s.version !== 3) return null;
  const fresh = createInitialState(now);
  return { ...fresh, ...s, colours: { ...fresh.colours, ...s.colours } };
}

export function parseSave(raw: string | null, now: number): GameState | null {
  if (!raw) return null;
  try { return normaliseSave(JSON.parse(raw), now); } catch { return null; }
}

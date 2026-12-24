import { createInitialState, type GameState } from './state';

/** Where the mock backend keeps a player's city on the device. */
export const SAVE_KEY = 'citadel-assault.save.v3';

/** Read a stored city, filling in anything a newer version of the game added. Null when there is none or it is unreadable. */
export function parseSave(raw: string | null, now: number): GameState | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as GameState;
    if (!saved || saved.version !== 3) return null;
    const fresh = createInitialState(now);
    return { ...fresh, ...saved, colours: { ...fresh.colours, ...saved.colours } };
  } catch { return null; }
}

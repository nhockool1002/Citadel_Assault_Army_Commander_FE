import type { Grant } from '../game/city';
import type { CampDef } from '../game/expedition';

/**
 * Everything the game asks a server for. Today a mock answers from JSON files; the real backend
 * only has to implement this interface, and no game or UI code changes.
 */
export interface GameApi {
  /** Bot camps the player can march on, nearest first. */
  listCamps(): Promise<CampDef[]>;
  /** Kim ngân credited to this player: top-ups, event prizes, admin gifts. The game adds each one once. */
  listGrants(): Promise<Grant[]>;
}

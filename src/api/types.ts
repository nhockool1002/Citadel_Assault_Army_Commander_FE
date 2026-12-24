import type { Grant } from '../game/city';
import type { CampDef } from '../game/expedition';
import type { GameState } from '../game/state';
import type { BattleInput } from '../sim/battle';

/** Who is playing. The token goes with every later call. */
export interface Session {
  playerId: string;
  token: string;
  /** True the first time this account signs in: the game then asks for the banner and uniform. */
  firstLogin: boolean;
}

/** A battle the client played, sent for the server to check by running the same simulation. */
export interface BattleClaim {
  kind: 'raid' | 'assault';
  input: BattleInput;
  winner: 'defender' | 'attacker';
  ticks: number;
}

/**
 * Everything the game asks a server for. Today a mock answers from JSON files and the device's
 * storage; the real backend only has to implement this interface (see docs/api.md), and no game
 * or UI code changes.
 */
export interface GameApi {
  /** Sign in with the device's id (later: a real account). Creates the player on first use. */
  signIn(deviceId: string): Promise<Session>;
  /** The server's clock, in ms. Timers (shield, builds, marches) should follow it, not the device's. */
  serverTime(): Promise<number>;
  /** The player's city, or null for a brand-new player. */
  loadCity(session: Session): Promise<GameState | null>;
  saveCity(session: Session, state: GameState): Promise<void>;
  /** Bot camps the player can march on, nearest first. */
  listCamps(session: Session): Promise<CampDef[]>;
  /** Kim ngân credited to this player: top-ups, event prizes, admin gifts. The game adds each one once. */
  listGrants(session: Session): Promise<Grant[]>;
  /** Report a finished battle. The server replays it from the input; `accepted` is false when its result differs. */
  submitBattle(session: Session, claim: BattleClaim): Promise<{ accepted: boolean }>;
}

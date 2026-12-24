import type { Grant } from '../game/city';
import type { Identity } from '../game/data';
import type { CampDef, Picks } from '../game/expedition';
import type { PvpReport, Rival, ScoutReport, Stores } from '../game/pvp';
import type { GameState } from '../game/state';
import type { BattleInput } from '../sim/battle';

export interface Account { id: string; username: string; email: string; displayName: string }

/** Who is playing. The token goes with every later call. */
export interface Session {
  playerId: string;
  token: string;
  refreshToken: string;
  account: Account;
  /** True until this account has chosen its banner and uniform. */
  firstLogin: boolean;
}

export interface RegisterInput { username: string; email: string; password: string; displayName?: string }
export interface LoginInput { login: string; password: string }

/** A refusal from the server that the player can act on. `code` is stable; `message` is ready to show. */
export class ApiError extends Error {
  constructor(readonly code: string, readonly status: number, message: string) { super(message); this.name = 'ApiError'; }
}

/** A battle the client played, sent for the server to check by running the same simulation. */
export interface BattleClaim {
  kind: 'raid' | 'assault';
  input: BattleInput;
  winner: 'defender' | 'attacker';
  ticks: number;
  /** The camp attacked, for an assault. */
  campId?: string;
}

/** Kim ngân as the server holds it, plus the gifts that were just added to it. */
export interface WalletSync { kimNgan: number; claimed: Grant[] }
export interface PremiumPurchase { kimNgan: number; item: string; owned: number }
/** The server's ruling on an attack on another player. `state` is the attacker's city afterwards. */
export interface PvpAttack { input: BattleInput; winner: 'defender' | 'attacker'; ticks: number; loot: Stores; trophies: number; rivalLevel: number; report: PvpReport; state: GameState }
export interface RankEntry { rank: number; id: string; name: string; cityName: string; level: number; trophies: number; me: boolean }
export interface Ranking { top: RankEntry[]; me: RankEntry; reports: PvpReport[] }
export interface IdentityResult { colours: Identity; identityLocked: boolean; tokensLeft: number }

/**
 * Everything the game asks a server for. Today a mock answers from JSON files and the device's
 * storage; the real backend only has to implement this interface (see docs/api.md and
 * docs/api-orders), and no game or UI code changes.
 */
export interface GameApi {
  /** Create an account and sign in. Throws ApiError when the username or email is taken. */
  register(input: RegisterInput): Promise<Session>;
  /** Sign in with username or email, and password. Throws ApiError on bad credentials. */
  login(input: LoginInput): Promise<Session>;
  /** Pick up the sign-in kept on this device (refreshing its token). Null when there is none or it has expired. */
  resume(): Promise<Session | null>;
  logout(session: Session): Promise<void>;
  /** The server's clock, in ms. Timers (shield, builds, marches) should follow it, not the device's. */
  serverTime(): Promise<number>;
  /** The player's city, or null for a brand-new player. */
  loadCity(session: Session): Promise<GameState | null>;
  /** Saves may be batched; `urgent` (app going to the background, signing out) sends at once. */
  saveCity(session: Session, state: GameState, urgent?: boolean): Promise<void>;
  /** Called when the server holds a newer city than this device (played elsewhere): the game must reload. */
  onCityConflict(listener: () => void): void;
  /** Bot camps the player can march on, nearest first. */
  listCamps(session: Session): Promise<CampDef[]>;
  /** Collect any Kim ngân waiting for this player (top-ups, event prizes, admin gifts) and return the balance. */
  syncWallet(session: Session): Promise<WalletSync>;
  /** Buy with Kim ngân. Throws ApiError when the balance is short. */
  buyPremiumItem(session: Session, item: string): Promise<PremiumPurchase>;
  /** Set the banner and uniform: free the first time, one identity token after that. */
  setIdentity(session: Session, pick: Identity): Promise<IdentityResult>;
  /** Other players near this one's strength. */
  listRivals(session: Session): Promise<Rival[]>;
  /** Look at another player's defences before attacking. Rate-limited by the server. */
  scoutPlayer(session: Session, rivalId: string): Promise<ScoutReport>;
  /** Attack another player with these troops. The server fights the battle from its own copy of both cities. */
  attackPlayer(session: Session, rivalId: string, picks: Picks): Promise<PvpAttack>;
  /** The leaderboard, this player's place on it, and recent attacks made and suffered. */
  ranking(session: Session): Promise<Ranking>;
  /** Development only: wipe this player's progress so they start again as a new player. */
  resetPlayer(session: Session): Promise<void>;
  /** Report a finished battle. The server replays it from the input; `accepted` is false when its result differs. */
  submitBattle(session: Session, claim: BattleClaim): Promise<{ accepted: boolean }>;
}

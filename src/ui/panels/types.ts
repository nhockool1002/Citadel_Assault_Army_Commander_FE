import type { Account } from '../../api';
import type { Ranking } from '../../api/types';
import type { PvpReport, Rival, ScoutReport } from '../../game/pvp';
import type { Assets } from '../../engine/assets';
import type { BuildingType, CropKind, Identity } from '../../game/data';
import type { CampDef, Picks } from '../../game/expedition';
import type { GameState } from '../../game/state';
import type { PlantKind } from '../../game/decor';

export type PanelId = 'build' | 'people' | 'army' | 'farm' | 'shop' | 'inventory' | 'quests' | 'treasury' | 'report' | 'world' | 'city' | 'identity' | 'ranking';

/** What the HUD can ask the game to do. */
export interface HostActions {
  zoom(steps: number): void;
  /** Called after any change to the state: save it and bring the map (buildings, walls, colours) up to date. */
  changed(): void;
  startPlacement(type: BuildingType): void;
  /** Choose where a tree from the shop goes; it is paid for when placed. */
  startPlanting(kind: PlantKind): void;
  /** Every soldier shouts (development menu). */
  shout(): void;
  toggleSound(): void;
  confirmPlacement(): void;
  cancelPlacement(): void;
  /** Call the next bot raid in now instead of waiting for it. */
  startRaid(): void;
  skipBattle(): void;
  logout(): void;
  /** These three go to the server, which owns Kim ngân and the banner. Each shows its own result or error. */
  buyPremium(item: string): Promise<void>;
  /** Resolves true when the banner was set. */
  chooseIdentity(pick: Identity): Promise<boolean>;
  refreshWallet(): void;
  /** Move the camera to the farm quarter. */
  showFarm(): void;
  /** Development only: wipe this player's progress and start again. */
  resetPlayer(): void;
  /** Fetch the neighbours, a scout report or the ranking into the UI state. */
  loadRivals(): void;
  scout(rivalId: string): void;
  loadRanking(): void;
  /** Send these troops against another player. The server fights the battle; the game replays it. */
  attackPlayer(rivalId: string, picks: Picks): void;
}

/** Small bits of view state the panels share. */
export interface UiState { /** Which shelf of the shop is showing. */ shopTab: 'plants' | 'poultry' | 'livestock' | 'other'; selectedItem: string | null; selectedCrop: CropKind; /** Troops ticked for the next expedition. */ picks: Picks; /** The banner and uniform being chosen, before they are confirmed. */ identity: Identity;
  /** Other players, as last fetched from the server; null while loading. */
  rivals: Rival[] | null; scouts: Record<string, ScoutReport>; ranking: Ranking | null; pvpReport: PvpReport | null }

export interface PanelContext {
  state: GameState;
  now: number;
  assets: Assets;
  ui: UiState;
  /** Bot camps from the API. */
  camps: CampDef[];
  /** The signed-in player. */
  account: Account;
  host: HostActions;
  toast(message: string): void;
  open(panel: PanelId): void;
  close(): void;
}

export interface PanelDef {
  title: string;
  render(c: PanelContext): string;
  /** Handlers for this panel's `data-action` buttons. */
  actions?: Record<string, (el: HTMLElement, c: PanelContext) => void>;
  onOpen?(c: PanelContext): void;
}

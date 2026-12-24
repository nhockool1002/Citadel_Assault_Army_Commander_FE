import type { Account } from '../../api';
import type { Assets } from '../../engine/assets';
import type { BuildingType, CropKind, Identity } from '../../game/data';
import type { CampDef, Picks } from '../../game/expedition';
import type { GameState } from '../../game/state';

export type PanelId = 'build' | 'people' | 'army' | 'farm' | 'shop' | 'inventory' | 'quests' | 'treasury' | 'report' | 'world' | 'city' | 'identity';

/** What the HUD can ask the game to do. */
export interface HostActions {
  zoom(steps: number): void;
  /** Called after any change to the state: save it and bring the map (buildings, walls, colours) up to date. */
  changed(): void;
  startPlacement(type: BuildingType): void;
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
}

/** Small bits of view state the panels share. */
export interface UiState { selectedItem: string | null; selectedCrop: CropKind; /** Troops ticked for the next expedition. */ picks: Picks; /** The banner and uniform being chosen, before they are confirmed. */ identity: Identity }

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

import type { Assets } from '../../engine/assets';
import type { BuildingType, CropKind } from '../../game/data';
import type { GameState } from '../../game/state';

export type PanelId = 'build' | 'people' | 'army' | 'farm' | 'shop' | 'inventory' | 'quests' | 'treasury' | 'report';

/** What the HUD can ask the game to do. */
export interface HostActions {
  zoom(steps: number): void;
  /** Called after any change to the state: save it and bring the map up to date. */
  changed(): void;
  startPlacement(type: BuildingType): void;
  confirmPlacement(): void;
  cancelPlacement(): void;
  startRaid(): void;
  skipBattle(): void;
}

/** Small bits of view state the panels share. */
export interface UiState { selectedItem: string | null; selectedCrop: CropKind }

export interface PanelContext {
  state: GameState;
  now: number;
  assets: Assets;
  ui: UiState;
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

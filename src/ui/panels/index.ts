import { bump } from '../../game/state';
import { armyPanel } from './army';
import { cityPanel } from './city';
import { identityPanel } from './identity';
import { rankingPanel } from './ranking';
import { worldPanel } from './world';
import { buildPanel } from './build';
import { farmPanel } from './farm';
import { inventoryPanel } from './inventory';
import { peoplePanel } from './people';
import { questsPanel } from './quests';
import { reportPanel } from './report';
import { shopPanel } from './shop';
import { treasuryPanel } from './treasury';
import type { PanelDef, PanelId } from './types';

export const PANELS: Record<PanelId, PanelDef> = {
  build: buildPanel, people: peoplePanel, army: armyPanel, farm: farmPanel, shop: shopPanel,
  inventory: inventoryPanel, quests: questsPanel, treasury: { ...treasuryPanel, onOpen: (c) => bump(c.state, 'openTreasury') }, report: reportPanel, world: worldPanel, city: cityPanel, identity: identityPanel, ranking: rankingPanel,
};

export type { HostActions, PanelContext, PanelDef, PanelId, UiState } from './types';

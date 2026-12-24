import { BUILDINGS, CONSTANTS, WALLS, type BuildingLevel, type BuildingType } from './data';
import { bump, hallLevel, pay, shortfall, type GameState } from './state';

/** Construction rules. Where a building may stand is the world's business (world/placement.ts); cost, levels and timers are decided here. */
export interface Building {
  id: number;
  type: BuildingType;
  level: number;
  /** Far corner of the reserved tiles. */
  x: number;
  y: number;
  /** Timestamp when the current build or upgrade finishes; 0 when nothing is in progress. */
  busyUntil: number;
  /** True during the very first construction: the building gives no benefit yet. */
  fresh: boolean;
}

export const levelDef = (type: BuildingType, level: number): BuildingLevel => BUILDINGS[type].levels[level - 1];
export const countBuilt = (s: GameState, type: BuildingType): number => s.buildings.filter((b) => b.type === type).length;
export const isBusy = (b: { busyUntil: number }, now: number): boolean => b.busyUntil > now;

/** Why a new building of this type cannot be started, or null. */
export function buildBlocker(s: GameState, type: BuildingType): string | null {
  if (countBuilt(s, type) >= BUILDINGS[type].max) return 'Đã đạt số lượng tối đa';
  return shortfall(s, levelDef(type, 1).cost);
}

export function startBuild(s: GameState, type: BuildingType, x: number, y: number, now: number): Building | null {
  if (buildBlocker(s, type)) return null;
  const def = levelDef(type, 1);
  pay(s, def.cost);
  const building: Building = { id: s.nextBuildingId++, type, level: 1, x, y, busyUntil: now + def.buildSec * 1000, fresh: true };
  s.buildings.push(building);
  bump(s, 'build');
  return building;
}

export function upgradeBlocker(s: GameState, b: Building, now: number): string | null {
  if (isBusy(b, now)) return 'Đang thi công';
  if (b.level >= BUILDINGS[b.type].levels.length) return 'Đã đạt cấp tối đa';
  if (b.type !== 'leader_hall' && b.level >= hallLevel(s)) return 'Cần nâng cấp nhà lãnh đạo trước';
  return shortfall(s, levelDef(b.type, b.level + 1).cost);
}

export function startUpgrade(s: GameState, id: number, now: number): boolean {
  const b = s.buildings.find((x) => x.id === id);
  if (!b || upgradeBlocker(s, b, now)) return false;
  const next = levelDef(b.type, b.level + 1);
  pay(s, next.cost);
  b.busyUntil = now + next.buildSec * 1000;
  bump(s, 'build');
  return true;
}

export function wallUpgradeBlocker(s: GameState, now: number): string | null {
  if (isBusy(s.wall, now)) return 'Đang thi công';
  if (s.wall.level >= WALLS.length) return 'Đã đạt vật liệu tốt nhất';
  if (s.wall.level >= hallLevel(s) + 1) return 'Cần nâng cấp nhà lãnh đạo trước';
  return shortfall(s, WALLS[s.wall.level].cost);
}

export function startWallUpgrade(s: GameState, now: number): boolean {
  if (wallUpgradeBlocker(s, now)) return false;
  const next = WALLS[s.wall.level];
  pay(s, next.cost);
  s.wall.busyUntil = now + next.buildSec * 1000;
  bump(s, 'build');
  return true;
}

/** Spend one speed-up item on a building or on the wall (`id` null). */
export function speedUp(s: GameState, id: number | null, now: number): boolean {
  const target = id === null ? s.wall : s.buildings.find((b) => b.id === id);
  const item = CONSTANTS.speedupItem;
  if (!target || !isBusy(target, now) || (s.inventory[item] ?? 0) < 1) return false;
  s.inventory[item]--;
  target.busyUntil -= CONSTANTS.speedupSec * 1000;
  completeConstruction(s, now);
  return true;
}

/** Finish everything whose timer has run out. Returns true when something changed. */
export function completeConstruction(s: GameState, now: number): boolean {
  let changed = false;
  for (const b of s.buildings) {
    if (!b.busyUntil || b.busyUntil > now) continue;
    if (b.fresh) b.fresh = false; else b.level++;
    b.busyUntil = 0; changed = true;
  }
  if (s.wall.busyUntil && s.wall.busyUntil <= now) {
    s.wall.level++; s.wall.busyUntil = 0; s.gateHp = WALLS[s.wall.level - 1].gateHp; changed = true;
  }
  return changed;
}

export const gateMaxHp = (s: GameState): number => WALLS[s.wall.level - 1].gateHp;

/** Stone needed to mend the gate fully. */
export const gateRepairCost = (s: GameState): number => Math.ceil((gateMaxHp(s) - s.gateHp) * CONSTANTS.gateRepairStonePerHp);

/** Mend the gate with a repair kit if there is one, otherwise with stone. */
export function repairGate(s: GameState): 'kit' | 'stone' | null {
  if (s.gateHp >= gateMaxHp(s)) return null;
  const item = CONSTANTS.repairItem;
  if ((s.inventory[item] ?? 0) > 0) { s.inventory[item]--; s.gateHp = gateMaxHp(s); return 'kit'; }
  const stone = gateRepairCost(s);
  if (s.resources.stone < stone) return null;
  s.resources.stone -= stone; s.gateHp = gateMaxHp(s);
  return 'stone';
}

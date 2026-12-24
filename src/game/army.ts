import { BUILDINGS, CONSTANTS, UNITS, UNIT_IDS, type BuildingType, type Cost, type UnitId } from './data';
import { bump, pay, shortfall, type GameState } from './state';

export interface ArmyState {
  units: Record<UnitId, number>;
  /** Training level per unit type, 1–3. */
  levels: Record<UnitId, number>;
  /** One entry per soldier in training, in order. */
  queue: Array<{ unit: UnitId; doneAt: number }>;
}

export const createArmy = (): ArmyState => ({
  units: Object.fromEntries(UNIT_IDS.map((u) => [u, 0])) as Record<UnitId, number>,
  levels: Object.fromEntries(UNIT_IDS.map((u) => [u, 1])) as Record<UnitId, number>,
  queue: [],
});

export const armySize = (s: GameState): number => UNIT_IDS.reduce((sum, u) => sum + s.army.units[u], 0);
/** Level of the player's building of a type, 0 when there is none yet. */
export const buildingLevel = (s: GameState, type: BuildingType): number => s.buildings.find((b) => b.type === type && !b.fresh)?.level ?? 0;
export const barracksLevel = (s: GameState): number => buildingLevel(s, 'barracks');
export const queueCap = (s: GameState): number => { const level = barracksLevel(s); return level ? BUILDINGS.barracks.levels[level - 1].queue ?? 0 : 0; };

/** A unit's fighting numbers at a training level. */
export function unitStats(unit: UnitId, level: number): { hp: number; attack: number } {
  const k = 1 + CONSTANTS.unitUpgrade.statPerLevel * (level - 1);
  return { hp: Math.round(UNITS[unit].hp * k), attack: Math.round(UNITS[unit].attack * k * 10) / 10 };
}

export function trainBlocker(s: GameState, unit: UnitId): string | null {
  const level = barracksLevel(s);
  if (!level) return 'Cần xây nhà luyện binh';
  const need = UNITS[unit];
  if (buildingLevel(s, need.building) < need.level) return `Cần ${BUILDINGS[need.building].name.toLowerCase()} cấp ${need.level}`;
  if (s.army.queue.length + need.batch > queueCap(s)) return s.army.queue.length ? 'Hàng đợi luyện binh đã đầy' : `Hàng đợi chỉ chứa ${queueCap(s)} lính`;
  if (s.idle < need.batch) return `Cần ${need.batch} dân chưa có việc`;
  return shortfall(s, batchCost(unit));
}

/** What one order costs: the unit's price times the number trained together. */
export const batchCost = (unit: UnitId): Cost => Object.fromEntries(Object.entries(UNITS[unit].cost).map(([key, value]) => [key, (value ?? 0) * UNITS[unit].batch])) as Cost;

/**
 * Order one batch (five soldiers, or one siege engine). Each recruit is an idle citizen who leaves
 * the population for good. Training is sequential: each starts when the one before it finishes.
 */
export function train(s: GameState, unit: UnitId, now: number): boolean {
  if (trainBlocker(s, unit)) return false;
  const { batch, trainSec } = UNITS[unit];
  pay(s, batchCost(unit));
  s.idle -= batch;
  for (let i = 0; i < batch; i++) {
    const last = s.army.queue[s.army.queue.length - 1];
    s.army.queue.push({ unit, doneAt: Math.max(now, last?.doneAt ?? 0) + trainSec * 1000 });
  }
  bump(s, 'train', batch);
  return true;
}

export function completeTraining(s: GameState, now: number): boolean {
  let changed = false;
  while (s.army.queue.length && s.army.queue[0].doneAt <= now) { s.army.units[s.army.queue.shift()!.unit]++; changed = true; }
  return changed;
}

/** Spend one speed-up item on the whole training queue. */
export function speedUpTraining(s: GameState, now: number): boolean {
  const item = CONSTANTS.speedupItem;
  if (!s.army.queue.length || (s.inventory[item] ?? 0) < 1) return false;
  s.inventory[item]--;
  for (const q of s.army.queue) q.doneAt -= CONSTANTS.speedupSec * 1000;
  completeTraining(s, now);
  return true;
}

export const upgradeCost = (s: GameState, unit: UnitId): Cost => {
  const base = CONSTANTS.unitUpgrade.cost, level = s.army.levels[unit];
  return { gold: base.gold * level, food: base.food * level };
};

export function unitUpgradeBlocker(s: GameState, unit: UnitId): string | null {
  const level = s.army.levels[unit];
  if (level >= CONSTANTS.unitUpgrade.maxLevel) return 'Đã đạt cấp tối đa';
  const home = UNITS[unit].building;
  if (buildingLevel(s, home) <= level) return `Cần ${BUILDINGS[home].name.toLowerCase()} cấp ${level + 1}`;
  return shortfall(s, upgradeCost(s, unit));
}

export function upgradeUnit(s: GameState, unit: UnitId): boolean {
  if (unitUpgradeBlocker(s, unit)) return false;
  pay(s, upgradeCost(s, unit));
  s.army.levels[unit]++;
  return true;
}

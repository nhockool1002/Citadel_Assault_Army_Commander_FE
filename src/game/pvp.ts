import { simulate, type BattleInput, type BattleResult, type Squad } from '../sim/battle';
import { barracksLevel, unitStats } from './army';
import { PVP, RESOURCE_IDS, UNITS, UNIT_IDS, WALLS, type Identity, type ResourceId, type UnitId } from './data';
import type { Picks } from './expedition';
import { bump, housingCapacity, population, resourceCap, type GameState } from './state';

/**
 * Rules for one player attacking another. The server is the judge: it builds the battle from both
 * cities as it holds them, runs the simulation, and changes both cities. These same functions run
 * in the mock backend, and the Go server follows them (docs/api-orders, batch 2).
 */
export interface Rival { id: string; name: string; cityName: string; level: number; power: number; trophies: number; colours: Identity; shieldUntil: number }
export interface Stores { gold: number; food: number; wood: number; stone: number }
/** What a scout sees of a city. */
export interface ScoutReport { rival: Rival; wallLevel: number; gateHp: number; army: Squad[]; stores: Stores; exposedCivilians: number }
export interface PvpReport {
  id: string; at: number; role: 'attack' | 'defence'; rivalName: string; won: boolean;
  lost: Partial<Record<UnitId, number>>; enemyKilled: number; enemyTotal: number; loot: Stores; trophies: number;
}

/** A rough measure of an army's strength, for matching and ranking. */
export const squadPower = (squads: Squad[]): number => Math.round(squads.reduce((sum, q) => { const s = unitStats(q.unit, q.level); return sum + q.count * (s.hp + s.attack * 5); }, 0) / 10);
export const armySquads = (s: GameState): Squad[] => UNIT_IDS.filter((u) => s.army.units[u] > 0).map((u) => ({ unit: u, level: s.army.levels[u], count: s.army.units[u] }));
export const cityPower = (s: GameState): number => squadPower(armySquads(s));
export const picksToSquads = (s: GameState, picks: Picks): Squad[] => UNIT_IDS.filter((u) => (picks[u] ?? 0) > 0).map((u) => ({ unit: u, level: s.army.levels[u], count: picks[u]! }));
/** What a city looks like to someone scouting it. */
export const defenceOf = (s: GameState): Omit<ScoutReport, 'rival'> => ({
  wallLevel: s.wall.level, gateHp: s.gateHp, army: armySquads(s), exposedCivilians: Math.max(0, population(s) - housingCapacity(s)),
  stores: { gold: Math.floor(s.treasury), food: Math.floor(s.resources.food), wood: Math.floor(s.resources.wood), stone: Math.floor(s.resources.stone) },
});

/** Why this attack cannot be launched, or null. `lastAttackAt` is when this attacker last hit this target. */
export function attackBlocker(attacker: GameState, picks: Picks, target: Rival, lastAttackAt: number, now: number): string | null {
  if (attacker.expedition) return 'Quân đang xuất chinh';
  if (attacker.raid.active) return 'Thành đang bị tấn công';
  if (target.shieldUntil > now) return 'Thành này đang có khiên';
  if (now - lastAttackAt < PVP.sameTargetCooldownMin * 60000) return 'Vừa đánh thành này, chờ thêm';
  if (!UNIT_IDS.some((u) => (picks[u] ?? 0) > 0 && UNITS[u].kind !== 'tower' && UNITS[u].kind !== 'cannon')) return 'Chọn ít nhất một lính';
  if (UNIT_IDS.some((u) => (picks[u] ?? 0) > attacker.army.units[u])) return 'Không đủ quân';
  return null;
}

export function pvpInput(attackers: Squad[], attackerBarracks: number, defence: Omit<ScoutReport, 'rival'>, seed: number): BattleInput {
  const infantry = attackers.reduce((n, q) => n + (UNITS[q.unit].kind === 'infantry' ? q.count : 0), 0);
  return {
    seed, defenders: defence.army, attackers, gateHp: defence.gateHp, cover: WALLS[Math.min(defence.wallLevel, WALLS.length) - 1].cover,
    ram: attackerBarracks >= 2, ladders: Math.max(1, Math.min(3, Math.floor(infantry / 6))), exposedCivilians: defence.exposedCivilians,
  };
}

/** A fifth of what the defender holds, but no more than the surviving soldiers can carry; cut evenly when they cannot. */
export function pvpLoot(stores: Stores, survivors: number): Stores {
  const want: Stores = { gold: Math.floor(stores.gold * PVP.lootShare), food: Math.floor(stores.food * PVP.lootShare), wood: Math.floor(stores.wood * PVP.lootShare), stone: Math.floor(stores.stone * PVP.lootShare) };
  const total = want.gold + want.food + want.wood + want.stone, carry = survivors * PVP.carryPerSoldier, k = total > carry ? carry / total : 1;
  return { gold: Math.floor(want.gold * k), food: Math.floor(want.food * k), wood: Math.floor(want.wood * k), stone: Math.floor(want.stone * k) };
}

/** Trophies the winner takes: more for beating someone ranked above, fewer for someone below. The loser drops a flat amount. */
export function trophyChange(winnerTrophies: number, loserTrophies: number): { win: number; loss: number } {
  const t = PVP.trophies;
  return { win: Math.max(t.winMin, Math.min(t.winMax, Math.round(t.winBase + (loserTrophies - winnerTrophies) / t.gapDivisor))), loss: t.loss };
}

export interface PvpOutcome { result: BattleResult; won: boolean; attackerLost: Partial<Record<UnitId, number>>; defenderLost: Partial<Record<UnitId, number>>; defendersTotal: number; defendersKilled: number; survivors: number; loot: Stores; trophies: { win: number; loss: number } }

/** Run the battle and work out everything that follows from it, without changing anything. */
export function resolvePvp(input: BattleInput, defenderStores: Stores, attackerTrophies: number, defenderTrophies: number): PvpOutcome {
  const result = simulate(input), won = result.winner === 'attacker';
  const attackerLost: PvpOutcome['attackerLost'] = {}, defenderLost: PvpOutcome['defenderLost'] = {};
  let survivors = 0, defendersTotal = 0, defendersKilled = 0;
  for (const u of result.units) {
    if (u.side === 'attacker') { if (!u.alive) attackerLost[u.unit] = (attackerLost[u.unit] ?? 0) + 1; else if (u.kind !== 'tower' && u.kind !== 'cannon') survivors++; }
    else { defendersTotal++; if (!u.alive) { defendersKilled++; defenderLost[u.unit] = (defenderLost[u.unit] ?? 0) + 1; } }
  }
  const trophies = won ? trophyChange(attackerTrophies, defenderTrophies) : trophyChange(defenderTrophies, attackerTrophies);
  return { result, won, attackerLost, defenderLost, defendersTotal, defendersKilled, survivors, loot: won ? pvpLoot(defenderStores, survivors) : { gold: 0, food: 0, wood: 0, stone: 0 }, trophies };
}

/** What the attack does to the attacker's own city: losses, loot, trophies, and the end of the newcomer's shield. */
export function applyAttack(s: GameState, outcome: PvpOutcome, now: number): void {
  for (const u of UNIT_IDS) s.army.units[u] = Math.max(0, s.army.units[u] - (outcome.attackerLost[u] ?? 0));
  s.treasury += outcome.loot.gold;
  for (const id of RESOURCE_IDS) s.resources[id] = Math.max(s.resources[id], Math.min(resourceCap(s, id), s.resources[id] + outcome.loot[id as ResourceId]));
  s.trophies = Math.max(0, s.trophies + (outcome.won ? outcome.trophies.win : -outcome.trophies.loss));
  s.shieldUntil = Math.min(s.shieldUntil, now); // whoever attacks gives up their protection
  if (outcome.won) bump(s, 'winPvp');
}

export const attackerBarracks = (s: GameState): number => barracksLevel(s);

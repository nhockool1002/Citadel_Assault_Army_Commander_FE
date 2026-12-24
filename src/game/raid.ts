import { hash2 } from '../engine/rng';
import { simulate, type BattleInput, type BattleResult } from '../sim/battle';
import { RAIDS, UNIT_IDS, WALLS, type RaidLevel, type UnitId } from './data';
import { completeExpedition } from './expedition';
import { bump, hallLevel, housingCapacity, population, removeCitizens, type GameState } from './state';

/** Bot raids: when they come, what they bring, and what a battle's outcome does to the city. */
export interface RaidReport {
  at: number;
  name: string;
  won: boolean;
  /** Resolved while the player was away. */
  auto: boolean;
  lost: Partial<Record<UnitId, number>>;
  enemyKilled: number;
  enemyTotal: number;
  civiliansLost: number;
  gateDamage: number;
  loot: { gold: number; items: Record<string, number> };
  penalty: { gold: number; food: number };
}

export interface RaidState {
  /** Raids fought so far; also feeds the seed, so every raid is different but reproducible. */
  count: number;
  nextAt: number;
  /** The battle in progress, with its input frozen so the outcome cannot drift while it plays. */
  active: { input: BattleInput; level: number; startedAt: number } | null;
  lastReport: RaidReport | null;
}

/** Bots are one step behind the player: the template for the city's level is built to be beatable. */
export const raidLevelIndex = (s: GameState): number => Math.min(hallLevel(s), RAIDS.levels.length) - 1;
export const raidTemplate = (s: GameState): RaidLevel => RAIDS.levels[raidLevelIndex(s)];
export const raidDue = (s: GameState, now: number): boolean => !s.raid.active && now >= s.raid.nextAt;
export const raidSeed = (s: GameState): number => Math.floor(hash2(Math.floor(s.createdAt / 1000), s.raid.count + 1) * 0x7fffffff);

export function battleInput(s: GameState): BattleInput {
  const template = raidTemplate(s);
  return {
    seed: raidSeed(s),
    defenders: UNIT_IDS.filter((u) => s.army.units[u] > 0).map((u) => ({ unit: u, level: s.army.levels[u], count: s.army.units[u] })),
    attackers: UNIT_IDS.filter((u) => (template.army[u] ?? 0) > 0).map((u) => ({ unit: u, level: 1, count: template.army[u]! })),
    gateHp: s.gateHp, cover: WALLS[s.wall.level - 1].cover, ram: template.ram, ladders: template.ladders,
    exposedCivilians: Math.max(0, population(s) - housingCapacity(s)),
  };
}

/** Start a raid now. Returns the simulated battle for the screen to replay; the state changes only in finishRaid. */
export function beginRaid(s: GameState, now: number): BattleResult | null {
  if (s.raid.active) return null;
  completeExpedition(s, now); // troops that are back by now man the walls
  const input = battleInput(s);
  s.raid.active = { input, level: raidLevelIndex(s), startedAt: now };
  return simulate(input);
}

/** Apply the active raid's outcome: casualties, gate damage, loot or losses. Returns the report. */
export function finishRaid(s: GameState, now: number, auto = false): RaidReport | null {
  const active = s.raid.active;
  if (!active) return null;
  const result = simulate(active.input), template = RAIDS.levels[active.level], won = result.winner === 'defender';
  const lost: Partial<Record<UnitId, number>> = {};
  let enemyKilled = 0, enemyTotal = 0;
  for (const u of result.units) {
    if (u.side === 'attacker') { enemyTotal++; if (!u.alive) enemyKilled++; }
    else if (!u.alive) { lost[u.unit] = (lost[u.unit] ?? 0) + 1; s.army.units[u.unit] = Math.max(0, s.army.units[u.unit] - 1); }
  }
  const civiliansLost = removeCitizens(s, result.civiliansLost), gateDamage = Math.max(0, s.gateHp - result.gateHp);
  s.gateHp = result.gateHp;
  const report: RaidReport = { at: now, name: template.name, won, auto, lost, enemyKilled, enemyTotal, civiliansLost, gateDamage, loot: { gold: 0, items: {} }, penalty: { gold: 0, food: 0 } };
  const roll = hash2(active.input.seed, 77);
  if (won) {
    const [lo, hi] = template.loot.gold;
    report.loot = { gold: lo + Math.floor(roll * (hi - lo + 1)), items: { ...template.loot.items } };
    s.treasury += report.loot.gold;
    for (const [item, n] of Object.entries(report.loot.items)) s.inventory[item] = (s.inventory[item] ?? 0) + n;
    bump(s, 'winRaid');
  } else {
    const share = auto ? 0.5 : 1; // a raid on an absent player costs half
    report.penalty = { gold: Math.floor(s.treasury * RAIDS.lose.goldShare * share), food: Math.floor(s.resources.food * RAIDS.lose.foodShare * share) };
    s.treasury -= report.penalty.gold; s.resources.food -= report.penalty.food;
  }
  const [lo, hi] = RAIDS.intervalMin;
  // The next raid never falls inside the newcomer's shield.
  s.raid = { count: s.raid.count + 1, nextAt: Math.max(now, s.shieldUntil) + (lo + roll * (hi - lo)) * 60000, active: null, lastReport: report };
  s.lastBattle = 'raid';
  return report;
}

/** On coming back: settle a battle that was cut off, and one raid that fell due while away. */
export function settleMissedRaid(s: GameState, now: number): RaidReport | null {
  if (s.raid.active) return finishRaid(s, now, true);
  if (now - s.raid.nextAt < 120000) return null;
  const at = s.raid.nextAt; // fought when it fell due, with whoever was home then
  beginRaid(s, at);
  const report = finishRaid(s, at, true);
  s.raid.nextAt = Math.max(s.raid.nextAt, now + RAIDS.warnSec * 2000); // no second raid the moment the player is back
  return report;
}

/** Share of wins (0–1) the troops now at home would get against the next raid, over a fixed spread of battles. */
export function forecastRaid(s: GameState, trials = 24): number {
  const base = battleInput(s);
  let wins = 0;
  for (let i = 1; i <= trials; i++) if (simulate({ ...base, seed: i * 7919 }).winner === 'defender') wins++;
  return wins / trials;
}

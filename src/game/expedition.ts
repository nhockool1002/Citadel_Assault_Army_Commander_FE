import { hash2 } from '../engine/rng';
import { simulate, type BattleInput, type BattleResult, type Squad } from '../sim/battle';
import { barracksLevel } from './army';
import { RAIDS, RESOURCE_IDS, UNITS, UNIT_IDS, type ResourceId, type UnitId } from './data';
import { bump, resourceCap, type GameState } from './state';

/** A bot camp on the world map. The list comes from the API (mocked for now), so the game never hard-codes it. */
export interface CampDef {
  id: string;
  name: string;
  level: number;
  /** Seconds to march there, and the same to come back. */
  marchSec: number;
  army: Partial<Record<UnitId, number>>;
  gateHp: number;
  cover: number;
  loot: { gold: [number, number]; resources: Partial<Record<ResourceId, number>>; items: Record<string, number> };
  /** Minutes before a beaten camp is rebuilt and can be attacked again. */
  respawnMin: number;
}

export interface ExpeditionReport {
  at: number;
  name: string;
  won: boolean;
  auto: boolean;
  sent: Partial<Record<UnitId, number>>;
  lost: Partial<Record<UnitId, number>>;
  enemyKilled: number;
  enemyTotal: number;
  loot: { gold: number; resources: Partial<Record<ResourceId, number>>; items: Record<string, number> };
}

/** Troops away from the city. They do not defend it until they are back. */
export interface Expedition {
  camp: CampDef;
  squads: Squad[];
  arriveAt: number;
  /** Frozen when the assault starts, so the outcome cannot drift while it plays. */
  input: BattleInput | null;
  /** Set once the battle is over: survivors and loot reach the city at this time. */
  returnAt: number;
  survivors: Partial<Record<UnitId, number>>;
  report: ExpeditionReport | null;
}

export type Picks = Partial<Record<UnitId, number>>;
export const pickedCount = (picks: Picks): number => UNIT_IDS.reduce((n, u) => n + (picks[u] ?? 0), 0);
export const campReadyAt = (s: GameState, camp: CampDef): number => s.camps[camp.id] ?? 0;

/** Why these troops cannot march on this camp now, or null. */
export function expeditionBlocker(s: GameState, camp: CampDef, picks: Picks, now: number): string | null {
  if (s.expedition) return 'Quân đang xuất chinh';
  if (s.raid.active) return 'Thành đang bị tấn công';
  if (campReadyAt(s, camp) > now) return 'Trại vừa bị hạ, chưa dựng lại';
  if (!UNIT_IDS.some((u) => (picks[u] ?? 0) > 0 && UNITS[u].kind !== 'tower' && UNITS[u].kind !== 'cannon')) return 'Chọn ít nhất một lính';
  if (UNIT_IDS.some((u) => (picks[u] ?? 0) > s.army.units[u])) return 'Không đủ quân';
  return null;
}

export function sendExpedition(s: GameState, camp: CampDef, picks: Picks, now: number): boolean {
  if (expeditionBlocker(s, camp, picks, now)) return false;
  const squads: Squad[] = [];
  for (const u of UNIT_IDS) {
    const count = picks[u] ?? 0;
    if (!count) continue;
    s.army.units[u] -= count;
    squads.push({ unit: u, level: s.army.levels[u], count });
  }
  s.expedition = { camp, squads, arriveAt: now + camp.marchSec * 1000, input: null, returnAt: 0, survivors: {}, report: null };
  bump(s, 'expedition');
  return true;
}

export const assaultDue = (s: GameState, now: number): boolean => Boolean(s.expedition && !s.expedition.report && now >= s.expedition.arriveAt);

/** The player's troops are the attackers here. Ladders come with the infantry; a ram needs a level 2 barracks. */
export function assaultInput(s: GameState, e: Expedition): BattleInput {
  const infantry = e.squads.reduce((n, q) => n + (UNITS[q.unit].kind === 'infantry' ? q.count : 0), 0);
  return {
    seed: Math.floor(hash2(Math.floor(s.createdAt / 1000) + 31, s.expeditions + 1) * 0x7fffffff),
    defenders: UNIT_IDS.filter((u) => (e.camp.army[u] ?? 0) > 0).map((u) => ({ unit: u, level: 1, count: e.camp.army[u]! })),
    attackers: e.squads, gateHp: e.camp.gateHp, cover: e.camp.cover,
    ram: barracksLevel(s) >= 2, ladders: Math.max(1, Math.min(3, Math.floor(infantry / 6))), exposedCivilians: 0,
  };
}

/** The troops have arrived: fix the battle's input and return the simulated battle for the screen to replay. */
export function beginAssault(s: GameState): BattleResult | null {
  const e = s.expedition;
  if (!e || e.report) return null;
  e.input ??= assaultInput(s, e);
  return simulate(e.input);
}

/** Work out the battle's outcome and start the march home. Loot and survivors arrive in completeExpedition. */
export function finishAssault(s: GameState, now: number, auto = false): ExpeditionReport | null {
  const e = s.expedition;
  if (!e || e.report) return null;
  e.input ??= assaultInput(s, e);
  const result = simulate(e.input), won = result.winner === 'attacker';
  const sent: Picks = {}, lost: Picks = {}, survivors: Picks = {};
  let enemyKilled = 0, enemyTotal = 0;
  for (const q of e.squads) sent[q.unit] = q.count;
  for (const u of result.units) {
    if (u.side === 'defender') { enemyTotal++; if (!u.alive) enemyKilled++; }
    else if (u.alive) survivors[u.unit] = (survivors[u.unit] ?? 0) + 1;
    else lost[u.unit] = (lost[u.unit] ?? 0) + 1;
  }
  const report: ExpeditionReport = { at: now, name: e.camp.name, won, auto, sent, lost, enemyKilled, enemyTotal, loot: { gold: 0, resources: {}, items: {} } };
  if (won) {
    const [lo, hi] = e.camp.loot.gold;
    report.loot = { gold: lo + Math.floor(hash2(e.input.seed, 77) * (hi - lo + 1)), resources: { ...e.camp.loot.resources }, items: { ...e.camp.loot.items } };
    s.camps[e.camp.id] = now + e.camp.respawnMin * 60000;
    // A beaten camp's neighbours think twice: the next raid on the city is put off.
    s.raid.nextAt = Math.max(s.raid.nextAt, now) + RAIDS.postponeOnCampWinMin * 60000;
    bump(s, 'winCamp');
  }
  e.report = report; e.survivors = survivors; e.returnAt = now + e.camp.marchSec * 1000;
  s.expeditions++; s.expeditionReport = report; s.lastBattle = 'expedition';
  return report;
}

/** Bring a returned expedition home: survivors rejoin the army, loot goes into the stores. Returns true when it did. */
export function completeExpedition(s: GameState, now: number): boolean {
  const e = s.expedition;
  if (!e?.report || now < e.returnAt) return false;
  for (const u of UNIT_IDS) s.army.units[u] += e.survivors[u] ?? 0;
  const loot = e.report.loot;
  s.treasury += loot.gold;
  for (const id of RESOURCE_IDS) if (loot.resources[id]) s.resources[id] = Math.max(s.resources[id], Math.min(resourceCap(s, id), s.resources[id] + loot.resources[id]!));
  for (const [item, n] of Object.entries(loot.items)) s.inventory[item] = (s.inventory[item] ?? 0) + n;
  s.expedition = null;
  return true;
}

/** On coming back to the game: fight a battle that fell due while away. */
export function settleMissedAssault(s: GameState, now: number): ExpeditionReport | null {
  const e = s.expedition;
  if (!e || e.report || now < e.arriveAt + 30000) return null;
  return finishAssault(s, e.arriveAt, true);
}

/** Squads as they would march for these picks, without touching the state. */
const squadsFor = (s: GameState, picks: Picks): Squad[] => UNIT_IDS.filter((u) => (picks[u] ?? 0) > 0).map((u) => ({ unit: u, level: s.army.levels[u], count: picks[u]! }));

/**
 * Share of wins (0–1) these picks would get against a camp, over a fixed spread of battles.
 * An estimate for the player before marching; the real battle uses its own seed.
 */
export function forecastAssault(s: GameState, camp: CampDef, picks: Picks, trials = 24): number {
  const squads = squadsFor(s, picks);
  if (!squads.length) return 0;
  const base = assaultInput(s, { camp, squads, arriveAt: 0, input: null, returnAt: 0, survivors: {}, report: null });
  let wins = 0;
  for (let i = 1; i <= trials; i++) if (simulate({ ...base, seed: i * 7919 }).winner === 'attacker') wins++;
  return wins / trials;
}

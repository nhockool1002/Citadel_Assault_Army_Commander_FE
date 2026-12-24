import type { Plant } from './decor';
import { completeTraining, createArmy, type ArmyState } from './army';
import { completeConstruction, type Building } from './buildings';
import { BUILDINGS, CONSTANTS, DAILY_QUESTS, JOBS, JOB_IDS, NEWBIE_SHIELD_MS, NEW_PLAYER, OFFLINE_CAP_MS, RAIDS, RESOURCES, RESOURCE_IDS, TAX_STORE_CAP, UNIT_IDS, WALLS, type Cost, type Identity, type JobId, type QuestDef, type ResourceId, type Reward } from './data';
import { completeExpedition, type Expedition, type ExpeditionReport } from './expedition';
import { createFarm, tickFarm, type FarmState } from './farm';
import type { RaidState } from './raid';

/**
 * Everything the server will eventually own. Kept as plain JSON and changed only through pure
 * functions, with the clock passed in, so the same code can run on a backend unchanged.
 */
export interface GameState {
  version: 3;
  cityName: string;
  createdAt: number;
  shieldUntil: number;
  lastTick: number;
  treasury: number;
  /** Tax collected by officials, waiting for the player to bring it into the treasury. */
  pendingTax: number;
  resources: Record<ResourceId, number>;
  /** Citizens per job, plus those with nothing assigned. */
  jobs: Record<JobId, number>;
  idle: number;
  /** Progress (0–1) towards the next citizen moving in. */
  growth: number;
  buildings: Building[];
  nextBuildingId: number;
  wall: { level: number; busyUntil: number };
  gateHp: number;
  inventory: Record<string, number>;
  daily: { date: string; counters: Record<string, number>; claimed: string[] };
  farm: FarmState;
  army: ArmyState;
  raid: RaidState;
  /** Wall expansions done so far (index into the land steps). */
  land: number;
  colours: Identity;
  /** Set once the banner and uniform are chosen. After that they change only with a token. */
  identityLocked: boolean;
  /** Premium currency. Only top-ups, events and gifts add to it. */
  kimNgan: number;
  /** Ranking points from fighting other players. Kept by the server. */
  trophies: number;
  /** Trees and bushes bought from the shop and planted in the city. */
  decor: Plant[];
  /** Lifetime counters (same names as the daily ones); they never reset. */
  stats: Record<string, number>;
  /** Index of the newcomer's-guide step the player is on; past the end means finished. */
  tutorialStep: number;
  /** Ids of gifts from the server already added to the balance. */
  grants: string[];
  /** Troops away attacking a camp, if any. */
  expedition: Expedition | null;
  /** Assaults fought so far; feeds the battle seed. */
  expeditions: number;
  /** Camp id → time it can be attacked again. */
  camps: Record<string, number>;
  expeditionReport: ExpeditionReport | null;
  /** Which report the battle screen should show. */
  lastBattle: 'raid' | 'expedition' | 'pvp' | null;
}

export const dayKey = (now: number): string => {
  const d = new Date(now), pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function createInitialState(now: number): GameState {
  const army = createArmy();
  for (const unit of UNIT_IDS) army.units[unit] = NEW_PLAYER.army[unit] ?? 0;
  return {
    version: 3, cityName: NEW_PLAYER.cityName, createdAt: now, shieldUntil: now + NEWBIE_SHIELD_MS, lastTick: now,
    treasury: NEW_PLAYER.treasury, pendingTax: 0, resources: { ...NEW_PLAYER.resources },
    jobs: { ...NEW_PLAYER.jobs }, idle: NEW_PLAYER.idle, growth: 0,
    buildings: NEW_PLAYER.buildings.map((b, i) => ({ id: i + 1, type: b.type, level: b.level, x: b.x, y: b.y, busyUntil: 0, fresh: false })),
    nextBuildingId: NEW_PLAYER.buildings.length + 1,
    wall: { level: 1, busyUntil: 0 }, gateHp: WALLS[0].gateHp,
    inventory: { ...NEW_PLAYER.inventory },
    daily: { date: dayKey(now), counters: {}, claimed: [] },
    farm: createFarm(), army,
    // Bots come on their own, but never while the newcomer's shield is up.
    raid: { count: 0, nextAt: now + NEWBIE_SHIELD_MS + RAIDS.firstAfterMin * 60000, active: null, lastReport: null },
    land: 0, colours: { ...NEW_PLAYER.colours }, identityLocked: false, kimNgan: 0, trophies: 0, decor: [], grants: [], stats: {}, tutorialStep: 0, expedition: null, expeditions: 0, camps: {}, expeditionReport: null, lastBattle: null,
  };
}

export const population = (s: GameState): number => JOB_IDS.reduce((sum, job) => sum + s.jobs[job], s.idle);
/** Buildings count once their first construction is done; an upgrade in progress keeps the old level's benefit. */
const ready = (s: GameState, type: Building['type']): Building[] => s.buildings.filter((b) => b.type === type && !b.fresh);
export const housingCapacity = (s: GameState): number => ready(s, 'house').reduce((sum, b) => sum + (BUILDINGS.house.levels[b.level - 1].capacity ?? 0), 0);
/** The city's level is its leader hall's level. */
export const hallLevel = (s: GameState): number => ready(s, 'leader_hall')[0]?.level ?? 1;
const capMultiplier = (s: GameState): number => { const store = ready(s, 'storehouse')[0]; return store ? BUILDINGS.storehouse.levels[store.level - 1].capMultiplier ?? 1 : 1; };
export const resourceCap = (s: GameState, id: ResourceId): number => RESOURCES[id].cap * capMultiplier(s);
export const taxCap = (s: GameState): number => TAX_STORE_CAP * capMultiplier(s);
export const taxPerMinute = (s: GameState): number => JOB_IDS.reduce((sum, job) => sum + s.jobs[job] * JOBS[job].taxPerMin, 0);
export const yieldPerMinute = (s: GameState, id: ResourceId): number => JOB_IDS.reduce((sum, job) => sum + s.jobs[job] * (JOBS[job].yield[id] ?? 0), 0);
export const shieldRemaining = (s: GameState, now: number): number => Math.max(0, s.shieldUntil - now);

/** What the player is short of for a cost, as a message, or null when affordable. */
export function shortfall(s: GameState, cost: Cost): string | null {
  if ((cost.gold ?? 0) > s.treasury) return 'Không đủ vàng';
  for (const id of RESOURCE_IDS) if ((cost[id] ?? 0) > s.resources[id]) return `Không đủ ${RESOURCES[id].name.toLowerCase()}`;
  return null;
}

export function pay(s: GameState, cost: Cost): void {
  s.treasury -= cost.gold ?? 0;
  for (const id of RESOURCE_IDS) s.resources[id] -= cost[id] ?? 0;
}

/** Move citizens between "idle" and a job. Returns false when there is nobody to move. */
export function assignJob(s: GameState, job: JobId, delta: 1 | -1): boolean {
  if (delta > 0 ? s.idle <= 0 : s.jobs[job] <= 0) return false;
  s.jobs[job] += delta; s.idle -= delta;
  if (delta > 0) bump(s, 'assignJob');
  return true;
}

/** Remove citizens (raid casualties): the idle first, then from the largest job. Returns how many were removed. */
export function removeCitizens(s: GameState, count: number): number {
  let removed = 0;
  while (removed < count && population(s) > 0) {
    if (s.idle > 0) s.idle--;
    else { const job = JOB_IDS.reduce((a, b) => (s.jobs[b] > s.jobs[a] ? b : a)); s.jobs[job]--; }
    removed++;
  }
  return removed;
}

/** Advance the economy to `now`. Safe to call at any interval, including after a long absence. */
export function tick(s: GameState, now: number): void {
  if (dayKey(now) !== s.daily.date) s.daily = { date: dayKey(now), counters: {}, claimed: [] };
  completeConstruction(s, now);
  completeTraining(s, now);
  completeExpedition(s, now);
  const minutes = Math.min(Math.max(0, now - s.lastTick), OFFLINE_CAP_MS) / 60000;
  s.lastTick = now;
  if (minutes <= 0) return;
  s.pendingTax = Math.min(taxCap(s), s.pendingTax + taxPerMinute(s) * minutes);
  for (const id of RESOURCE_IDS) s.resources[id] = Math.min(Math.max(s.resources[id], resourceCap(s, id)), s.resources[id] + yieldPerMinute(s, id) * minutes);
  tickFarm(s, minutes);
  // New citizens move in while there is a free bed and food on the table.
  if (population(s) < housingCapacity(s) && s.resources.food > 0) {
    s.growth += minutes / CONSTANTS.growthMinPerCitizen;
    const arrivals = Math.min(Math.floor(s.growth), housingCapacity(s) - population(s));
    s.idle += arrivals; s.growth -= arrivals;
    if (population(s) >= housingCapacity(s)) s.growth = 0;
  } else s.growth = 0;
}

export function bump(s: GameState, counter: string, amount = 1): void {
  s.daily.counters[counter] = (s.daily.counters[counter] ?? 0) + amount;
  s.stats[counter] = (s.stats[counter] ?? 0) + amount;
}

/** Move waiting tax into the treasury. Returns the whole gold collected. */
export function collectTax(s: GameState): number {
  const amount = Math.floor(s.pendingTax);
  if (amount <= 0) return 0;
  s.pendingTax -= amount; s.treasury += amount;
  bump(s, 'collectTax'); bump(s, 'taxCollected', amount);
  return amount;
}

export function questProgress(s: GameState, quest: QuestDef): number {
  const value = 'counter' in quest.source ? s.daily.counters[quest.source.counter] ?? 0 : s.treasury;
  return Math.min(quest.target, Math.floor(value));
}

export const questState = (s: GameState, quest: QuestDef): 'claimed' | 'ready' | 'open' =>
  s.daily.claimed.includes(quest.id) ? 'claimed' : questProgress(s, quest) >= quest.target ? 'ready' : 'open';

export const claimableQuests = (s: GameState): number => DAILY_QUESTS.filter((q) => questState(s, q) === 'ready').length;

export function grant(s: GameState, reward: Reward): void {
  if (reward.kind === 'gold') s.treasury += reward.amount;
  else if (reward.kind === 'resource') s.resources[reward.id] = Math.max(s.resources[reward.id], Math.min(resourceCap(s, reward.id), s.resources[reward.id] + reward.amount));
  else s.inventory[reward.id] = (s.inventory[reward.id] ?? 0) + reward.amount;
}

export function claimQuest(s: GameState, questId: string): boolean {
  const quest = DAILY_QUESTS.find((q) => q.id === questId);
  if (!quest || questState(s, quest) !== 'ready') return false;
  s.daily.claimed.push(quest.id); grant(s, quest.reward);
  return true;
}

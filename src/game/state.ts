import { createFarm, tickFarm, type FarmState } from './farm';
import { DAILY_QUESTS, HOUSE_CAPACITY, JOBS, NEWBIE_SHIELD_MS, OFFLINE_CAP_MS, RESOURCES, TAX_STORE_CAP, type JobId, type QuestDef, type ResourceId, type Reward } from './data';

/**
 * Everything the server will eventually own. Kept as plain JSON and changed only through the pure
 * functions below, with the clock passed in, so the same code can run on a backend unchanged.
 */
export interface GameState {
  version: 1;
  cityName: string;
  level: number;
  createdAt: number;
  shieldUntil: number;
  lastTick: number;
  treasury: number;
  /** Tax collected by officials, waiting for the player to bring it into the treasury. */
  pendingTax: number;
  resources: Record<ResourceId, number>;
  jobs: Record<JobId, number>;
  houses: number;
  inventory: Record<string, number>;
  daily: { date: string; counters: Record<string, number>; claimed: string[] };
  farm: FarmState;
}

export const dayKey = (now: number): string => {
  const d = new Date(now), pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function createInitialState(now: number): GameState {
  return {
    version: 1, cityName: 'Thành mới', level: 1, createdAt: now, shieldUntil: now + NEWBIE_SHIELD_MS, lastTick: now,
    treasury: 100, pendingTax: 0, resources: { food: 50, wood: 30, stone: 10 },
    jobs: { fisher: 3, farmer: 3, hunter: 2 }, houses: 3,
    inventory: { speedup_5m: 2, repair_kit: 1, seed_bag: 3, fish_basket: 2, hide: 4, banner: 1 },
    daily: { date: dayKey(now), counters: {}, claimed: [] },
    farm: createFarm(),
  };
}

export const population = (s: GameState): number => s.jobs.fisher + s.jobs.farmer + s.jobs.hunter;
export const housingCapacity = (s: GameState): number => s.houses * HOUSE_CAPACITY;
export const taxPerMinute = (s: GameState): number => (Object.keys(JOBS) as JobId[]).reduce((sum, job) => sum + s.jobs[job] * JOBS[job].taxPerMin, 0);
export const foodPerMinute = (s: GameState): number => (Object.keys(JOBS) as JobId[]).reduce((sum, job) => sum + s.jobs[job] * JOBS[job].foodPerMin, 0);
export const shieldRemaining = (s: GameState, now: number): number => Math.max(0, s.shieldUntil - now);

/** Advance the economy to `now`. Safe to call at any interval, including after a long absence. */
export function tick(s: GameState, now: number): void {
  if (dayKey(now) !== s.daily.date) s.daily = { date: dayKey(now), counters: {}, claimed: [] };
  const minutes = Math.min(Math.max(0, now - s.lastTick), OFFLINE_CAP_MS) / 60000;
  s.lastTick = now;
  if (minutes <= 0) return;
  s.pendingTax = Math.min(TAX_STORE_CAP, s.pendingTax + taxPerMinute(s) * minutes);
  s.resources.food = Math.min(RESOURCES.food.cap, s.resources.food + foodPerMinute(s) * minutes);
  tickFarm(s, minutes);
}

export function bump(s: GameState, counter: string, amount = 1): void {
  s.daily.counters[counter] = (s.daily.counters[counter] ?? 0) + amount;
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
  else if (reward.kind === 'resource') s.resources[reward.id] = Math.min(RESOURCES[reward.id].cap, s.resources[reward.id] + reward.amount);
  else s.inventory[reward.id] = (s.inventory[reward.id] ?? 0) + reward.amount;
}

export function claimQuest(s: GameState, questId: string): boolean {
  const quest = DAILY_QUESTS.find((q) => q.id === questId);
  if (!quest || questState(s, quest) !== 'ready') return false;
  s.daily.claimed.push(quest.id); grant(s, quest.reward);
  return true;
}

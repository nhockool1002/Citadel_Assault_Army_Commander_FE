import { ANIMALS, CROPS, FARM_LIMITS, POULTRY_RESALE, SELL_PRICES, type AnimalKind, type CropKind } from './data';
import { bump, resourceCap, type GameState } from './state';

/** Farm rules. Pure functions over the game state, with the clock passed in, like the rest of game/. */
export interface FarmAnimal {
  id: number;
  kind: AnimalKind;
  /** Livestock only. */
  kg: number;
  /** Poultry only: whole eggs waiting to be collected, plus progress towards the next one. */
  eggs: number;
  eggProgress: number;
}

export interface FarmPlot {
  crop: CropKind | null;
  plantedAt: number;
}

export interface FarmState {
  nextId: number;
  animals: FarmAnimal[];
  plots: FarmPlot[];
}

export const createFarm = (): FarmState => ({
  nextId: 1, animals: [], plots: Array.from({ length: FARM_LIMITS.plots }, () => ({ crop: null, plantedAt: 0 })),
});

export const countOf = (s: GameState, type: 'poultry' | 'livestock'): number => s.farm.animals.filter((a) => ANIMALS[a.kind].type === type).length;
export const feedPerHour = (s: GameState): number => s.farm.animals.reduce((sum, a) => sum + ANIMALS[a.kind].feedPerHour, 0);
export const eggsWaiting = (s: GameState): number => s.farm.animals.reduce((sum, a) => sum + a.eggs, 0);

/** What a sale would pay right now: livestock by the kilogram, poultry at a share of the shop price. */
export function saleValue(animal: FarmAnimal): number {
  const def = ANIMALS[animal.kind];
  return def.weight ? Math.floor(Math.floor(animal.kg) * def.weight.goldPerKg) : Math.floor(def.price * POULTRY_RESALE);
}

/** Why a purchase is refused, or null when it can go ahead. */
export function buyBlocker(s: GameState, kind: AnimalKind): string | null {
  const def = ANIMALS[kind];
  if (countOf(s, def.type) >= FARM_LIMITS[def.type]) return def.type === 'poultry' ? 'Chuồng gia cầm đã đầy' : 'Chuồng gia súc đã đầy';
  if (s.treasury < def.price) return 'Không đủ vàng';
  return null;
}

export function buyAnimal(s: GameState, kind: AnimalKind): boolean {
  if (buyBlocker(s, kind)) return false;
  const def = ANIMALS[kind];
  s.treasury -= def.price;
  s.farm.animals.push({ id: s.farm.nextId++, kind, kg: def.weight?.startKg ?? 0, eggs: 0, eggProgress: 0 });
  bump(s, 'buyAnimal');
  return true;
}

/** Sell one animal. Returns the gold paid, 0 when the id is unknown. */
export function sellAnimal(s: GameState, id: number): number {
  const index = s.farm.animals.findIndex((a) => a.id === id);
  if (index < 0) return 0;
  const gold = saleValue(s.farm.animals[index]);
  s.farm.animals.splice(index, 1);
  s.treasury += gold;
  return gold;
}

/** Move every waiting egg into the inventory. Returns how many were collected. */
/** Pick up one egg from one bird. Returns the item it became, or null when that bird has none. */
export function collectEgg(s: GameState, animalId: number): string | null {
  const a = s.farm.animals.find((x) => x.id === animalId), item = a ? ANIMALS[a.kind].egg?.item : undefined;
  if (!a || !item || a.eggs < 1) return null;
  a.eggs--; s.inventory[item] = (s.inventory[item] ?? 0) + 1;
  bump(s, 'eggsCollected');
  return item;
}

export function collectEggs(s: GameState): number {
  let total = 0;
  for (const a of s.farm.animals) {
    const item = ANIMALS[a.kind].egg?.item;
    if (!item || !a.eggs) continue;
    s.inventory[item] = (s.inventory[item] ?? 0) + a.eggs;
    total += a.eggs; a.eggs = 0;
  }
  if (total) bump(s, 'eggsCollected', total);
  return total;
}

/** Sell all of one product from the inventory. Returns the gold paid. */
export function sellProduce(s: GameState, item: string): number {
  const count = s.inventory[item] ?? 0, price = SELL_PRICES[item];
  if (!count || !price) return 0;
  s.inventory[item] = 0;
  s.treasury += count * price;
  return count * price;
}

export function plantCrop(s: GameState, plot: number, crop: CropKind, now: number): boolean {
  const target = s.farm.plots[plot];
  if (!target || target.crop || s.treasury < CROPS[crop].seedPrice) return false;
  s.treasury -= CROPS[crop].seedPrice;
  target.crop = crop; target.plantedAt = now;
  return true;
}

/** 0–1 growth of a plot; 1 means ready to harvest. */
export function cropProgress(plot: FarmPlot, now: number): number {
  if (!plot.crop) return 0;
  return Math.max(0, Math.min(1, (now - plot.plantedAt) / (CROPS[plot.crop].growMin * 60000)));
}

/** Harvest a ripe plot into the food store. Returns the food gained. */
export function harvestCrop(s: GameState, plot: number, now: number): number {
  const target = s.farm.plots[plot];
  if (!target?.crop || cropProgress(target, now) < 1) return 0;
  const food = CROPS[target.crop].food;
  s.resources.food = Math.max(s.resources.food, Math.min(resourceCap(s, 'food'), s.resources.food + food));
  target.crop = null; target.plantedAt = 0;
  bump(s, 'harvest');
  return food;
}

/**
 * Advance animals by `minutes`. They eat from the food store first; if it runs short, growth and
 * laying slow down in proportion, so a starving farm simply stalls instead of losing animals.
 */
export function tickFarm(s: GameState, minutes: number): void {
  if (minutes <= 0 || !s.farm.animals.length) return;
  const need = (feedPerHour(s) * minutes) / 60;
  const fed = need > 0 ? Math.min(1, s.resources.food / need) : 1;
  s.resources.food = Math.max(0, s.resources.food - need * fed);
  for (const a of s.farm.animals) {
    const def = ANIMALS[a.kind];
    if (def.weight) a.kg = Math.min(def.weight.maxKg, a.kg + (def.weight.kgPerHour * minutes * fed) / 60);
    if (def.egg && a.eggs < FARM_LIMITS.eggsPerBird) {
      a.eggProgress += (minutes * fed) / def.egg.everyMin;
      const laid = Math.min(FARM_LIMITS.eggsPerBird - a.eggs, Math.floor(a.eggProgress));
      a.eggs += laid; a.eggProgress -= laid;
      if (a.eggs >= FARM_LIMITS.eggsPerBird) a.eggProgress = 0;
    }
  }
}

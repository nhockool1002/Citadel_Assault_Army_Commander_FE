/** Static game data. Numbers here are first-pass placeholders to be tuned once the loop is playable. */
export type ResourceId = 'food' | 'wood' | 'stone';
export type JobId = 'fisher' | 'farmer' | 'hunter';

export const RESOURCES: Record<ResourceId, { name: string; icon: string; cap: number }> = {
  food: { name: 'Lương thực', icon: 'food', cap: 500 },
  wood: { name: 'Gỗ', icon: 'wood', cap: 300 },
  stone: { name: 'Đá', icon: 'stone', cap: 300 },
};

/** What one citizen in a job yields per minute. */
export const JOBS: Record<JobId, { name: string; place: string; taxPerMin: number; foodPerMin: number }> = {
  fisher: { name: 'Đánh cá', place: 'Sông, hồ', taxPerMin: 0.6, foodPerMin: 1 },
  farmer: { name: 'Trồng trọt', place: 'Ruộng vườn', taxPerMin: 0.5, foodPerMin: 2 },
  hunter: { name: 'Săn bắn', place: 'Rừng ngoài thành', taxPerMin: 0.8, foodPerMin: 0.5 },
};

export interface ItemDef { name: string; icon: string; description: string }
export const ITEMS: Record<string, ItemDef> = {
  speedup_5m: { name: 'Lệnh tăng tốc 5 phút', icon: 'hourglass', description: 'Rút ngắn 5 phút cho một công trình đang xây hoặc một đợt luyện binh.' },
  repair_kit: { name: 'Bộ sửa tường', icon: 'hammer', description: 'Phục hồi một đoạn tường thành bị hư hại.' },
  seed_bag: { name: 'Túi hạt giống', icon: 'seed', description: 'Tăng sản lượng trồng trọt trong 1 giờ.' },
  fish_basket: { name: 'Giỏ cá', icon: 'fish', description: 'Đổi lấy 20 lương thực.' },
  hide: { name: 'Da thú', icon: 'hide', description: 'Nguyên liệu làm giáp nhẹ cho binh lính.' },
  banner: { name: 'Cờ hiệu', icon: 'flag', description: 'Cắm ở cổng thành. Sau này dùng để đổi màu cờ của bạn.' },
};

export type Reward =
  | { kind: 'gold'; amount: number }
  | { kind: 'resource'; id: ResourceId; amount: number }
  | { kind: 'item'; id: string; amount: number };

export interface QuestDef {
  id: string;
  title: string;
  target: number;
  /** Counter in the daily record, or a live value read from the state. */
  source: { counter: string } | { value: 'treasury' };
  reward: Reward;
}

export const DAILY_QUESTS: QuestDef[] = [
  { id: 'collect_tax_3', title: 'Thu thuế 3 lần', target: 3, source: { counter: 'collectTax' }, reward: { kind: 'gold', amount: 60 } },
  { id: 'earn_100', title: 'Thu về 100 vàng tiền thuế', target: 100, source: { counter: 'taxCollected' }, reward: { kind: 'resource', id: 'wood', amount: 30 } },
  { id: 'treasury_300', title: 'Ngân khố đạt 300 vàng', target: 300, source: { value: 'treasury' }, reward: { kind: 'resource', id: 'stone', amount: 20 } },
  { id: 'open_inventory', title: 'Kiểm kho đồ', target: 1, source: { counter: 'openInventory' }, reward: { kind: 'item', id: 'speedup_5m', amount: 1 } },
  { id: 'open_treasury', title: 'Xem sổ ngân khố', target: 1, source: { counter: 'openTreasury' }, reward: { kind: 'resource', id: 'food', amount: 40 } },
];

export const HOUSE_CAPACITY = 5;
export const TAX_STORE_CAP = 200;
export const NEWBIE_SHIELD_MS = 24 * 60 * 60 * 1000;
/** Offline progress stops counting after this long. */
export const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000;

export function rewardLabel(reward: Reward): string {
  if (reward.kind === 'gold') return `${reward.amount} vàng`;
  if (reward.kind === 'resource') return `${reward.amount} ${RESOURCES[reward.id].name.toLowerCase()}`;
  return `${reward.amount} × ${ITEMS[reward.id].name}`;
}

/* ---------- Farm: livestock, poultry and crops ---------- */
export type AnimalKind = 'chicken' | 'duck' | 'goose' | 'pig' | 'goat' | 'cow' | 'buffalo';
export type CropKind = 'rice' | 'corn' | 'cabbage' | 'sweet_potato';

export interface AnimalDef {
  name: string;
  type: 'poultry' | 'livestock';
  /** Shop price in gold. */
  price: number;
  /** Food eaten per hour. Without food an animal neither grows nor lays. */
  feedPerHour: number;
  /** Poultry: the egg item it lays and how often. */
  egg?: { item: string; everyMin: number };
  /** Livestock: weight when bought, weight when full-grown, growth and the price paid per kg. */
  weight?: { startKg: number; maxKg: number; kgPerHour: number; goldPerKg: number };
}

export const ANIMALS: Record<AnimalKind, AnimalDef> = {
  chicken: { name: 'Gà', type: 'poultry', price: 30, feedPerHour: 2, egg: { item: 'egg_chicken', everyMin: 20 } },
  duck: { name: 'Vịt', type: 'poultry', price: 40, feedPerHour: 2.5, egg: { item: 'egg_duck', everyMin: 25 } },
  goose: { name: 'Ngỗng', type: 'poultry', price: 70, feedPerHour: 4, egg: { item: 'egg_goose', everyMin: 45 } },
  pig: { name: 'Lợn', type: 'livestock', price: 120, feedPerHour: 8, weight: { startKg: 20, maxKg: 110, kgPerHour: 6, goldPerKg: 3 } },
  goat: { name: 'Dê', type: 'livestock', price: 150, feedPerHour: 5, weight: { startKg: 15, maxKg: 60, kgPerHour: 3, goldPerKg: 5 } },
  cow: { name: 'Bò', type: 'livestock', price: 400, feedPerHour: 12, weight: { startKg: 80, maxKg: 450, kgPerHour: 12, goldPerKg: 2.5 } },
  buffalo: { name: 'Trâu', type: 'livestock', price: 480, feedPerHour: 14, weight: { startKg: 90, maxKg: 550, kgPerHour: 12, goldPerKg: 2.4 } },
};

export const CROPS: Record<CropKind, { name: string; seedPrice: number; growMin: number; food: number }> = {
  cabbage: { name: 'Rau cải', seedPrice: 4, growMin: 15, food: 18 },
  rice: { name: 'Lúa', seedPrice: 5, growMin: 30, food: 40 },
  corn: { name: 'Ngô', seedPrice: 8, growMin: 45, food: 70 },
  sweet_potato: { name: 'Khoai lang', seedPrice: 6, growMin: 60, food: 100 },
};

/** Gold paid by the shop for one of each farm product. */
export const SELL_PRICES: Record<string, number> = { egg_chicken: 3, egg_duck: 4, egg_goose: 8 };

export const FARM_LIMITS = { poultry: 8, livestock: 4, plots: 6, eggsPerBird: 5 };
/** A bird sold back to the shop fetches this share of its price. */
export const POULTRY_RESALE = 0.5;

Object.assign(ITEMS, {
  egg_chicken: { name: 'Trứng gà', icon: 'egg', description: 'Bán ở cửa hàng lấy 3 vàng mỗi quả.' },
  egg_duck: { name: 'Trứng vịt', icon: 'egg', description: 'Bán ở cửa hàng lấy 4 vàng mỗi quả.' },
  egg_goose: { name: 'Trứng ngỗng', icon: 'egg', description: 'Bán ở cửa hàng lấy 8 vàng mỗi quả.' },
});

DAILY_QUESTS.push(
  { id: 'buy_animal', title: 'Mua 1 vật nuôi ở cửa hàng', target: 1, source: { counter: 'buyAnimal' }, reward: { kind: 'resource', id: 'food', amount: 60 } },
  { id: 'collect_eggs_5', title: 'Nhặt 5 quả trứng', target: 5, source: { counter: 'eggsCollected' }, reward: { kind: 'gold', amount: 40 } },
);

/** Everything that has a number in the real-time game: units, buildings, colours, bot levels. Times are in ticks (20 a second). */
export const TICKS_PER_SEC = 20;
export type UnitType = 'cart' | 'militia' | 'spearman' | 'archer' | 'shield' | 'cavalry' | 'ram' | 'cannon';
export type BuildingType = 'hall' | 'house' | 'storehouse' | 'barracks' | 'stable' | 'workshop' | 'tower';
export interface Cost { gold: number; wood: number }

export interface UnitDef {
  name: string; hp: number; damage: number; /** Reach in tiles. */ range: number; /** Ticks between blows. */ cooldown: number; /** Tiles per tick. */ speed: number;
  sight: number; cost: Cost; time: number; pop: number; from: BuildingType; needs?: BuildingType;
  /** Damage multiplier against buildings (default 0.5: blades are poor at knocking down walls). */ vsBuilding?: number; vsUnit?: number; vsCavalry?: number;
  /** Radius of the blast, for the cannon. */ splash?: number; /** Share of arrow and shot damage taken. */ missileArmour?: number; ranged?: boolean; hint: string;
}
export const UNITS: Record<UnitType, UnitDef> = {
  cart: { name: 'Xe thồ', hp: 70, damage: 0, range: 0, cooldown: 0, speed: 0.085, sight: 5, cost: { gold: 60, wood: 0 }, time: 200, pop: 1, from: 'hall', hint: 'Khai thác vàng và gỗ, chở về nhà lãnh đạo hoặc nhà kho.' },
  militia: { name: 'Dân binh', hp: 70, damage: 8, range: 0.9, cooldown: 20, speed: 0.08, sight: 6, cost: { gold: 40, wood: 0 }, time: 120, pop: 1, from: 'barracks', hint: 'Rẻ, ra nhanh, yếu.' },
  spearman: { name: 'Giáo binh', hp: 105, damage: 12, range: 1.2, cooldown: 22, speed: 0.075, sight: 6, cost: { gold: 60, wood: 15 }, time: 160, pop: 1, from: 'barracks', vsCavalry: 1.9, hint: 'Khắc kỵ binh.' },
  archer: { name: 'Cung thủ', hp: 55, damage: 9, range: 5.5, cooldown: 28, speed: 0.08, sight: 7.5, cost: { gold: 50, wood: 30 }, time: 170, pop: 1, from: 'barracks', ranged: true, hint: 'Bắn xa, máu mỏng.' },
  shield: { name: 'Khiên binh', hp: 190, damage: 9, range: 0.9, cooldown: 24, speed: 0.062, sight: 6, cost: { gold: 90, wood: 25 }, time: 220, pop: 1, from: 'barracks', needs: 'stable', missileArmour: 0.45, hint: 'Trâu, chặn tên rất tốt.' },
  cavalry: { name: 'Kỵ binh', hp: 170, damage: 19, range: 1.1, cooldown: 22, speed: 0.14, sight: 8, cost: { gold: 130, wood: 20 }, time: 260, pop: 2, from: 'stable', hint: 'Nhanh, mạnh, sợ giáo.' },
  ram: { name: 'Xe húc', hp: 380, damage: 70, range: 1.1, cooldown: 50, speed: 0.05, sight: 5, cost: { gold: 120, wood: 140 }, time: 320, pop: 3, from: 'workshop', vsBuilding: 1, vsUnit: 0.1, missileArmour: 0.3, hint: 'Phá công trình, gần như vô hại với lính.' },
  cannon: { name: 'Pháo hồng y', hp: 110, damage: 55, range: 8, cooldown: 80, speed: 0.045, sight: 9, cost: { gold: 220, wood: 90 }, time: 400, pop: 3, from: 'workshop', vsBuilding: 1.8, splash: 1.3, ranged: true, hint: 'Bắn rất xa, nổ lan, chậm.' },
};
export const UNIT_TYPES = Object.keys(UNITS) as UnitType[];

export interface BuildingDef {
  name: string; hp: number; cost: Cost; time: number; size: [number, number]; sight: number; sprite: string; /** Draw the sprite at this scale (the tower borrows a bigger picture). */ scale?: number;
  /** Other looks the player may pick before placing (same building, different picture). */ looks?: string[];
  /** Gold its townsfolk pay in tax every two seconds. */ tax?: number;
  needs?: BuildingType; /** People this building houses. */ pop?: number; /** Carts unload here. */ depot?: boolean;
  attack?: { damage: number; range: number; cooldown: number }; hint: string;
}
export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  hall: { name: 'Nhà lãnh đạo', hp: 2600, cost: { gold: 600, wood: 350 }, time: 900, size: [4, 5], sight: 10, sprite: 'leader_hall_1', looks: ['leader_hall_1', 'leader_hall_2', 'leader_hall_3'], tax: 3, pop: 10, depot: true, hint: 'Trung tâm căn cứ: ra xe thồ, nhận tài nguyên. Đặt được cả ở nơi quân bạn đang đứng để lập căn cứ mới.' },
  house: { name: 'Nhà dân', hp: 520, cost: { gold: 60, wood: 50 }, time: 200, size: [4, 4], sight: 5, sprite: 'house_1_a', looks: ['house_1_a', 'house_1_b', 'house_1_c', 'house_2_a', 'house_2_b', 'house_3_a', 'house_3_b'], tax: 2, pop: 10, hint: 'Thêm 10 chỗ quân. Dân trong nhà làm ăn và nộp thuế: mỗi nhà thêm 60 vàng mỗi phút.' },
  storehouse: { name: 'Nhà kho', hp: 900, cost: { gold: 120, wood: 60 }, time: 300, size: [6, 4], sight: 5, sprite: 'storehouse_1', looks: ['storehouse_1', 'storehouse_2', 'storehouse_3'], depot: true, hint: 'Điểm nhận tài nguyên: đặt gần mỏ và rừng để xe thồ đi ngắn hơn.' },
  barracks: { name: 'Nhà luyện binh', hp: 1250, cost: { gold: 150, wood: 90 }, time: 400, size: [8, 4], sight: 6, sprite: 'barracks_1', looks: ['barracks_1', 'barracks_2', 'barracks_3'], hint: 'Ra bộ binh và cung thủ.' },
  stable: { name: 'Chuồng ngựa', hp: 1000, cost: { gold: 200, wood: 130 }, time: 500, size: [5, 4], sight: 6, sprite: 'stable_1', looks: ['stable_1', 'stable_2', 'stable_3'], needs: 'barracks', hint: 'Ra kỵ binh; mở khoá khiên binh.' },
  workshop: { name: 'Xưởng công thành', hp: 1000, cost: { gold: 250, wood: 220 }, time: 600, size: [5, 4], sight: 6, sprite: 'workshop_1', looks: ['workshop_1', 'workshop_2', 'workshop_3'], needs: 'stable', hint: 'Ra xe húc và pháo.' },
  tower: { name: 'Tháp canh', hp: 750, cost: { gold: 110, wood: 90 }, time: 300, size: [2, 2], sight: 9, sprite: 'corner_tower', scale: 0.5, needs: 'barracks', attack: { damage: 15, range: 7, cooldown: 24 }, hint: 'Tự bắn địch trong tầm.' },
};
export const BUILDING_TYPES = Object.keys(BUILDINGS) as BuildingType[];

export const POP_MAX = 120;
/** Taxes come in this often (ticks). */
export const TAX_EVERY = 40;
/** Which picture a building uses. */
export const spriteOf = (type: BuildingType, look: number): string => BUILDINGS[type].looks?.[look] ?? BUILDINGS[type].sprite;
/** Buildings can be raised to this level. */
export const MAX_LEVEL = 3;
/** What the next level costs and how long it takes: a share of the building's own price, growing with the level. */
export const upgradeCost = (type: BuildingType, level: number): Cost => ({ gold: Math.round(BUILDINGS[type].cost.gold * 0.6 * level), wood: Math.round(BUILDINGS[type].cost.wood * 0.6 * level) });
export const upgradeTime = (type: BuildingType, level: number): number => Math.round(BUILDINGS[type].time * 0.5 * level);
/** What a level is worth: sturdier walls; and by kind, quicker training, more tax and room, harder-hitting towers. */
export const levelHp = (type: BuildingType, level: number): number => Math.round(BUILDINGS[type].hp * (1 + 0.25 * (level - 1)));
export const trainSpeed = (level: number): number => 1 + 0.25 * (level - 1);
export const levelNote = (type: BuildingType): string => {
  const d = BUILDINGS[type], parts = ['máu +25%'];
  if (UNIT_TYPES.some((u) => UNITS[u].from === type)) parts.push('luyện quân nhanh hơn 25%');
  if (d.tax) parts.push('thuế +50%');
  if (type === 'house') parts.push('thêm 5 chỗ quân');
  if (d.attack) parts.push('sát thương +30%');
  return parts.join(', ');
};
export const CART_LOAD = 40, CART_LOAD_TICKS = 70;
/** A building may go up this close to something you already own, or to your own troops when it is a hall. */
export const BUILD_REACH = 7;

export const COLOURS: Array<{ id: string; name: string; hex: string }> = [
  { id: 'crimson', name: 'Đỏ', hex: '#b8352a' }, { id: 'azure', name: 'Lam', hex: '#3f6ab4' }, { id: 'jade', name: 'Lục', hex: '#3f8a50' }, { id: 'gold', name: 'Vàng', hex: '#d9a52a' },
  { id: 'violet', name: 'Tím', hex: '#7a4f96' }, { id: 'orange', name: 'Cam', hex: '#e07a2c' }, { id: 'teal', name: 'Ngọc', hex: '#2f9a9a' }, { id: 'rose', name: 'Hồng', hex: '#d0688c' },
  { id: 'white', name: 'Trắng', hex: '#d9d6cc' }, { id: 'black', name: 'Đen', hex: '#3b3340' }, { id: 'brown', name: 'Nâu', hex: '#8a5a34' }, { id: 'lime', name: 'Chanh', hex: '#9ab83a' }, { id: 'sky', name: 'Thiên thanh', hex: '#6fb4dc' },
];

export type Difficulty = 'easy' | 'normal' | 'hard' | 'brutal';
export interface BotDef { name: string; /** Ticks between decisions. */ think: number; carts: number; /** Share of what its carts bring in that it actually gets. */ income: number; /** Army size that sets off the first attack; later waves grow. */ wave: number; waveGrowth: number; /** Ticks before it may attack at all. */ peace: number; towers: number; /** Builds a second barracks, stable and workshop. */ expands: boolean; siege: boolean }
export const BOTS: Record<Difficulty, BotDef> = {
  easy: { name: 'Dễ', think: 60, carts: 4, income: 0.8, wave: 8, waveGrowth: 2, peace: 4800, towers: 0, expands: false, siege: false },
  normal: { name: 'Trung bình', think: 40, carts: 6, income: 1, wave: 12, waveGrowth: 4, peace: 3600, towers: 1, expands: false, siege: true },
  hard: { name: 'Khó', think: 25, carts: 9, income: 1.15, wave: 16, waveGrowth: 6, peace: 2600, towers: 2, expands: true, siege: true },
  brutal: { name: 'Cực khó', think: 15, carts: 12, income: 1.5, wave: 20, waveGrowth: 8, peace: 1800, towers: 4, expands: true, siege: true },
};
export const DIFFICULTIES = Object.keys(BOTS) as Difficulty[];

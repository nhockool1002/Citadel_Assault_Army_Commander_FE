// Everything the modern game knows about troops, vehicles, aircraft, buildings and countries.
import { COUNTRIES, NAVAL, eliteStats, gearStats, type Country } from './specials';

export const TPS = 20;
export type Weapon = 'small' | 'sniper' | 'ap' | 'he' | 'missile' | 'aa' | 'flame';
export type Armour = 'inf' | 'light' | 'heavy' | 'building' | 'air';
/** Percent of a weapon's damage that lands on each kind of armour. Zero means it cannot aim at it at all. */
export const VERSUS: Record<Weapon, Record<Armour, number>> = {
  small: { inf: 100, light: 40, heavy: 10, building: 15, air: 0 }, sniper: { inf: 250, light: 10, heavy: 0, building: 0, air: 0 },
  ap: { inf: 25, light: 100, heavy: 100, building: 50, air: 0 }, he: { inf: 90, light: 70, heavy: 45, building: 120, air: 0 },
  missile: { inf: 30, light: 90, heavy: 110, building: 70, air: 60 }, aa: { inf: 20, light: 30, heavy: 10, building: 10, air: 100 },
  flame: { inf: 150, light: 50, heavy: 15, building: 130, air: 0 },
};

export type Maker = 'barracks' | 'factory' | 'airfield';
export interface UnitDef {
  id: string; name: string; sprite: string; from: Maker; armour: Armour; cost: number; time: number; hp: number;
  weapon?: Weapon; damage: number; range: number; cooldown: number; speed: number; sight: number;
  needs?: BuildingId; splash?: number; heals?: Armour; limit?: number; role?: 'harvester' | 'mcv'; note?: string; national?: 'unique' | 'elite' | 'gear';
}
type Row = [string, string, Maker, Armour, number, number, number, Weapon | null, number, number, number, number, number, Partial<UnitDef>?];
// id, name, made in, armour, cost, seconds, health, weapon, damage, range (tiles), ticks between shots, tiles per second, sight
const ROWS: Row[] = [
  ['rifleman', 'Lính bộ binh', 'barracks', 'inf', 100, 4, 100, 'small', 12, 5, 14, 1.5, 7],
  ['mg', 'Lính súng máy', 'barracks', 'inf', 180, 5, 120, 'small', 9, 5.5, 5, 1.4, 7],
  ['antitank', 'Lính chống tăng', 'barracks', 'inf', 250, 6, 110, 'missile', 55, 6.5, 50, 1.4, 7],
  ['mortar', 'Lính súng cối', 'barracks', 'inf', 350, 7, 100, 'he', 45, 8, 60, 1.3, 7, { splash: 1.5 }],
  ['flamer', 'Lính phun lửa', 'barracks', 'inf', 300, 6, 130, 'flame', 14, 3, 6, 1.4, 6],
  ['manpads', 'Lính phòng không vác vai', 'barracks', 'inf', 300, 6, 100, 'aa', 50, 7.5, 40, 1.4, 8],
  ['engineer', 'Công binh', 'barracks', 'inf', 300, 7, 80, null, 10, 1.5, 10, 1.4, 6, { heals: 'building', note: 'Sửa công trình ở gần' }],
  ['medic', 'Quân y', 'barracks', 'inf', 250, 6, 80, null, 6, 2.5, 10, 1.5, 6, { heals: 'inf', note: 'Chữa cho bộ binh ở gần' }],
  ['sniper', 'Lính bắn tỉa', 'barracks', 'inf', 500, 9, 80, 'sniper', 50, 9, 70, 1.3, 10, { needs: 'radar' }],
  ['commando', 'Đặc nhiệm', 'barracks', 'inf', 900, 12, 220, 'small', 30, 6, 8, 1.7, 9, { needs: 'tech' }],
  ['harvester', 'Xe khai thác', 'factory', 'light', 1400, 14, 700, null, 0, 0, 0, 1.5, 5, { role: 'harvester', note: 'Tự đi đào quặng rồi chở về nhà máy lọc' }],
  ['recon', 'Xe trinh sát', 'factory', 'light', 500, 7, 260, 'small', 10, 6, 6, 3.2, 11],
  ['ifv', 'Xe chiến đấu bộ binh', 'factory', 'light', 700, 9, 380, 'ap', 28, 6, 16, 2.4, 8],
  ['light_tank', 'Xe tăng hạng nhẹ', 'factory', 'light', 700, 9, 420, 'ap', 45, 6, 32, 2.4, 8],
  ['mbt', 'Xe tăng chủ lực', 'factory', 'heavy', 1000, 12, 600, 'ap', 90, 6, 44, 1.9, 8],
  ['tank_destroyer', 'Pháo chống tăng tự hành', 'factory', 'heavy', 950, 12, 450, 'ap', 150, 7.5, 60, 1.7, 8],
  ['flame_tank', 'Xe phun lửa', 'factory', 'heavy', 800, 10, 500, 'flame', 22, 3.5, 5, 1.8, 7],
  ['spaag', 'Xe phòng không', 'factory', 'light', 700, 9, 360, 'aa', 18, 7, 5, 2.2, 9],
  ['repair', 'Xe sửa chữa', 'factory', 'light', 600, 9, 300, null, 8, 2.5, 10, 2, 6, { heals: 'heavy', note: 'Sửa xe ở gần' }],
  ['spg', 'Pháo tự hành', 'factory', 'light', 1100, 14, 300, 'he', 120, 9, 90, 1.4, 8, { needs: 'radar', splash: 1.8 }],
  ['mlrs', 'Pháo phản lực', 'factory', 'light', 1300, 15, 280, 'he', 70, 10, 70, 1.6, 8, { needs: 'radar', splash: 2.5 }],
  ['sam', 'Xe tên lửa phòng không', 'factory', 'light', 1000, 12, 300, 'aa', 110, 10, 60, 1.8, 10, { needs: 'radar' }],
  ['heavy_tank', 'Xe tăng hạng nặng', 'factory', 'heavy', 1700, 18, 950, 'ap', 140, 6.5, 52, 1.4, 8, { needs: 'tech' }],
  ['mcv', 'Xe nhà chính', 'factory', 'heavy', 3000, 25, 1000, null, 0, 0, 0, 1.1, 6, { needs: 'radar', role: 'mcv', note: 'Bung ra thành Sở chỉ huy (phím D)' }],
  ['uav_armed', 'Máy bay không người lái vũ trang', 'airfield', 'air', 900, 12, 160, 'missile', 60, 6, 50, 4, 10],
  ['heli_attack', 'Trực thăng vũ trang', 'airfield', 'air', 1300, 15, 320, 'missile', 70, 6, 36, 3.6, 9],
  ['fighter', 'Tiêm kích', 'airfield', 'air', 1500, 16, 260, 'missile', 110, 7, 40, 5, 10],
  ['attacker', 'Cường kích', 'airfield', 'air', 1500, 16, 340, 'he', 120, 5, 50, 4.2, 9, { splash: 1.5 }],
  ['bomber', 'Máy bay ném bom', 'airfield', 'air', 2200, 22, 420, 'he', 300, 2, 120, 3.6, 9, { needs: 'tech', splash: 3 }],
];
const def = (r: Row): UnitDef => ({ id: r[0], name: r[1], sprite: r[0], from: r[2], armour: r[3], cost: r[4], time: r[5], hp: r[6], weapon: r[7] ?? undefined, damage: r[8], range: r[9], cooldown: r[10], speed: r[11], sight: r[12], ...r[13] });
export const UNITS: Record<string, UnitDef> = Object.fromEntries(ROWS.map(r => [r[0], def(r)]));

// The one unit each country had before the elites: an ordinary unit made about a sixth better.
const UNIQUE: Record<string, [string, string, string]> = {
  vn: ['vn_dac_cong', '', ''], us: ['us_airborne', 'Lính dù', 'rifleman'], ru: ['ru_heavy', 'Xe tăng hạng nặng', 'heavy_tank'], cn: ['cn_mlrs', 'Pháo phản lực tầm xa', 'mlrs'], gb: ['uk_sas', '', ''],
  fr: ['fr_gun', 'Đại pháo', 'spg'], de: ['de_td', 'Pháo chống tăng tự hành', 'tank_destroyer'], it: ['it_recon', 'Xe trinh sát bánh lốp', 'light_tank'], es: ['es_legion', 'Lính lê dương', 'mg'], pl: ['pl_cav', 'Kỵ binh cơ giới', 'ifv'],
  se: ['se_stank', 'Xe tăng không tháp pháo', 'tank_destroyer'], tr: ['tr_uav', '', ''], il: ['il_intercept', 'Xe đánh chặn', 'sam'], eg: ['eg_tank', 'Xe tăng sa mạc', 'mbt'], sa: ['sa_heavy_apc', 'Xe bọc thép hạng nặng', 'ifv'],
  ir: ['ir_missile', 'Tên lửa tầm ngắn', 'mlrs'], in: ['in_mountain', 'Bộ binh sơn cước', 'rifleman'], pk: ['pk_gun', 'Pháo kéo hạng nặng', 'spg'], jp: ['jp_tank', 'Xe tăng công nghệ cao', 'mbt'], kr: ['kr_spg', 'Pháo tự hành bắn loạt', 'spg'],
  kp: ['kp_aa', 'Pháo cao xạ tự hành', 'spaag'], th: ['th_hauler', 'Xe kéo hạng nặng', 'repair'], id: ['id_marine', 'Lính thuỷ đánh bộ', 'mg'], sg: ['sg_ew', '', ''], au: ['au_recon', 'Trinh sát đặc nhiệm', 'sniper'],
  ca: ['ca_sniper', 'Bắn tỉa tầm cực xa', 'sniper'], br: ['br_jungle', 'Biệt kích rừng rậm', 'flamer'], mx: ['mx_light', 'Xe tấn công hạng nhẹ', 'recon'], za: ['za_mrap', 'Xe bọc thép chống mìn', 'ifv'], cu: ['cu_guerrilla', 'Du kích', 'rifleman'],
};
const GEAR_WEAPON: Record<string, [Maker, Armour, Weapon, number, number]> = {   // made in, armour, weapon, ticks between shots, splash
  theatre: ['factory', 'light', 'he', 0, 2.5], coastal: ['factory', 'light', 'he', 0, 1.5], tank: ['factory', 'heavy', 'ap', 44, 0], artillery: ['factory', 'light', 'he', 80, 2], rockets: ['factory', 'light', 'he', 50, 2.8],
  fighter: ['airfield', 'air', 'missile', 36, 0], stealth_fighter: ['airfield', 'air', 'missile', 36, 0], bomber: ['airfield', 'air', 'he', 0, 3.5], drone: ['airfield', 'air', 'missile', 44, 0], gunship: ['airfield', 'air', 'missile', 30, 0], defence: ['factory', 'light', 'aa', 0, 0],
};

/** The units one country can make: the common ones, its older unique unit, its elite troop and its signature equipment. */
export function unitsOf(code: string): UnitDef[] {
  const c = COUNTRIES.find(k => k.code === code)!, out = Object.values(UNITS).map(u => ({ ...u }));
  if (code === 'vn') for (const u of out) if (u.from === 'barracks') u.cost = Math.round(u.cost * 0.9 / 10) * 10;   // Việt Nam: infantry a tenth cheaper
  const [sprite, name, base] = UNIQUE[code];
  if (base) { const b = UNITS[base]; out.push({ ...b, id: sprite, sprite, name, hp: Math.round(b.hp * 1.15), damage: Math.round(b.damage * 1.15), cost: Math.round(b.cost * 1.2 / 10) * 10, national: 'unique' }); }
  const e = eliteStats(c.elite), snipe = c.elite.traits.includes('sniper');
  out.push({ id: `sp_${code}_inf`, sprite: `sp_${code}_inf`, name: c.elite.name, from: 'barracks', armour: 'inf', cost: e.cost, time: 12, hp: e.hp, weapon: snipe ? 'sniper' : 'small', damage: snipe ? e.damage * 2 : e.damage, range: e.range, cooldown: snipe ? 50 : 8, speed: 1.7, sight: 10, needs: 'radar', limit: e.limit, note: e.power, national: 'elite' });
  const w = GEAR_WEAPON[c.gear.kind];
  if (w) { const s = gearStats(c.gear); out.push({ id: `sp_${code}_eq`, sprite: `sp_${code}_eq`, name: c.gear.name, from: w[0], armour: w[1], cost: s.cost, time: Math.round(s.cost / 110), hp: s.hp, weapon: w[2], damage: s.damage || 60, range: Math.max(2, s.range), cooldown: s.reload ? s.reload * TPS / 3 : w[3], speed: w[1] === 'air' ? s.speed : +(s.speed * 1.5).toFixed(2), sight: 9, needs: 'tech', splash: w[4] || undefined, limit: s.limit, note: s.power, national: 'gear' }); }
  return out;
}
/** Signature equipment that is not in the game yet: ships, submarines and intercontinental missiles. */
export const pendingGear = (c: Country): boolean => NAVAL.includes(c.gear.kind) || c.gear.kind === 'strategic';

export type BuildingId = 'hq' | 'power' | 'refinery' | 'barracks' | 'factory' | 'depot' | 'radar' | 'airfield' | 'tech' | 'bunker' | 'aa' | 'wall' | 'silo';
export interface BuildingDef {
  id: BuildingId; name: string; cost: number; time: number; hp: number; w: number; h: number; power: number; needs: BuildingId[]; sight: number;
  /** Whether new buildings may be placed near it. */ extends: boolean; defence?: boolean; weapon?: Weapon; damage?: number; range?: number; cooldown?: number; note: string;
}
const B = (id: BuildingId, name: string, cost: number, time: number, hp: number, w: number, h: number, power: number, needs: BuildingId[], note: string, more: Partial<BuildingDef> = {}): BuildingDef => ({ id, name, cost, time, hp, w, h, power, needs, note, sight: 8, extends: true, ...more });
export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  hq: B('hq', 'Sở chỉ huy', 0, 0, 2000, 4, 4, 0, [], 'Bung từ Xe nhà chính. Mất nó thì không xây thêm được', { sight: 10 }),
  power: B('power', 'Nhà máy điện', 600, 8, 700, 3, 3, 100, ['hq'], 'Cấp 100 điện'),
  refinery: B('refinery', 'Nhà máy lọc quặng', 2000, 15, 1000, 4, 3, -30, ['power'], 'Nhận quặng, kèm một xe khai thác'),
  barracks: B('barracks', 'Trại lính', 500, 8, 800, 3, 2, -10, ['power'], 'Huấn luyện bộ binh'),
  factory: B('factory', 'Xưởng xe', 2000, 16, 1200, 4, 3, -25, ['barracks', 'refinery'], 'Chế tạo xe và pháo'),
  depot: B('depot', 'Kho quân nhu', 800, 10, 800, 3, 2, -10, ['factory'], 'Sửa xe đứng gần'),
  radar: B('radar', 'Trạm radar', 1000, 12, 800, 2, 2, -40, ['factory'], 'Bật bản đồ nhỏ; mở đơn vị bậc hai', { sight: 14 }),
  airfield: B('airfield', 'Sân bay', 1500, 14, 1000, 5, 4, -30, ['radar'], 'Chế tạo máy bay'),
  tech: B('tech', 'Trung tâm công nghệ', 2000, 18, 900, 3, 3, -60, ['radar', 'factory'], 'Mở đơn vị bậc cao và khí tài đặc biệt'),
  bunker: B('bunker', 'Lô cốt', 500, 7, 700, 2, 2, 0, ['barracks'], 'Bắn bộ binh và xe nhẹ; không cần điện', { extends: false, defence: true, weapon: 'small', damage: 16, range: 6, cooldown: 5 }),
  aa: B('aa', 'Trận địa phòng không', 800, 9, 600, 2, 2, -20, ['factory'], 'Bắn máy bay; cần đủ điện', { extends: false, defence: true, weapon: 'aa', damage: 40, range: 9, cooldown: 10 }),
  wall: B('wall', 'Tường', 50, 1, 400, 1, 1, 0, ['barracks'], 'Chặn đường bộ', { extends: false, defence: true, sight: 2 }),
  silo: B('silo', 'Bệ phóng tên lửa hạt nhân', 5000, 40, 1200, 3, 3, -100, ['tech'], 'Chỉ có khi trận bật hạt nhân. Nạp 10 phút, mọi người đều thấy đồng hồ', { extends: false }),
};
export const BUILD_REACH = 4;          // how far from one of your buildings a new one may stand, in tiles
export const NUKE_CHARGE = 600 * TPS;  // ten minutes
export const NUKE_FLIGHT = 5 * TPS, NUKE_RADIUS = 6, NUKE_DAMAGE = 1500;
export const HARVEST_LOAD = 500, ORE_PER_TILE = 1000;

// What each country's guns do best and worst: a tenth more, a twentieth less. Việt Nam has no weakness.
const EDGE: Record<string, [Weapon, Weapon | null]> = {
  vn: ['small', null], us: ['missile', 'flame'], ru: ['ap', 'sniper'], cn: ['he', 'sniper'], gb: ['sniper', 'he'], fr: ['he', 'flame'], de: ['ap', 'aa'], it: ['ap', 'he'], es: ['small', 'missile'], pl: ['ap', 'aa'],
  se: ['ap', 'flame'], tr: ['missile', 'ap'], il: ['aa', 'flame'], eg: ['ap', 'aa'], sa: ['missile', 'small'], ir: ['he', 'ap'], in: ['small', 'aa'], pk: ['he', 'aa'], jp: ['ap', 'flame'], kr: ['he', 'small'],
  kp: ['aa', 'missile'], th: ['small', 'ap'], id: ['small', 'missile'], sg: ['aa', 'he'], au: ['sniper', 'he'], ca: ['sniper', 'flame'], br: ['flame', 'ap'], mx: ['small', 'he'], za: ['small', 'aa'], cu: ['small', 'ap'],
};
export const WEAPON_NAME: Record<Weapon, string> = { small: 'đạn nhỏ', sniper: 'bắn tỉa', ap: 'xuyên giáp', he: 'nổ mạnh', missile: 'tên lửa', aa: 'phòng không', flame: 'lửa' };
export const edge = (code: string, w: Weapon): number => EDGE[code][0] === w ? 1.1 : EDGE[code][1] === w ? 0.95 : 1;
export const edgeNote = (code: string): string => `+10% ${WEAPON_NAME[EDGE[code][0]]}` + (EDGE[code][1] ? `, −5% ${WEAPON_NAME[EDGE[code][1]!]}` : ', không có điểm yếu; bộ binh rẻ hơn 10%; bộ binh bắn từ rừng +10%');
export { COUNTRIES };

export const COLOURS = ['#d23b34', '#2f6fd6', '#e0b21c', '#34a853', '#8e44ad', '#e67e22', '#16a3a3', '#d6589b', '#7f8c8d', '#8d6e3f', '#5dade2', '#a3c734', '#c0392b', '#34495e', '#f39c9c', '#1e8449',
  '#6c3483', '#b7950b', '#117a65', '#af7ac5', '#566573', '#dc7633', '#2e86c1', '#a04000', '#7dcea0', '#f7dc6f', '#884ea0', '#45b39d', '#cd6155', '#5d6d7e'];
export const BOTS = { easy: { name: 'Dễ', think: 60, income: 0.8, wave: 10, first: 300 }, normal: { name: 'Trung bình', think: 40, income: 1, wave: 9, first: 240 }, hard: { name: 'Khó', think: 25, income: 1.25, wave: 8, first: 180 }, brutal: { name: 'Cực khó', think: 15, income: 1.6, wave: 8, first: 140 } } as const;
export type BotLevel = keyof typeof BOTS;

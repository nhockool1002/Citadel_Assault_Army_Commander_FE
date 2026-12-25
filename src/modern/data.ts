import { troopsOf } from './troops';
// Everything the modern game knows about troops, vehicles, aircraft, buildings and countries.
import { COUNTRIES, NAVAL, blast, eliteStats, gearStats, type Trait } from './specials';

export const TPS = 20;
export type Weapon = 'small' | 'sniper' | 'ap' | 'he' | 'missile' | 'aa' | 'flame' | 'shock' | 'sonic' | 'laser';
export type Armour = 'inf' | 'light' | 'heavy' | 'building' | 'air';
/** Percent of a weapon's damage that lands on each kind of armour. Zero means it cannot aim at it at all. */
export const VERSUS: Record<Weapon, Record<Armour, number>> = {
  small: { inf: 100, light: 40, heavy: 10, building: 15, air: 0 }, sniper: { inf: 250, light: 10, heavy: 0, building: 0, air: 0 },
  ap: { inf: 25, light: 100, heavy: 100, building: 50, air: 0 }, he: { inf: 90, light: 70, heavy: 45, building: 120, air: 0 },
  missile: { inf: 30, light: 90, heavy: 110, building: 70, air: 60 }, aa: { inf: 20, light: 30, heavy: 10, building: 10, air: 100 },
  flame: { inf: 150, light: 50, heavy: 15, building: 130, air: 0 },
  // Fixed defences only: lightning strikes anything that moves, sound only shakes men, light burns thin skins and aircraft
  shock: { inf: 130, light: 100, heavy: 90, building: 20, air: 90 }, sonic: { inf: 100, light: 0, heavy: 0, building: 0, air: 0 }, laser: { inf: 80, light: 100, heavy: 65, building: 35, air: 100 },
};

export type Maker = 'barracks' | 'factory' | 'airfield' | 'shipyard';
export interface UnitDef {
  id: string; name: string; sprite: string; from: Maker; armour: Armour; cost: number; time: number; hp: number;
  weapon?: Weapon; damage: number; range: number; cooldown: number; speed: number; sight: number;
  needs?: BuildingId; splash?: number; heals?: Armour; limit?: number; role?: 'harvester' | 'mcv'; note?: string; national?: 'unique' | 'elite' | 'gear' | 'troop';
  sea?: boolean; traits?: Trait[]; /** How many foot soldiers it carries. */ carry?: number; /** Shots before it must fly home. */ ammo?: number; /** Aircraft it launches and replaces. */ wing?: { type: string; n: number };
  /** A strike anywhere on the map: seconds to ready, blast radius, damage when not nuclear. */ strike?: { reload: number; radius: number; damage: number }; aura?: boolean; bridge?: boolean; dome?: boolean; stealth?: boolean; /** Fires a missile that is seen to fly: its speed in tiles a second. The launcher rises to fire. */ rocket?: number; /** The missile is a bomb let fall from above. */ bomb?: boolean; /** How shells from this are met by missile defence. */ intercept?: 'half' | 'never';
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
  ['scout', 'Trinh sát', 'barracks', 'inf', 150, 4, 70, 'small', 6, 4, 12, 2.2, 12, { traits: ['scout'], note: 'Nhanh, nhìn xa' }],
  ['para', 'Lính dù', 'barracks', 'inf', 300, 6, 110, 'small', 13, 5, 12, 1.5, 7, { needs: 'airfield', traits: ['paradrop'], note: 'Nhảy dù xuống bất kỳ đâu (phím P), 60 giây một lần' }],
  ['sniper', 'Lính bắn tỉa', 'barracks', 'inf', 500, 9, 80, 'sniper', 50, 9, 70, 1.3, 10, { needs: 'radar' }],
  ['commando', 'Đặc nhiệm', 'barracks', 'inf', 900, 12, 220, 'small', 30, 6, 8, 1.7, 9, { needs: 'tech' }],
  ['harvester', 'Xe khai thác', 'factory', 'light', 1400, 14, 700, null, 0, 0, 0, 1.5, 5, { role: 'harvester', note: 'Tự đi đào quặng rồi chở về nhà máy lọc' }],
  ['apc', 'Xe bọc thép chở quân', 'factory', 'light', 600, 8, 420, 'small', 9, 5, 6, 2.6, 8, { carry: 5, note: 'Chở 5 bộ binh: chọn lính rồi bấm vào xe; phím U để xuống xe' }],
  ['recon', 'Xe trinh sát', 'factory', 'light', 500, 7, 260, 'small', 10, 6, 6, 3.2, 11],
  ['ifv', 'Xe chiến đấu bộ binh', 'factory', 'light', 700, 9, 380, 'ap', 28, 6, 16, 2.4, 8],
  ['light_tank', 'Xe tăng hạng nhẹ', 'factory', 'light', 700, 9, 420, 'ap', 45, 6, 32, 2.4, 8],
  ['mbt', 'Xe tăng chủ lực', 'factory', 'heavy', 1000, 12, 600, 'ap', 90, 6, 44, 1.9, 8],
  ['tank_destroyer', 'Pháo chống tăng tự hành', 'factory', 'heavy', 950, 12, 450, 'ap', 150, 7.5, 60, 1.7, 8],
  ['flame_tank', 'Xe phun lửa', 'factory', 'heavy', 800, 10, 500, 'flame', 22, 3.5, 5, 1.8, 7],
  ['spaag', 'Xe phòng không', 'factory', 'light', 700, 9, 360, 'aa', 18, 7, 5, 2.2, 9],
  ['repair', 'Xe sửa chữa', 'factory', 'light', 600, 9, 300, null, 8, 2.5, 10, 2, 6, { heals: 'heavy', note: 'Sửa xe ở gần' }],
  ['bridgelayer', 'Xe rà phá, bắc cầu', 'factory', 'heavy', 900, 11, 500, null, 0, 0, 0, 1.6, 6, { bridge: true, note: 'Bắc cầu qua sông hẹp trước mặt (phím B), 60 giây một lần' }],
  ['command', 'Xe chỉ huy', 'factory', 'light', 1200, 14, 400, null, 0, 0, 0, 1.8, 12, { needs: 'radar', aura: true, limit: 2, note: 'Quân ta trong 6 ô quanh xe gây thêm 10% sát thương' }],
  ['spg', 'Pháo tự hành', 'factory', 'light', 1100, 14, 300, 'he', 120, 9, 90, 1.4, 8, { needs: 'radar', splash: 1.8 }],
  ['mlrs', 'Pháo phản lực', 'factory', 'light', 1300, 15, 280, 'he', 70, 10, 70, 1.6, 8, { needs: 'radar', splash: 2.5, rocket: 9 }],
  ['sam', 'Xe tên lửa phòng không', 'factory', 'light', 1000, 12, 300, 'aa', 110, 13, 60, 1.8, 13, { needs: 'radar', rocket: 16 }],
  ['heavy_tank', 'Xe tăng hạng nặng', 'factory', 'heavy', 1700, 18, 950, 'ap', 140, 6.5, 52, 1.4, 8, { needs: 'tech' }],
  ['mcv', 'Xe nhà chính', 'factory', 'heavy', 3000, 25, 1000, null, 0, 0, 0, 1.1, 6, { needs: 'radar', role: 'mcv', note: 'Bung ra thành Sở chỉ huy (phím D)' }],
  ['uav_scout', 'Máy bay trinh sát không người lái', 'airfield', 'air', 400, 7, 100, null, 0, 0, 0, 4.4, 14, { note: 'Không vũ khí, nhìn rất xa' }],
  ['heli_transport', 'Trực thăng vận tải', 'airfield', 'air', 900, 11, 360, null, 0, 0, 0, 3.4, 9, { carry: 8, note: 'Chở 8 bộ binh qua mọi địa hình; phím U để thả quân' }],
  ['transport_plane', 'Máy bay vận tải thả dù', 'airfield', 'air', 1600, 16, 420, null, 0, 0, 0, 4.4, 9, { needs: 'tech', carry: 12, note: 'Chở 12 bộ binh, thả dù xuống chỗ đang bay (phím U)' }],
  ['uav_armed', 'Máy bay không người lái vũ trang', 'airfield', 'air', 900, 12, 160, 'missile', 60, 6, 50, 4, 10, { rocket: 14 }],
  ['heli_attack', 'Trực thăng vũ trang', 'airfield', 'air', 1300, 15, 320, 'missile', 70, 6, 36, 3.6, 9, { rocket: 14 }],
  ['fighter', 'Tiêm kích', 'airfield', 'air', 1500, 16, 260, 'missile', 110, 7, 40, 5, 10, { ammo: 6, rocket: 16 }],
  ['attacker', 'Cường kích', 'airfield', 'air', 1500, 16, 340, 'he', 120, 5, 50, 4.2, 9, { splash: 1.5, ammo: 4, rocket: 7, bomb: true }],
  ['bomber', 'Máy bay ném bom', 'airfield', 'air', 2200, 22, 420, 'he', 300, 2, 60, 3.6, 9, { needs: 'tech', splash: 3, ammo: 2, rocket: 7, bomb: true }],
  ['gunboat', 'Tàu tuần tra', 'shipyard', 'heavy', 900, 11, 420, 'he', 55, 8, 40, 2, 9, { sea: true, splash: 1 }],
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
const GEAR_WEAPON: Record<string, [Maker, Armour, Weapon, number, number, Partial<UnitDef>?]> = {   // made in, armour, weapon, ticks between shots, splash
  theatre: ['factory', 'light', 'he', 0, 2.5, { rocket: 10 }], coastal: ['factory', 'light', 'he', 0, 1.5, { intercept: 'half', rocket: 13 }], tank: ['factory', 'heavy', 'ap', 44, 0], artillery: ['factory', 'light', 'he', 80, 2], rockets: ['factory', 'light', 'he', 50, 2.8, { rocket: 9 }],
  fighter: ['airfield', 'air', 'missile', 36, 0, { ammo: 8, rocket: 16 }], stealth_fighter: ['airfield', 'air', 'missile', 36, 0, { ammo: 6, stealth: true, rocket: 16 }], bomber: ['airfield', 'air', 'he', 40, 3.5, { ammo: 2, stealth: true, rocket: 7, bomb: true }], drone: ['airfield', 'air', 'missile', 44, 0, { rocket: 14 }], gunship: ['airfield', 'air', 'missile', 30, 0, { rocket: 14 }],
  defence: ['factory', 'light', 'aa', 0, 0, { dome: true, rocket: 18 }], strategic: ['factory', 'heavy', 'he', 0, 0], frigate: ['shipyard', 'heavy', 'missile', 36, 0, { sea: true }], submarine: ['shipyard', 'heavy', 'ap', 60, 0, { sea: true, stealth: true }],
  carrier: ['shipyard', 'heavy', 'he', 0, 0, { sea: true }], assault_ship: ['shipyard', 'heavy', 'small', 8, 0, { sea: true }], missile_sub: ['shipyard', 'heavy', 'he', 0, 0, { sea: true, stealth: true }],
};
export interface Support { name: string; cost: number; reload: number; blasts: number; damage: number; radius: number; spread: number; nuclear?: boolean; troops?: boolean; note: string }
/** What a naval country gets on a map with no sea: its ships strike from beyond the map's edge. */
export function supportOf(code: string, sea: boolean): Support | null {
  const c = COUNTRIES.find(k => k.code === code)!, k = c.gear.kind; if (sea || !NAVAL.includes(k)) return null;
  if (k === 'carrier') return { name: `Không kích từ ${c.gear.name}`, cost: 1200, reload: 150, blasts: Math.max(3, Math.round(c.gear.real.aircraft! / 6)), damage: 180, radius: 2, spread: 3, note: 'Máy bay từ tàu ngoài khơi ném bom vào mục tiêu' };
  if (k === 'assault_ship') return { name: `Đổ bộ từ ${c.gear.name}`, cost: 1500, reload: 180, blasts: 0, damage: 0, radius: 0, spread: 2, troops: true, note: 'Trực thăng thả 4 lính bộ binh và 2 lính chống tăng xuống mục tiêu' };
  if (k === 'frigate') return { name: `Pháo hạm ${c.gear.name}`, cost: 900, reload: 120, blasts: 8, damage: 90, radius: 1.5, spread: 3.5, note: 'Loạt đạn pháo hạm rải quanh mục tiêu' };
  if (k === 'submarine') return { name: `Tên lửa từ ${c.gear.name}`, cost: 1200, reload: 150, blasts: 2, damage: 260, radius: 2, spread: 1, note: 'Hai tên lửa hành trình phóng từ tàu ngầm' };
  return { name: `Tên lửa từ ${c.gear.name}`, cost: 3000, reload: 480, blasts: 3, damage: blast(2800), radius: 3, spread: 2.5, nuclear: true, note: 'Bật hạt nhân: một đầu đạn hạt nhân. Tắt hạt nhân: ba đầu đạn thường' };
}

/** The units one country can make on this map: the common ones, its older unique unit, its elite troop and its signature equipment. */
export function unitsOf(code: string, sea = true): UnitDef[] {
  const c = COUNTRIES.find(k => k.code === code)!, out = Object.values(UNITS).filter(u => sea || !u.sea).map(u => ({ ...u }));
  if (code === 'vn') for (const u of out) if (u.from === 'barracks') u.cost = Math.round(u.cost * 0.9 / 10) * 10;   // Việt Nam: infantry a tenth cheaper
  const [sprite, name, base] = UNIQUE[code];
  if (base) { const b = UNITS[base]; out.push({ ...b, id: sprite, sprite, name, hp: Math.round(b.hp * 1.15), damage: Math.round(b.damage * 1.15), cost: Math.round(b.cost * 1.2 / 10) * 10, national: 'unique' }); }
  const e = eliteStats(c.elite), snipe = c.elite.traits.includes('sniper');
  // The ten national troops. None may outdo the country's elite: where a role would, it is trimmed to sit just under it.
  for (const t of troopsOf(code)) {
    if (t.cost >= e.cost) { const k = (e.cost - 30) / t.cost; t.cost = Math.round(t.cost * k / 10) * 10; t.hp = Math.round(t.hp * k); }
    if (!snipe && t.weapon === 'small') { const top = e.hp * e.damage / 8 * 0.9; if (t.hp * t.damage / t.cooldown > top) t.damage = Math.max(6, Math.floor(top * t.cooldown / t.hp)); }
    if (code === 'vn') t.cost = Math.round(t.cost * 0.9 / 10) * 10;
    out.push(t);
  }
  out.push({ id: `sp_${code}_inf`, sprite: `sp_${code}_inf`, name: c.elite.name, from: 'barracks', armour: 'inf', cost: e.cost, time: 12, hp: e.hp, weapon: snipe ? 'sniper' : 'small', damage: snipe ? e.damage * 2 : e.damage, range: e.range, cooldown: snipe ? 50 : 8, speed: 1.7, sight: c.elite.traits.includes('scout') ? 14 : 10, needs: 'radar', limit: e.limit, note: e.power, national: 'elite', traits: c.elite.traits });
  const w = GEAR_WEAPON[c.gear.kind], k = c.gear.kind, s = gearStats(c.gear), r = c.gear.real;
  if (!w[5]?.sea || sea) {
    const u: UnitDef = { id: `sp_${code}_eq`, sprite: `sp_${code}_eq`, name: c.gear.name, from: w[0], armour: w[1], cost: s.cost, time: Math.round(s.cost / 110), hp: s.hp, weapon: w[2], damage: s.damage || 60, range: Math.max(2, s.range), cooldown: w[3] || (s.reload ? s.reload * TPS / 3 : 40), speed: w[1] === 'air' ? s.speed : +(s.speed * 1.5).toFixed(2), sight: 9, needs: 'tech', splash: w[4] || undefined, limit: s.limit, note: s.power, national: 'gear', ...w[5] };
    if (k === 'theatre' && (r.mach ?? 0) >= 5) { u.intercept = 'never'; u.rocket = 18; } else if (k === 'theatre' && r.mach) u.intercept = 'half';
    if (k === 'strategic' || k === 'missile_sub') { u.weapon = undefined; u.damage = 0; u.range = 0; u.strike = { reload: s.reload, radius: 3, damage: blast(Math.min(r.payloadKg ?? 1500, 3000)) }; }
    if (k === 'carrier') { u.weapon = undefined; u.damage = 0; u.range = 0; u.wing = { type: 'fighter', n: Math.max(3, Math.round(r.aircraft! / 4)) }; }
    if (k === 'assault_ship') { u.damage = 30; u.range = 6; u.wing = { type: 'heli_attack', n: Math.round(r.aircraft! / 5) }; u.carry = r.tonnes! > 24000 ? 12 : 8; }
    if (k === 'frigate') { u.damage = 85; u.range = 11; } if (k === 'submarine') { u.damage = 160; u.range = 8; }
    out.push(u);
  }
  return out;
}

export type BuildingId = 'hq' | 'power' | 'refinery' | 'barracks' | 'factory' | 'depot' | 'radar' | 'airfield' | 'shipyard' | 'tech' | 'bunker' | 'aa' | 'wall' | 'gate' | 'silo' | 'cloner' | 'academy'
  | 'tesla' | 'sonic' | 'turret' | 'atgm' | 'laser' | 'flamer' | 'coastal' | 'samsite' | 'ciws' | 'sniper';
export interface BuildingDef {
  id: BuildingId; name: string; cost: number; time: number; hp: number; w: number; h: number; power: number; needs: BuildingId[]; sight: number;
  /** Whether new buildings may be placed near it. */ extends: boolean; defence?: boolean; weapon?: Weapon; damage?: number; range?: number; cooldown?: number; note: string;
  /** Blast radius; a shot that flies at this many tiles a second; ticks that men caught in it stand dazed; whether it shoots down incoming missiles within its range; how high on its tower the weapon sits, in picture points. */
  splash?: number; rocket?: number; stun?: number; dome?: boolean; tall?: number;
}
const B = (id: BuildingId, name: string, cost: number, time: number, hp: number, w: number, h: number, power: number, needs: BuildingId[], note: string, more: Partial<BuildingDef> = {}): BuildingDef => ({ id, name, cost, time, hp, w, h, power, needs, note, sight: 8, extends: true, ...more });
export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  hq: B('hq', 'Sở chỉ huy', 0, 0, 2000, 4, 4, 0, [], 'Bung từ Xe nhà chính; gói lại thành xe được. Mất nó thì không xây thêm được', { sight: 10 }),
  power: B('power', 'Nhà máy điện', 600, 8, 700, 3, 3, 100, ['hq'], 'Cấp 100 điện'),
  refinery: B('refinery', 'Nhà máy lọc quặng', 2000, 15, 1000, 4, 3, -30, ['power'], 'Nhận quặng, kèm một xe khai thác'),
  barracks: B('barracks', 'Trại lính', 500, 8, 800, 3, 2, -10, ['power'], 'Huấn luyện bộ binh'),
  factory: B('factory', 'Xưởng xe', 2000, 16, 1200, 4, 3, -25, ['barracks', 'refinery'], 'Chế tạo xe và pháo'),
  depot: B('depot', 'Kho quân nhu', 800, 10, 800, 3, 2, -10, ['factory'], 'Sửa xe đứng gần'),
  radar: B('radar', 'Trạm radar', 1000, 12, 800, 2, 2, -40, ['factory'], 'Bật bản đồ nhỏ; mở đơn vị bậc hai', { sight: 14 }),
  airfield: B('airfield', 'Sân bay', 1500, 14, 1000, 5, 4, -30, ['radar'], 'Chế tạo máy bay. Mỗi sân bay đỗ được 4 chiếc; hết chỗ thì không mua thêm được'),
  shipyard: B('shipyard', 'Xưởng đóng tàu', 1500, 14, 1000, 4, 3, -25, ['factory'], 'Đặt trên mặt nước, cách căn cứ không quá 14 ô; đóng tàu', { extends: false }),
  tech: B('tech', 'Trung tâm công nghệ', 2000, 18, 900, 3, 3, -60, ['radar', 'factory'], 'Mở đơn vị bậc cao và khí tài đặc biệt'),
  academy: B('academy', 'Nhà huấn luyện', 1500, 14, 900, 4, 3, -30, ['barracks', 'factory'], 'Chọn lính hoặc xe rồi bấm vào nhà này: lên một sao sau 6 giây, tối đa hai sao (sao thứ ba phải tự chiến đấu mà có). Từ hai sao trở lên đơn vị tự hồi máu. Sao thứ nhất tốn nửa giá đơn vị, sao thứ hai tốn bằng giá. Nhiều đơn vị cùng lúc được', { extends: false }),
  cloner: B('cloner', 'Nhà nhân đôi', 3000, 20, 900, 3, 3, -80, ['tech'], 'Mỗi lính hay xe mua ra được thêm một bản sao miễn phí, kể cả vượt giới hạn của đơn vị đặc biệt. Không áp dụng cho máy bay và tàu. Mỗi nước chỉ có một', { extends: false }),
  bunker: B('bunker', 'Lô cốt', 500, 7, 700, 2, 2, 0, ['barracks'], 'Bắn bộ binh và xe nhẹ; không cần điện', { extends: false, defence: true, weapon: 'small', damage: 16, range: 6, cooldown: 5 }),
  aa: B('aa', 'Trận địa phòng không', 800, 9, 600, 2, 2, -20, ['factory'], 'Bắn máy bay; cần đủ điện', { extends: false, defence: true, weapon: 'aa', damage: 40, range: 11, cooldown: 10 }),
  turret: B('turret', 'Tháp pháo', 900, 9, 950, 2, 2, 0, ['factory'], 'Pháo xuyên giáp diệt xe tăng; không cần điện', { extends: false, defence: true, weapon: 'ap', damage: 60, range: 8, cooldown: 30 }),
  flamer: B('flamer', 'Tháp phun lửa', 700, 8, 750, 2, 2, 0, ['barracks'], 'Lửa tầm gần thiêu cả đám bộ binh; không cần điện', { extends: false, defence: true, weapon: 'flame', damage: 14, range: 4.5, cooldown: 4, splash: 1.2 }),
  sniper: B('sniper', 'Tháp bắn tỉa', 600, 7, 420, 2, 2, 0, ['barracks'], 'Hạ từng lính một từ rất xa, nhìn xa 12 ô; vô dụng trước xe', { extends: false, defence: true, weapon: 'sniper', damage: 90, range: 10, cooldown: 45, sight: 12, tall: 46 }),
  atgm: B('atgm', 'Bệ tên lửa chống tăng', 1100, 10, 560, 2, 2, -20, ['factory'], 'Tên lửa bay tới mục tiêu, mạnh với xe tăng hạng nặng và trực thăng', { extends: false, defence: true, weapon: 'missile', damage: 110, range: 10, cooldown: 60, rocket: 14 }),
  tesla: B('tesla', 'Trụ phóng lôi', 1500, 12, 600, 2, 2, -75, ['radar'], 'Phóng sét vào lính, xe tăng và máy bay; ngốn điện, mất điện là tắt', { extends: false, defence: true, weapon: 'shock', damage: 95, range: 7.5, cooldown: 50, tall: 66 }),
  sonic: B('sonic', 'Trụ sóng âm', 1200, 11, 520, 2, 2, -50, ['radar'], 'Sóng âm làm cả đám bộ binh choáng, đứng im 10 giây; không hại được xe', { extends: false, defence: true, weapon: 'sonic', damage: 12, range: 7, cooldown: 80, splash: 3, stun: 10 * TPS, tall: 42 }),
  coastal: B('coastal', 'Pháo bờ biển', 1600, 13, 1000, 2, 2, -30, ['radar'], 'Pháo nòng dài bắn rất xa, nổ lan; diệt tàu và đoàn xe từ ngoài tầm của chúng', { extends: false, defence: true, weapon: 'he', damage: 160, range: 14, cooldown: 90, splash: 2, rocket: 11, sight: 10 }),
  samsite: B('samsite', 'Trận địa tên lửa tầm xa', 1500, 12, 560, 2, 2, -60, ['radar'], 'Tên lửa phòng không tầm 16 ô, hạ máy bay trước khi chúng tới nơi', { extends: false, defence: true, weapon: 'aa', damage: 150, range: 16, cooldown: 55, rocket: 18, sight: 10 }),
  laser: B('laser', 'Tháp laser', 1800, 14, 650, 2, 2, -100, ['tech'], 'Tia laser bắn liên tục, không trượt; mạnh với xe nhẹ và máy bay, rất ngốn điện', { extends: false, defence: true, weapon: 'laser', damage: 30, range: 9, cooldown: 8, tall: 50 }),
  ciws: B('ciws', 'Lá chắn điểm CIWS', 1400, 12, 520, 2, 2, -60, ['tech'], 'Bắn hạ tên lửa và đạn pháo địch rơi trong vòng 9 ô; bắn được cả máy bay ở gần', { extends: false, defence: true, weapon: 'aa', damage: 9, range: 9, cooldown: 3, dome: true }),
  wall: B('wall', 'Tường', 50, 1, 400, 1, 1, 0, ['barracks'], 'Chặn đường bộ', { extends: false, defence: true, sight: 2 }),
  gate: B('gate', 'Cổng', 150, 2, 500, 1, 1, 0, ['barracks'], 'Quân mình và đồng minh đi qua được, địch thì không', { extends: false, defence: true, sight: 2 }),
  silo: B('silo', 'Bệ phóng tên lửa hạt nhân', 5000, 40, 1200, 3, 3, -100, ['tech'], 'Chỉ có khi trận bật hạt nhân. Nạp 10 phút, mọi người đều thấy đồng hồ', { extends: false }),
};
export const BUILD_REACH = 4;          // how far from one of your buildings a new one may stand, in tiles
export const NUKE_CHARGE = 600 * TPS;  // ten minutes
export const NUKE_FLIGHT = 5 * TPS, NUKE_RADIUS = 6, NUKE_DAMAGE = 1500;
/** Stars and what they take: kills earn them in battle; the academy sells them. */
export const STARS = [3, 7, 12], PRISM = 20, DRILL_TICKS = 6 * TPS, PADS = 4;
/** 0 to 3 stars, 4 for the seven-coloured star of a unit that has gone past three. */
export const rankOf = (kills: number): number => kills >= PRISM ? 4 : kills >= STARS[2] ? 3 : kills >= STARS[1] ? 2 : kills >= STARS[0] ? 1 : 0;
/** Share of a building's price that restoring it from nothing to full would cost. */
export const REPAIR_SHARE = 0.5;
/** The price repairs are reckoned from; the headquarters is never bought, so it is given one. */
export const repairBase = (type: BuildingId): number => BUILDINGS[type].cost || 3000;
export const RANK_DAMAGE = [1, 1.15, 1.3, 1.45, 1.6];
/** Share of full health a unit mends by itself each second, by rank: nothing below two stars. */
export const RANK_MEND = [0, 0, 0.01, 0.015, 0.02];
export const drillFee = (cost: number, kills: number): number => Math.round(cost * (kills >= STARS[0] ? 1 : 0.5) / 10) * 10;
export const HARVEST_LOAD = 500, ORE_PER_TILE = 1000;

// What each country's guns do best and worst: a tenth more, a twentieth less. Việt Nam has no weakness.
const EDGE: Record<string, [Weapon, Weapon | null]> = {
  vn: ['small', null], us: ['missile', 'flame'], ru: ['ap', 'sniper'], cn: ['he', 'sniper'], gb: ['sniper', 'he'], fr: ['he', 'flame'], de: ['ap', 'aa'], it: ['ap', 'he'], es: ['small', 'missile'], pl: ['ap', 'aa'],
  se: ['ap', 'flame'], tr: ['missile', 'ap'], il: ['aa', 'flame'], eg: ['ap', 'aa'], sa: ['missile', 'small'], ir: ['he', 'ap'], in: ['small', 'aa'], pk: ['he', 'aa'], jp: ['ap', 'flame'], kr: ['he', 'small'],
  kp: ['aa', 'missile'], th: ['small', 'ap'], id: ['small', 'missile'], sg: ['aa', 'he'], au: ['sniper', 'he'], ca: ['sniper', 'flame'], br: ['flame', 'ap'], mx: ['small', 'he'], za: ['small', 'aa'], cu: ['small', 'ap'],
};
export const WEAPON_NAME: Record<Weapon, string> = { small: 'đạn nhỏ', sniper: 'bắn tỉa', ap: 'xuyên giáp', he: 'nổ mạnh', missile: 'tên lửa', aa: 'phòng không', flame: 'lửa', shock: 'sét', sonic: 'sóng âm', laser: 'laser' };
export const edge = (code: string, w: Weapon): number => EDGE[code][0] === w ? 1.1 : EDGE[code][1] === w ? 0.95 : 1;
export const edgeNote = (code: string): string => `+10% ${WEAPON_NAME[EDGE[code][0]]}` + (EDGE[code][1] ? `, −5% ${WEAPON_NAME[EDGE[code][1]!]}` : ', không có điểm yếu; bộ binh rẻ hơn 10%; bộ binh bắn từ rừng +10%');
export { COUNTRIES };

/** Each country's own colour: everything it owns is painted in it. */
export const NATION_COLOUR: Record<string, string> = {
  vn: '#e02a1f', us: '#2456c8', ru: '#8e9aa8', cn: '#f2d21a', gb: '#8e2a8a', fr: '#58aee8', de: '#4a4f57', it: '#2e9e4f', es: '#f0a030', pl: '#f4a6b8',
  se: '#1d8fa3', tr: '#c2185b', il: '#d7dde6', eg: '#c9a36b', sa: '#0f6b3a', ir: '#6fbf73', in: '#d9541e', pk: '#1f5d50', jp: '#e85d8a', kr: '#7fd4d4',
  kp: '#6a1b1b', th: '#3b2f8f', id: '#9c6b3f', sg: '#ff7fbf', au: '#16a085', ca: '#a8c256', br: '#2ecc71', mx: '#7b5e2a', za: '#5d4037', cu: '#6c7ae0',
};
export const COLOURS = ['#d23b34', '#2f6fd6', '#e0b21c', '#34a853', '#8e44ad', '#e67e22', '#16a3a3', '#d6589b', '#7f8c8d', '#8d6e3f', '#5dade2', '#a3c734', '#c0392b', '#34495e', '#f39c9c', '#1e8449',
  '#6c3483', '#b7950b', '#117a65', '#af7ac5', '#566573', '#dc7633', '#2e86c1', '#a04000', '#7dcea0', '#f7dc6f', '#884ea0', '#45b39d', '#cd6155', '#5d6d7e'];
export const BOTS = { easy: { name: 'Dễ', think: 60, income: 0.8, wave: 10, first: 300 }, normal: { name: 'Trung bình', think: 40, income: 1, wave: 9, first: 240 }, hard: { name: 'Khó', think: 25, income: 1.25, wave: 8, first: 180 }, brutal: { name: 'Cực khó', think: 15, income: 1.6, wave: 8, first: 140 } } as const;
export type BotLevel = keyof typeof BOTS;

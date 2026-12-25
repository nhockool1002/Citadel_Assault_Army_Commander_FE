// Ten real troop types for each country, on top of the common ones. The list itself (names, country, role, weapon carried)
// is written by tools/modern/troops_src.py, which also dresses the pictures; here each role is given what it does in battle.
import list from './troops.json';
import type { BuildingId, UnitDef, Weapon } from './data';
import type { Trait } from './specials';

export type Role = 'line' | 'marine' | 'para' | 'mountain' | 'jungle' | 'desert' | 'recon' | 'sniper' | 'sapper' | 'frogman' | 'commando' | 'guard' | 'ct' | 'militia' | 'manpads' | 'flame' | 'border' | 'at' | 'ranger' | 'k9' | 'mg';
interface Kit { label: string; cost: number; time: number; hp: number; weapon: Weapon; damage: number; range: number; cooldown: number; speed: number; sight: number; needs?: BuildingId; traits?: Trait[]; splash?: number; rocket?: number; note: string }

/**
 * What each role is worth. Measured against the common rifleman ($100, 100 health, 12 damage every 0.7 s at 5 tiles):
 * a troop costs more as it hits harder, lives longer, or can do something the rifleman cannot. Nothing here beats the
 * country's elite troop, and each role has an answer: flame and machine guns for crowds, snipers for the costly few,
 * armour for all of them.
 */
export const ROLES: Record<Role, Kit> = {
  militia: { label: 'Dân quân', cost: 60, time: 3, hp: 70, weapon: 'small', damage: 8, range: 4.5, cooldown: 16, speed: 1.5, sight: 6, note: 'Rẻ nhất, yếu nhất: đông để giữ đất' },
  line: { label: 'Bộ binh chủ lực', cost: 140, time: 4, hp: 120, weapon: 'small', damage: 13, range: 5, cooldown: 13, speed: 1.5, sight: 7, note: 'Bộ binh chính quy: bền và bắn khá hơn lính thường' },
  border: { label: 'Biên phòng, cảnh vệ khu vực', cost: 130, time: 4, hp: 100, weapon: 'small', damage: 11, range: 5, cooldown: 13, speed: 1.6, sight: 10, note: 'Nhìn xa 10 ô, phát hiện địch sớm' },
  guard: { label: 'Vệ binh', cost: 210, time: 5, hp: 190, weapon: 'small', damage: 14, range: 5, cooldown: 12, speed: 1.3, sight: 7, note: 'Rất lì đòn, đi chậm: đứng giữ căn cứ' },
  mg: { label: 'Súng máy', cost: 220, time: 5, hp: 130, weapon: 'small', damage: 10, range: 5.5, cooldown: 5, speed: 1.4, sight: 7, note: 'Bắn liên thanh, quét bộ binh' },
  ranger: { label: 'Bộ binh nhẹ tinh nhuệ', cost: 230, time: 5, hp: 140, weapon: 'small', damage: 16, range: 5.5, cooldown: 11, speed: 1.8, sight: 8, note: 'Nhanh và bắn mạnh hơn bộ binh chủ lực' },
  marine: { label: 'Thuỷ quân lục chiến', cost: 230, time: 5, hp: 150, weapon: 'small', damage: 15, range: 5, cooldown: 12, speed: 1.5, sight: 7, traits: ['swim'], note: 'Lội qua sông, biển để đổ bộ; bền hơn bộ binh chủ lực' },
  para: { label: 'Lính dù', cost: 320, time: 6, hp: 120, weapon: 'small', damage: 14, range: 5, cooldown: 12, speed: 1.6, sight: 7, needs: 'airfield', traits: ['paradrop'], note: 'Nhảy dù xuống bất kỳ đâu (phím P), 60 giây một lần' },
  mountain: { label: 'Sơn cước', cost: 220, time: 5, hp: 125, weapon: 'small', damage: 13, range: 5.5, cooldown: 12, speed: 1.6, sight: 9, traits: ['mountain'], note: 'Vượt qua bãi đá mà quân khác phải đi vòng' },
  jungle: { label: 'Lính rừng', cost: 220, time: 5, hp: 120, weapon: 'small', damage: 14, range: 5, cooldown: 12, speed: 1.6, sight: 8, traits: ['forest'], note: 'Đứng cạnh cây thì ẩn mình và chỉ chịu 60% sát thương' },
  desert: { label: 'Lính sa mạc', cost: 200, time: 5, hp: 115, weapon: 'small', damage: 13, range: 5.5, cooldown: 12, speed: 1.6, sight: 10, traits: ['desert'], note: 'Đi nhanh hơn 25% trên cát, nhìn xa' },
  recon: { label: 'Trinh sát', cost: 200, time: 4, hp: 90, weapon: 'small', damage: 9, range: 5, cooldown: 11, speed: 2.1, sight: 13, traits: ['scout', 'stealth'], note: 'Nhanh, nhìn xa 13 ô, đứng yên thì ẩn mình' },
  sniper: { label: 'Bắn tỉa', cost: 480, time: 8, hp: 85, weapon: 'sniper', damage: 55, range: 9.5, cooldown: 65, speed: 1.3, sight: 11, needs: 'radar', traits: ['stealth'], note: 'Hạ bộ binh từ rất xa; vô dụng trước xe' },
  sapper: { label: 'Công binh', cost: 280, time: 6, hp: 110, weapon: 'small', damage: 12, range: 4, cooldown: 12, speed: 1.4, sight: 6, traits: ['demolition'], note: 'Đặt bộc phá: sát thương công trình ×8' },
  frogman: { label: 'Người nhái', cost: 410, time: 8, hp: 120, weapon: 'small', damage: 13, range: 4.5, cooldown: 10, speed: 1.6, sight: 8, needs: 'radar', traits: ['swim', 'demolition', 'stealth'], note: 'Bơi qua sông, biển; đứng yên thì ẩn mình; bộc phá công trình ×8' },
  commando: { label: 'Biệt kích', cost: 480, time: 9, hp: 185, weapon: 'small', damage: 20, range: 5.5, cooldown: 8, speed: 1.7, sight: 9, needs: 'radar', note: 'Mạnh toàn diện, chỉ kém binh chủng tinh nhuệ của nước mình' },
  ct: { label: 'Chống khủng bố', cost: 340, time: 7, hp: 150, weapon: 'small', damage: 15, range: 4.5, cooldown: 6, speed: 1.6, sight: 7, needs: 'radar', traits: ['storm'], note: 'Tiểu liên bắn nhanh tầm gần; sát thương công trình phòng thủ ×3' },
  at: { label: 'Chống tăng', cost: 300, time: 6, hp: 125, weapon: 'missile', damage: 60, range: 6.5, cooldown: 48, speed: 1.4, sight: 7, rocket: 12, note: 'Tên lửa vác vai diệt xe tăng; yếu trước bộ binh' },
  manpads: { label: 'Phòng không vác vai', cost: 320, time: 6, hp: 105, weapon: 'aa', damage: 55, range: 8, cooldown: 38, speed: 1.4, sight: 9, rocket: 16, note: 'Tên lửa tầm nhiệt hạ trực thăng và máy bay' },
  flame: { label: 'Phun lửa, hoá học', cost: 320, time: 6, hp: 135, weapon: 'flame', damage: 15, range: 3.2, cooldown: 6, speed: 1.4, sight: 6, splash: 1, note: 'Lửa tầm gần cháy lan cả đám; mạnh với bộ binh và công trình' },
  k9: { label: 'Quân khuyển', cost: 220, time: 5, hp: 100, weapon: 'small', damage: 12, range: 4.5, cooldown: 9, speed: 2.0, sight: 12, traits: ['scout'], note: 'Chó nghiệp vụ đánh hơi: nhìn xa 12 ô, chạy nhanh' },
};

interface Row { id: string; country: string; name: string; role: string; weapon: string }
const ROWS = list as Row[];

/** The ten national troops of a country, as units the barracks can raise. */
export function troopsOf(code: string): UnitDef[] {
  return ROWS.filter(r => r.country === code).map(r => { const k = ROLES[r.role as Role];
    return { id: r.id, sprite: r.id, name: r.name, from: 'barracks', armour: 'inf', cost: k.cost, time: k.time, hp: k.hp, weapon: k.weapon, damage: k.damage, range: k.range, cooldown: k.cooldown, speed: k.speed, sight: k.sight, needs: k.needs, traits: k.traits, splash: k.splash, rocket: k.rocket, note: `${k.label} · ${k.note}`, national: 'troop' } as UnitDef; });
}
export const TROOP_COUNT = ROWS.length;

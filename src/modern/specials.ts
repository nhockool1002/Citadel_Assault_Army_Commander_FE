// Each country's elite troop and signature equipment. The real-world figures are rounded public estimates; the game
// numbers are worked out from them by the rules in gearStats(), so the strong stay strong without any one deciding a match.

export type GearKind = 'strategic' | 'theatre' | 'coastal' | 'tank' | 'artillery' | 'rockets' | 'fighter' | 'stealth_fighter' | 'bomber' | 'drone' | 'gunship' | 'defence' | 'carrier' | 'assault_ship' | 'frigate' | 'submarine' | 'missile_sub';
export interface Real { rangeKm?: number; payloadKg?: number; mach?: number; kmh?: number; tonnes?: number; aircraft?: number; note: string }
export interface Gear { name: string; kind: GearKind; real: Real }
export type Trait = 'stealth' | 'demolition' | 'swim' | 'paradrop' | 'sniper' | 'antitank' | 'forest' | 'scout' | 'storm' | 'swarm' | 'heal' | 'mountain' | 'desert';
export interface Elite { name: string; traits: [Trait, Trait] }
export interface Country { code: string; name: string; elite: Elite; gear: Gear }

export const TRAITS: Record<Trait, string> = {
  stealth: 'Tàng hình khi đứng yên, chỉ lộ khi địch tới sát hoặc vừa nổ súng', demolition: 'Đặt bộc phá: sát thương công trình ×8', swim: 'Bơi qua sông hồ',
  paradrop: 'Nhảy dù xuống bất kỳ đâu (phím P), 60 giây một lần', sniper: 'Tầm bắn 9 ô, hạ bộ binh thường một phát', antitank: 'Mang tên lửa vác vai: đánh xe thiết giáp như lính chống tăng',
  forest: 'Cạnh cây: nhận ít hơn 40% sát thương và không bị thấy', scout: 'Tầm nhìn +4 ô', storm: 'Đánh lô cốt và ụ phòng thủ: sát thương ×3',
  swarm: 'Rẻ hơn 30% và được có tới 9 người', heal: 'Tự hồi máu khi không bị bắn', mountain: 'Đi xuyên qua bãi đá', desert: 'Trên cát: chạy nhanh hơn 25%',
};

const E = (name: string, a: Trait, b: Trait): Elite => ({ name, traits: [a, b] });
const X = (name: string, kind: GearKind, real: Real): Gear => ({ name, kind, real });
export const COUNTRIES: Country[] = [
  { code: 'vn', name: 'Việt Nam', elite: E('Đặc công', 'stealth', 'demolition'), gear: X('Tên lửa bờ Bastion-P', 'coastal', { rangeKm: 300, payloadKg: 250, mach: 2.5, note: 'Tên lửa chống hạm siêu thanh P-800, hai ống phóng trên xe' }) },
  { code: 'us', name: 'Hoa Kỳ', elite: E('Delta Force', 'storm', 'paradrop'), gear: X('Máy bay ném bom tàng hình B-2 Spirit', 'bomber', { rangeKm: 11000, payloadKg: 18000, kmh: 1010, note: 'Cánh bay tàng hình, cận âm, mang khoảng 18 tấn bom' }) },
  { code: 'ru', name: 'Nga', elite: E('Spetsnaz Alpha', 'storm', 'antitank'), gear: X('Tên lửa liên lục địa RS-28 Sarmat', 'strategic', { rangeKm: 18000, payloadKg: 10000, note: 'Nhiên liệu lỏng, đặt trong giếng phóng, tải khoảng 10 tấn, 10 đầu đạn trở lên' }) },
  { code: 'cn', name: 'Trung Quốc', elite: E('Lôi Thần', 'paradrop', 'scout'), gear: X('Tên lửa liên lục địa DF-41', 'strategic', { rangeKm: 13000, payloadKg: 2500, note: 'Nhiên liệu rắn, cơ động trên xe, ước tính tới 10 đầu đạn' }) },
  { code: 'gb', name: 'Anh', elite: E('SAS', 'storm', 'stealth'), gear: X('Tàu ngầm hạt nhân lớp Vanguard', 'missile_sub', { rangeKm: 12000, tonnes: 15900, note: 'Mang 16 ống phóng tên lửa Trident II' }) },
  { code: 'fr', name: 'Pháp', elite: E('1er RPIMa', 'paradrop', 'storm'), gear: X('Tàu sân bay hạt nhân Charles de Gaulle', 'carrier', { tonnes: 42500, aircraft: 36, kmh: 50, note: 'Máy phóng hơi nước, khoảng 30–40 máy bay Rafale M' }) },
  { code: 'de', name: 'Đức', elite: E('KSK', 'sniper', 'scout'), gear: X('Xe tăng Leopard 2A7+', 'tank', { rangeKm: 4, tonnes: 67, kmh: 68, note: 'Pháo 120 mm nòng dài L/55, giáp bổ sung cho tác chiến đô thị' }) },
  { code: 'it', name: 'Ý', elite: E('COMSUBIN', 'swim', 'demolition'), gear: X('Tàu sân bay Cavour', 'carrier', { tonnes: 27100, aircraft: 18, kmh: 52, note: 'Dốc nhảy cầu, F-35B và trực thăng' }) },
  { code: 'es', name: 'Tây Ban Nha', elite: E('MOE – Mũ nồi xanh', 'mountain', 'scout'), gear: X('Tàu đổ bộ Juan Carlos I', 'assault_ship', { tonnes: 26000, aircraft: 25, kmh: 39, note: 'Chở khoảng 900 lính, xe và xuồng đổ bộ, có dốc nhảy cầu' }) },
  { code: 'pl', name: 'Ba Lan', elite: E('GROM', 'storm', 'swim'), gear: X('Pháo tự hành Krab', 'artillery', { rangeKm: 40, tonnes: 48, kmh: 60, note: 'Pháo 155 mm nòng 52, tầm 30–40 km tuỳ đạn' }) },
  { code: 'se', name: 'Thuỵ Điển', elite: E('SOG', 'forest', 'sniper'), gear: X('Tiêm kích Gripen E', 'fighter', { mach: 2, payloadKg: 7200, note: 'Nhẹ, cất hạ cánh trên đường ngắn, 10 giá treo' }) },
  { code: 'tr', name: 'Thổ Nhĩ Kỳ', elite: E('Bordo Bereliler – Mũ nồi hạt dẻ', 'mountain', 'storm'), gear: X('UAV Bayraktar Akıncı', 'drone', { payloadKg: 1350, kmh: 360, note: 'Hai động cơ, bay khoảng 24 giờ, trần bay 12 km' }) },
  { code: 'il', name: 'Israel', elite: E('Sayeret Matkal', 'stealth', 'scout'), gear: X('Hệ thống phòng thủ Iron Dome', 'defence', { rangeKm: 70, note: 'Đánh chặn rốc két và đạn pháo ở tầm 4–70 km, 20 đạn mỗi bệ' }) },
  { code: 'eg', name: 'Ai Cập', elite: E('Unit 777', 'storm', 'desert'), gear: X('Tàu đổ bộ trực thăng lớp Mistral', 'assault_ship', { tonnes: 21300, aircraft: 16, kmh: 35, note: 'Chở 16 trực thăng và khoảng 450 lính' }) },
  { code: 'sa', name: 'Ả Rập Xê Út', elite: E('Lữ đoàn Đặc nhiệm 64', 'desert', 'paradrop'), gear: X('Tiêm kích F-15SA', 'fighter', { mach: 2.5, payloadKg: 10400, note: 'Tiêm kích hạng nặng hai động cơ, đa nhiệm' }) },
  { code: 'ir', name: 'Iran', elite: E('Lực lượng Quds', 'antitank', 'swarm'), gear: X('Tên lửa siêu vượt âm Fattah', 'theatre', { rangeKm: 1400, mach: 14, note: 'Iran công bố tầm 1.400 km, tốc độ Mach 13–15, đầu đạn cơ động' }) },
  { code: 'in', name: 'Ấn Độ', elite: E('MARCOS', 'swim', 'mountain'), gear: X('Tên lửa hành trình BrahMos', 'theatre', { rangeKm: 450, payloadKg: 250, mach: 2.8, note: 'Siêu thanh, bay thấp, ba ống phóng trên xe' }) },
  { code: 'pk', name: 'Pakistan', elite: E('SSG', 'mountain', 'paradrop'), gear: X('Tên lửa đạn đạo Shaheen-III', 'theatre', { rangeKm: 2750, payloadKg: 1000, note: 'Tầm trung, nhiên liệu rắn, cơ động trên xe' }) },
  { code: 'jp', name: 'Nhật Bản', elite: E('Tokushu Sakusen Gun – Cụm Tác chiến Đặc biệt', 'stealth', 'heal'), gear: X('Tàu ngầm lớp Taigei', 'submarine', { tonnes: 3000, kmh: 37, note: 'Điện–diesel dùng pin lithium-ion, rất êm, 6 ống phóng lôi' }) },
  { code: 'kr', name: 'Hàn Quốc', elite: E('Cụm Đặc nhiệm 707', 'storm', 'sniper'), gear: X('Tên lửa đạn đạo Hyunmoo-5', 'theatre', { rangeKm: 300, payloadKg: 8000, mach: 10, note: 'Đầu đạn xuyên hầm khoảng 8 tấn; giảm tải thì tầm tới 3.000 km' }) },
  { code: 'kp', name: 'Triều Tiên', elite: E('Quân đoàn 11 "Bão táp"', 'swarm', 'paradrop'), gear: X('Tên lửa liên lục địa Hwasong-19', 'strategic', { rangeKm: 15000, note: 'Nhiên liệu rắn, xe phóng 11 trục; tầm là ước tính, tải chưa rõ' }) },
  { code: 'th', name: 'Thái Lan', elite: E('Navy SEALs Thái', 'swim', 'forest'), gear: X('Tàu sân bay Chakri Naruebet', 'carrier', { tonnes: 11500, aircraft: 10, kmh: 47, note: 'Tàu sân bay nhỏ nhất thế giới, hiện chủ yếu chở trực thăng' }) },
  { code: 'id', name: 'Indonesia', elite: E('Kopassus', 'forest', 'stealth'), gear: X('Tiêm kích Rafale', 'fighter', { mach: 1.8, payloadKg: 9500, note: 'Đa nhiệm, cánh tam giác có cánh mũi' }) },
  { code: 'sg', name: 'Singapore', elite: E('Commandos', 'storm', 'heal'), gear: X('Tiêm kích F-15SG', 'fighter', { mach: 2.5, payloadKg: 10400, note: 'Tiêm kích hạng nặng hai động cơ, radar mảng pha' }) },
  { code: 'au', name: 'Úc', elite: E('SASR', 'scout', 'desert'), gear: X('Tiêm kích F-35A', 'stealth_fighter', { mach: 1.6, payloadKg: 8160, note: 'Tàng hình, cảm biến mạnh, chậm hơn tiêm kích đời trước' }) },
  { code: 'ca', name: 'Canada', elite: E('JTF2', 'sniper', 'mountain'), gear: X('Tiêm kích CF-18 Hornet', 'fighter', { mach: 1.8, payloadKg: 6200, note: 'Đa nhiệm hai động cơ, đời cũ đã nâng cấp' }) },
  { code: 'br', name: 'Brazil', elite: E('1º Batalhão de Forças Especiais', 'forest', 'heal'), gear: X('Pháo phản lực Astros II', 'rockets', { rangeKm: 90, note: 'Bánh lốp, nhiều cỡ rốc két, tầm 9–90 km' }) },
  { code: 'mx', name: 'Mexico', elite: E('FES – Đặc nhiệm Hải quân', 'swim', 'storm'), gear: X('Tàu hộ vệ ARM Benito Juárez', 'frigate', { tonnes: 2570, kmh: 52, note: 'Tên lửa chống hạm, phòng không tầm ngắn, pháo 57 mm' }) },
  { code: 'za', name: 'Nam Phi', elite: E('Recces', 'scout', 'stealth'), gear: X('Trực thăng tấn công Rooivalk', 'gunship', { rangeKm: 10, kmh: 278, note: 'Pháo 20 mm, tên lửa chống tăng Mokopa tầm 10 km' }) },
  { code: 'cu', name: 'Cuba', elite: E('Avispas Negras – Ong Đen', 'forest', 'swarm'), gear: X('Tiêm kích MiG-29', 'fighter', { mach: 2.25, payloadKg: 4000, note: 'Không chiến tầm gần, mang ít bom' }) },
];

export interface Stats { hp: number; damage: number; range: number; speed: number; cost: number; limit: number; reload: number; power: string }
/** What the country's ordinary best can do: the specials must beat these. */
export const BASELINE = { infantry: { hp: 100, damage: 12, range: 5 }, tank: { hp: 600, damage: 90, range: 6 }, fighter: { hp: 260, damage: 110, speed: 5 }, artillery: { damage: 120, range: 9 } };
export const WHOLE_MAP = 999;

/** Real distance to tiles: each tenfold step in kilometres adds about four tiles; anything intercontinental reaches the whole map. */
export const tiles = (km: number): number => km >= 5500 ? WHOLE_MAP : Math.max(6, Math.min(20, Math.round(3.5 + 4.2 * Math.log10(km))));
/** Real warhead to damage: twenty times the weight gives about three and a half times the damage. */
export const blast = (kg: number): number => Math.round(48 * Math.pow(kg / 50, 0.42) / 5) * 5;

export function eliteStats(e: Elite): Stats {
  const cheap = e.traits.includes('swarm');
  return { hp: cheap ? 170 : 230, damage: cheap ? 22 : 28, range: e.traits.includes('sniper') ? 9 : 6, speed: 1.3, cost: cheap ? 420 : 600, limit: cheap ? 9 : 5, reload: 0, power: e.traits.map(t => TRAITS[t]).join('; ') };
}
export function gearStats(g: Gear): Stats {
  const r = g.real, round = (n: number) => Math.round(n / 5) * 5;
  switch (g.kind) {
    case 'strategic': return { hp: 500, damage: 0, range: WHOLE_MAP, speed: g.name.includes('Sarmat') ? 0 : 0.6, cost: 5000, limit: 1, reload: g.name.includes('Sarmat') ? 420 : 480, power: `Bắn tới mọi nơi trên bản đồ. Bật hạt nhân: đầu đạn hạt nhân${(r.payloadKg ?? 0) >= 5000 ? ', vùng nổ rộng gấp rưỡi' : ''}. Tắt hạt nhân: đầu đạn thường, sát thương ${blast(Math.min(r.payloadKg ?? 1500, 3000))}` };
    case 'theatre': return { hp: 380, damage: blast(r.payloadKg ?? 500), range: tiles(r.rangeKm!), speed: 0.8, cost: 2600, limit: 2, reload: (r.payloadKg ?? 0) >= 5000 ? 150 : 75, power: (r.mach ?? 0) >= 5 ? ((r.payloadKg ?? 0) >= 5000 ? 'Xuyên hầm: sát thương công trình ×2; không bị đánh chặn' : 'Siêu vượt âm: không bị đánh chặn') : (r.mach ? 'Bay thấp, siêu thanh: chỉ bị chặn một nửa số lần' : 'Tầm xa, có thể bị đánh chặn') };
    case 'coastal': return { hp: 360, damage: blast(r.payloadKg!), range: tiles(r.rangeKm!), speed: 0.9, cost: 2200, limit: 2, reload: 40, power: 'Sát thương tàu ×3; bắn được mục tiêu trên bờ; siêu thanh nên chỉ bị chặn một nửa số lần' };
    case 'tank': return { hp: round(BASELINE.tank.hp * 1.4 * r.tonnes! / 67), damage: 125, range: 7, speed: 1.2, cost: 1900, limit: 6, reload: 0, power: 'Giáp trước giảm 25% sát thương; bắn khi đang chạy không giảm chính xác' };
    case 'artillery': return { hp: 420, damage: 150, range: tiles(r.rangeKm!), speed: 1.0, cost: 1700, limit: 6, reload: 0, power: 'Bắn ba phát liền cùng rơi một lúc, rồi phải nạp' };
    case 'rockets': return { hp: 300, damage: 60, range: tiles(r.rangeKm!), speed: 1.3, cost: 1800, limit: 6, reload: 0, power: 'Loạt 16 quả phủ vùng rộng; chạy nhanh, bắn xong rút được ngay' };
    case 'fighter': return { hp: round(240 + (r.payloadKg ?? 0) / 110), damage: round(90 + (r.payloadKg ?? 0) / 130), range: 7, speed: +(2.6 + r.mach! * 1.5).toFixed(1), cost: round(1500 + (r.payloadKg ?? 0) / 12 + r.mach! * 200), limit: 6, reload: 0, power: (r.payloadKg ?? 0) >= 9000 ? 'Đa nhiệm: không chiến và ném bom đều mạnh' : r.mach! >= 2.2 ? 'Không chiến giỏi, mang ít bom' : 'Rẻ, quay vòng nhanh: nạp đạn ở sân bay nhanh gấp đôi' };
    case 'stealth_fighter': return { hp: 300, damage: round(90 + r.payloadKg! / 130), range: 8, speed: +(2.6 + r.mach! * 1.5).toFixed(1), cost: 2600, limit: 4, reload: 0, power: 'Tàng hình trước radar và phòng không cho tới khi nổ súng; soi mục tiêu cho cả đội' };
    case 'bomber': return { hp: 420, damage: blast(r.payloadKg!), range: 2, speed: 4.2, cost: 4200, limit: 1, reload: 120, power: 'Tàng hình: phòng không chỉ bắn được sau khi bom đã rơi; rải bom thành vệt dài' };
    case 'drone': return { hp: 160, damage: round(40 + r.payloadKg! / 25), range: 7, speed: 3.2, cost: 1300, limit: 6, reload: 0, power: 'Bay trực chiến rất lâu không cần về sân bay; mất không tốn phi công nên huấn luyện nhanh' };
    case 'gunship': return { hp: 340, damage: 95, range: tiles(r.rangeKm!), speed: 3.6, cost: 1700, limit: 6, reload: 0, power: 'Sát thương xe thiết giáp ×1,5; pháo 20 mm quét bộ binh' };
    case 'defence': return { hp: 320, damage: 0, range: tiles(r.rangeKm!), speed: 0.8, cost: 1800, limit: 4, reload: 6, power: 'Bắn hạ rốc két, đạn pháo và tên lửa bay vào vùng che: chặn 9 trên 10, trừ loại siêu vượt âm' };
    case 'carrier': return { hp: round(900 + r.tonnes! / 28), damage: 0, range: 0, speed: 0.9, cost: round(2600 + r.aircraft! * 70), limit: 1, reload: 0, power: `Sân bay nổi: mang ${Math.max(3, Math.round(r.aircraft! / 4))} máy bay, tự sửa và nạp đạn cho chúng` };
    case 'assault_ship': return { hp: round(800 + r.tonnes! / 28), damage: 30, range: 6, speed: 0.8, cost: 3000, limit: 1, reload: 0, power: `Chở ${r.tonnes! > 24000 ? 12 : 8} chỗ: lính 1 chỗ, xe 2 chỗ. Chọn quân rồi bấm vào tàu để lên; đưa tàu áp sát bờ rồi bấm U để đổ bộ. Mang ${Math.round(r.aircraft! / 5)} trực thăng` };
    case 'frigate': return { hp: 620, damage: 85, range: 11, speed: 1.3, cost: 1900, limit: 3, reload: 0, power: 'Đánh tàu, bắn bờ và phòng không tầm ngắn cho các tàu quanh nó' };
    case 'submarine': return { hp: 480, damage: 160, range: 8, speed: 1.0, cost: 2200, limit: 3, reload: 0, power: 'Lặn: chỉ tàu hộ vệ, máy bay tuần tra và radar bờ ở gần mới thấy; ngư lôi sát thương tàu ×2' };
    case 'missile_sub': return { hp: 700, damage: 0, range: WHOLE_MAP, speed: 0.8, cost: 5200, limit: 1, reload: 480, power: 'Lặn nên rất khó tìm diệt. Bật hạt nhân: phóng đầu đạn hạt nhân tới mọi nơi. Tắt hạt nhân: loạt tên lửa thường, sát thương ' + blast(2800) };
  }
}
export const NAVAL: GearKind[] = ['carrier', 'assault_ship', 'frigate', 'submarine', 'missile_sub'];

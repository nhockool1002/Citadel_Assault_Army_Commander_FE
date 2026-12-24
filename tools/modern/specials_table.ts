import { writeFileSync } from 'node:fs';
import { COUNTRIES, WHOLE_MAP, eliteStats, gearStats } from '../../src/modern/specials';
const r = (n: number) => n === WHOLE_MAP ? 'toàn bản đồ' : n === 0 ? '—' : `${n} ô`;
let md = '# Binh chủng và khí tài đặc biệt của 30 nước\n\nSố liệu ngoài đời là ước tính công khai đã làm tròn. Chỉ số trong game suy ra từ đó theo quy tắc trong `src/modern/specials.ts`.\n';
for (const c of COUNTRIES) {
  const e = eliteStats(c.elite), g = gearStats(c.gear), x = c.gear.real;
  const real = [x.rangeKm && `tầm ${x.rangeKm.toLocaleString('vi')} km`, x.payloadKg && `tải ${x.payloadKg.toLocaleString('vi')} kg`, x.mach && `Mach ${x.mach}`, x.kmh && `${x.kmh} km/h`, x.tonnes && `${x.tonnes.toLocaleString('vi')} tấn`, x.aircraft && `${x.aircraft} máy bay`].filter(Boolean).join(', ');
  md += `\n## ${c.name}\n\n**${c.elite.name}** — máu ${e.hp}, sát thương ${e.damage}, tầm ${e.range} ô, giá ${e.cost}, tối đa ${e.limit}.\n${e.power}.\n\n**${c.gear.name}** — ngoài đời: ${real}. ${x.note}.\nTrong game: máu ${g.hp}, sát thương ${g.damage || '—'}, tầm ${r(g.range)}, tốc độ ${g.speed}, giá ${g.cost}, tối đa ${g.limit}${g.reload ? `, nạp ${g.reload} giây` : ''}.\n${g.power}.\n`;
}
writeFileSync(process.argv[2], md); console.log('ok');

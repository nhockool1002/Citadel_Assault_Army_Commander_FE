// The screen before a battle: pick a country, a battlefield and the opposition.
import { BOTS, COLOURS, COUNTRIES, edgeNote, supportOf, unitsOf, type BotLevel } from './data';
import { MODERN_MAPS, type MapSpec } from './maps';
import type { Setup } from './sim';
import { deleteSave, listSaves, type Saved } from './game';

const BASE = `${import.meta.env.BASE_URL}assets/`, KEY = 'cong-thanh.modern';
const LAND: Record<string, string> = { plains: 'Đồng bằng', forest: 'Rừng', desert: 'Sa mạc', snow: 'Tuyết', mountain: 'Núi', islands: 'Quần đảo', delta: 'Châu thổ', city: 'Thành phố' };
const SKY: Record<string, string> = { clear: 'quang', cloudy: 'mây', fog: 'sương mù', wind: 'gió', snow: 'tuyết', rain: 'mưa' }, TIME: Record<string, string> = { day: 'sáng', dusk: 'chiều tà', night: 'đêm' };
interface Choice { country: string; map: string; foes: number; level: BotLevel; teams: 'ffa' | 'two'; nukes: boolean; credits: number; fog: boolean; land: string }

export function showMenu(root: HTMLElement): Promise<{ setup: Setup; me: number; fog: boolean; resume?: Saved }> {
  return new Promise(resolve => {
    let c: Choice = { country: 'vn', map: MODERN_MAPS.find(m => m.players === 4)!.id, foes: 3, level: 'normal', teams: 'ffa', nukes: false, credits: 10000, fog: true, land: '' };
    try { c = { ...c, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* first visit */ }
    if (!MODERN_MAPS.some(m => m.id === c.map)) c.map = MODERN_MAPS[0].id;

    const render = () => {
      const map = MODERN_MAPS.find(m => m.id === c.map)!, me = COUNTRIES.find(k => k.code === c.country)!, own = unitsOf(c.country).filter(u => u.national); c.foes = Math.max(1, Math.min(map.players - 1, c.foes));
      const maps = MODERN_MAPS.filter(m => !c.land || m.biome === c.land);
      root.innerHTML = `<div class="m-menu"><h1>Công Thành: Thống Lĩnh Quân Đội</h1><p class="m-sub">Chiến tranh hiện đại · 30 nước · 160 chiến trường</p>
        <div class="m-cols"><section><h3>Nước của bạn</h3><div class="m-flags">${COUNTRIES.map(k => `<button data-country="${k.code}" class="${k.code === c.country ? 'on' : ''}" title="${k.name}"><img src="${BASE}flags/${k.code}.svg" alt="${k.name}"></button>`).join('')}</div>
          <div class="m-card"><b>${me.name}</b> · ${edgeNote(c.country)}<ul>${own.map(u => `<li><b>${u.name}</b>${u.note ? ` — ${u.note}` : ''}</li>`).join('')}${supportOf(c.country, false) ? `<li class="m-soon">Trên bản đồ không có biển: <b>${supportOf(c.country, false)!.name}</b> — ${supportOf(c.country, false)!.note}</li>` : ''}</ul></div></section>
        <section><h3>Chiến trường</h3><label>Loại địa hình <select data-set="land"><option value="">Tất cả</option>${Object.entries(LAND).map(([k, n]) => `<option value="${k}"${c.land === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
          <select data-set="map" size="9" class="m-maps">${maps.map(m => `<option value="${m.id}"${m.id === c.map ? ' selected' : ''}>${m.id.slice(1)} · ${m.name} · ${m.players} nước · ${m.w}×${m.h}</option>`).join('')}</select>
          <div class="m-card"><b>${map.name}</b> · ${LAND[map.biome]} · tối đa ${map.players} nước · ${map.w}×${map.h} ô · ${TIME[map.time]}, ${SKY[map.weather]}</div>
          <label>Số đối thủ <input type="number" data-set="foes" min="1" max="${map.players - 1}" value="${c.foes}"></label>
          <label>Độ khó <select data-set="level">${(Object.keys(BOTS) as BotLevel[]).map(k => `<option value="${k}"${c.level === k ? ' selected' : ''}>${BOTS[k].name}</option>`).join('')}</select></label>
          <label>Phe <select data-set="teams"><option value="ffa"${c.teams === 'ffa' ? ' selected' : ''}>Hỗn chiến: ai cũng là địch</option><option value="two"${c.teams === 'two' ? ' selected' : ''}>Hai phe: bạn có đồng minh</option></select></label>
          <label>Tiền ban đầu <select data-set="credits">${[5000, 10000, 20000, 50000].map(v => `<option value="${v}"${c.credits === v ? ' selected' : ''}>${v.toLocaleString('vi')}</option>`).join('')}</select></label>
          <label><input type="checkbox" data-set="nukes"${c.nukes ? ' checked' : ''}> Cho phép vũ khí hạt nhân</label><label><input type="checkbox" data-set="fog"${c.fog ? ' checked' : ''}> Sương mù chiến tranh</label>
          <button class="primary" id="m-start">Vào trận</button></section></div>
        ${listSaves().length ? `<h3>Trận đã lưu</h3><div class="m-saves">${listSaves().map(s => `<div><span><b>${s.id === 'auto' ? 'Tự lưu' : 'Lưu tay'}</b> · ${s.name} · ${s.at}</span><button data-load="${s.id}">Chơi tiếp</button><button data-del="${s.id}">Xoá</button></div>`).join('')}</div>` : ''}
        <p class="m-keys">Chuột trái: chọn, ra lệnh · kéo chuột trái: chọn nhiều · chuột phải: bỏ chọn, kéo để cuộn bản đồ · lăn chuột: phóng to · D bung Xe nhà chính · A tiến công · S dừng · H về căn cứ · Ctrl+số lưu nhóm · Delete bán nhà</p></div>`;
    };
    render();
    const change = (ev: Event) => { const t = ev.target as HTMLInputElement, k = t.dataset.set as keyof Choice | undefined; if (!k) return; (c as unknown as Record<string, unknown>)[k] = t.type === 'checkbox' ? t.checked : t.type === 'number' || k === 'credits' ? +t.value : t.value; if (k === 'land') { const first = MODERN_MAPS.find(m => !c.land || m.biome === c.land); if (first && !MODERN_MAPS.some(m => m.id === c.map && (!c.land || m.biome === c.land))) c.map = first.id; } render(); };
    const click = (ev: Event) => {
      const t = ev.target as HTMLElement, flag = t.closest<HTMLElement>('[data-country]');
      if (flag) { c.country = flag.dataset.country!; render(); return; }
      const load = t.closest<HTMLElement>('[data-load]'), del = t.closest<HTMLElement>('[data-del]');
      if (del) { deleteSave(del.dataset.del!); render(); return; }
      if (load) { const s = listSaves().find(o => o.id === load.dataset.load); if (!s) return; root.removeEventListener('change', change); root.removeEventListener('click', click); root.innerHTML = ''; resolve({ setup: s.setup, me: s.me, fog: s.fog, resume: s }); return; }
      if (t.id !== 'm-start') return;
      localStorage.setItem(KEY, JSON.stringify(c)); root.removeEventListener('change', change); root.removeEventListener('click', click);
      const map: MapSpec = MODERN_MAPS.find(m => m.id === c.map)!, n = c.foes + 1, seed = (Date.now() & 0x7fffffff) || 1, others = COUNTRIES.map(k => k.code).filter(k => k !== c.country);
      let r = seed; const next = () => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return r / 0x7fffffff; }; for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
      // Spread the sides round the map's starting places rather than bunching them at the first few
      const slots = Array.from({ length: n }, (_, i) => Math.floor(i * map.players / n)), spec: MapSpec = { ...map };
      const players = Array.from({ length: n }, (_, i) => ({ country: i ? others[(i - 1) % others.length] : c.country, colour: COLOURS[i % COLOURS.length], team: c.teams === 'two' ? i % 2 : i, bot: i ? c.level : null }));
      root.innerHTML = ''; resolve({ setup: { map: spec, seed, nukes: c.nukes, credits: c.credits, players, slots } as Setup, me: 0, fog: c.fog });
    };
    root.addEventListener('change', change); root.addEventListener('click', click);
  });
}

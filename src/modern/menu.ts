// The screen before a battle: pick a country, a battlefield and who you are up against.
import { BOTS, COLOURS, COUNTRIES, NATION_COLOUR, edgeNote, supportOf, unitsOf, type BotLevel } from './data';
import { deleteSave, listSaves, type Saved } from './game';
import { G, MODERN_MAPS, O, grow, type MapSpec } from './maps';
import type { Setup } from './sim';

const BASE = `${import.meta.env.BASE_URL}assets/`, KEY = 'cong-thanh.modern.2';
const LAND: Record<string, string> = { plains: 'Đồng bằng', forest: 'Rừng', desert: 'Sa mạc', snow: 'Tuyết', mountain: 'Núi', islands: 'Quần đảo', delta: 'Châu thổ', city: 'Thành phố' };
const SKY: Record<string, string> = { clear: 'quang', cloudy: 'mây', fog: 'sương mù', wind: 'gió', snow: 'tuyết', rain: 'mưa' }, TIME: Record<string, string> = { day: 'sáng', dusk: 'chiều tà', night: 'đêm' };
const PAINT: Record<number, number[]> = { [G.GRASS]: [98, 132, 66], [G.WATER]: [62, 118, 150], [G.DIRT]: [140, 118, 84], [G.SAND]: [196, 178, 128], [G.SNOW]: [226, 230, 232], [G.ROAD]: [98, 98, 100], [G.BRIDGE]: [170, 168, 160] };
const THING: Record<number, number[]> = { [O.TREE]: [50, 88, 48], [O.ROCK]: [112, 108, 104], [O.ORE]: [232, 186, 60], [O.HOUSE]: [124, 134, 148], [O.OIL]: [30, 30, 34], [O.CRATE]: [150, 110, 60] };
/** One opponent: '' for a country drawn by lot; team 0 fights alone, 1 to 4 are the named sides. */
interface Foe { country: string; level: BotLevel; team: number }
interface Choice { country: string; map: string; level: BotLevel; team: number; nukes: boolean; credits: number; fog: boolean; land: string; foes: Foe[] }
const pictures = new Map<string, HTMLCanvasElement>();

/** The battlefield seen from above, one dot of colour for each tile. */
function picture(spec: MapSpec): HTMLCanvasElement {
  let c = pictures.get(spec.id); if (c) return c;
  const f = grow(spec); c = document.createElement('canvas'); c.width = spec.w; c.height = spec.h; const g = c.getContext('2d')!, im = g.createImageData(spec.w, spec.h);
  for (let i = 0; i < spec.w * spec.h; i++) { const p = THING[f.object[i]] ?? PAINT[f.ground[i]]; im.data[i * 4] = p[0]; im.data[i * 4 + 1] = p[1]; im.data[i * 4 + 2] = p[2]; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); (c as HTMLCanvasElement & { starts?: { x: number; y: number }[] }).starts = f.starts; pictures.set(spec.id, c); if (pictures.size > 12) pictures.delete(pictures.keys().next().value!);
  return c;
}

export function showMenu(root: HTMLElement): Promise<{ setup: Setup; me: number; fog: boolean; resume?: Saved }> {
  return new Promise(resolve => {
    let c: Choice = { country: 'vn', map: MODERN_MAPS.find(m => m.players === 4)!.id, level: 'normal', team: 0, nukes: false, credits: 10000, fog: true, land: '', foes: [] };
    try { c = { ...c, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* first visit */ }
    if (!MODERN_MAPS.some(m => m.id === c.map)) c.map = MODERN_MAPS[0].id;
    if (!Array.isArray(c.foes) || !c.foes.length) c.foes = [1, 2, 3].map(() => ({ country: '', level: c.level, team: 0 }));
    const slotsFor = (map: MapSpec, n: number) => Array.from({ length: n }, (_, i) => Math.floor(i * map.players / n));
    const paint = () => {
      const cv = root.querySelector<HTMLCanvasElement>('#m-preview'); if (!cv) return; const map = MODERN_MAPS.find(m => m.id === c.map)!, pic = picture(map), starts = (pic as HTMLCanvasElement & { starts: { x: number; y: number }[] }).starts;
      const g = cv.getContext('2d')!, S = cv.width, k = S / Math.max(map.w, map.h), ox = (S - map.w * k) / 2, oy = (S - map.h * k) / 2; g.fillStyle = '#0a0d12'; g.fillRect(0, 0, S, S); g.imageSmoothingEnabled = false; g.drawImage(pic, ox, oy, map.w * k, map.h * k);
      if (map.time !== 'day') { g.fillStyle = map.time === 'night' ? 'rgba(14,22,60,.4)' : 'rgba(190,90,30,.16)'; g.fillRect(ox, oy, map.w * k, map.h * k); }
      const used = slotsFor(map, c.foes.length + 1); g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      starts.forEach((s, i) => { const at = used.indexOf(i), x = ox + s.x * k, y = oy + s.y * k; if (at < 0) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 4, 0, 7); g.stroke(); return; }
        const code = at ? c.foes[at - 1].country : c.country; g.fillStyle = code ? NATION_COLOUR[code] : '#9aa6b6'; g.strokeStyle = at ? '#000' : '#fff'; g.lineWidth = at ? 1.5 : 3; g.beginPath(); g.arc(x, y, at ? 9 : 11, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3; const label = at ? String(at) : 'Bạn'; g.strokeText(label, x, y + (at ? 0 : -19)); g.fillText(label, x, y + (at ? 0 : -19)); });
    };
    const render = () => {
      const map = MODERN_MAPS.find(m => m.id === c.map)!, me = COUNTRIES.find(k => k.code === c.country)!, own = unitsOf(c.country).filter(u => u.national), keep = root.querySelector('.m-maps')?.scrollTop ?? -1, keepFoes = root.querySelector('.m-foes')?.scrollTop ?? 0;
      while (c.foes.length > map.players - 1) c.foes.pop(); if (!c.foes.length) c.foes.push({ country: '', level: c.level, team: 0 });
      const maps = MODERN_MAPS.filter(m => !c.land || m.biome === c.land), teams = (v: number) => `<option value="0"${v === 0 ? ' selected' : ''}>Đánh riêng</option>${[1, 2, 3, 4].map(t => `<option value="${t}"${v === t ? ' selected' : ''}>Phe ${t}</option>`).join('')}`, saves = listSaves();
      root.innerHTML = `<div class="m-menu"><h1>Công Thành: Thống Lĩnh Quân Đội</h1><p class="m-sub">Chiến tranh hiện đại · 30 nước · 160 chiến trường</p>
        <div class="m-cols"><section><h3>Nước của bạn</h3><div class="m-flags">${COUNTRIES.map(k => `<button data-country="${k.code}" class="${k.code === c.country ? 'on' : ''}" title="${k.name}" style="border-bottom:5px solid ${NATION_COLOUR[k.code]}"><img src="${BASE}flags/${k.code}.svg" alt="${k.name}"></button>`).join('')}</div>
          <div class="m-card"><i class="m-dot" style="background:${NATION_COLOUR[c.country]}"></i><b>${me.name}</b> · ${edgeNote(c.country)}<ul>${own.map(u => `<li><b>${u.name}</b>${u.note ? ` — ${u.note}` : ''}</li>`).join('')}${supportOf(c.country, false) ? `<li class="m-soon">Trên bản đồ không có biển: <b>${supportOf(c.country, false)!.name}</b> — ${supportOf(c.country, false)!.note}</li>` : ''}</ul></div>
          <h3>Đối thủ <small>(${c.foes.length} / tối đa ${map.players - 1} trên bản đồ này)</small></h3>
          <label>Phe của bạn <select data-set="team">${teams(c.team)}</select> <button id="m-more"${c.foes.length >= map.players - 1 ? ' disabled' : ''}>+ Thêm đối thủ</button> <button id="m-fill"${c.foes.length >= map.players - 1 ? ' disabled' : ''}>Thêm cho đủ ${map.players - 1}</button></label>
          <div class="m-foes">${c.foes.map((f, i) => `<div><b>${i + 1}</b><i class="m-dot" style="background:${f.country ? NATION_COLOUR[f.country] : '#9aa6b6'}"></i><select data-foe="${i}" data-field="country"><option value="">Ngẫu nhiên</option>${COUNTRIES.map(k => `<option value="${k.code}"${f.country === k.code ? ' selected' : ''}>${k.name}</option>`).join('')}</select>
            <select data-foe="${i}" data-field="level">${(Object.keys(BOTS) as BotLevel[]).map(k => `<option value="${k}"${f.level === k ? ' selected' : ''}>${BOTS[k].name}</option>`).join('')}</select><select data-foe="${i}" data-field="team">${teams(f.team)}</select><button data-drop="${i}"${c.foes.length <= 1 ? ' disabled' : ''} title="Bỏ đối thủ này">✕</button></div>`).join('')}</div></section>
        <section><h3>Chiến trường</h3><label>Loại địa hình <select data-set="land"><option value="">Tất cả</option>${Object.entries(LAND).map(([k, n]) => `<option value="${k}"${c.land === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
          <div class="m-pick"><select data-set="map" size="14" class="m-maps">${maps.map(m => `<option value="${m.id}"${m.id === c.map ? ' selected' : ''}>${m.id.slice(1)} · ${m.name} · ${m.players} nước · ${m.w}×${m.h}</option>`).join('')}</select><canvas id="m-preview" width="300" height="300"></canvas></div>
          <div class="m-card"><b>${map.name}</b> · ${LAND[map.biome]} · tối đa ${map.players} nước · ${map.w}×${map.h} ô · ${TIME[map.time]}, ${SKY[map.weather]}<br><small>Chấm màu: vị trí xuất phát của từng nước trong trận này. Vòng rỗng: chỗ còn trống.</small></div>
          <label>Tiền ban đầu <select data-set="credits">${[5000, 10000, 20000, 50000].map(v => `<option value="${v}"${c.credits === v ? ' selected' : ''}>${v.toLocaleString('vi')}</option>`).join('')}</select></label>
          <label><input type="checkbox" data-set="nukes"${c.nukes ? ' checked' : ''}> Cho phép vũ khí hạt nhân</label><label><input type="checkbox" data-set="fog"${c.fog ? ' checked' : ''}> Sương mù chiến tranh</label>
          <button class="primary" id="m-start">Vào trận</button></section></div>
        ${saves.length ? `<h3>Trận đã lưu</h3><div class="m-saves">${saves.map(s => `<div><span><b>${s.id === 'auto' ? 'Tự lưu' : 'Lưu tay'}</b> · ${s.name} · ${s.at}</span><button data-load="${s.id}">Chơi tiếp</button><button data-del="${s.id}">Xoá</button></div>`).join('')}</div>` : ''}
        <p class="m-keys">Chuột trái: chọn, ra lệnh · kéo chuột trái: chọn nhiều · chuột phải: bỏ chọn, kéo để cuộn bản đồ · lăn chuột: phóng to · D bung Xe nhà chính · A tiến công · S dừng · U xuống xe · P nhảy dù · B bắc cầu · H về căn cứ · Ctrl+số (hoặc Alt+số) gán nhóm quân, bấm số để chọn nhóm, bấm hai lần để tới chỗ nhóm · chọn Trại lính hay Xưởng xe rồi bấm ra bản đồ để đặt điểm tập kết · Delete bán nhà · Esc tạm dừng · bấm vào nhà dân để bắn phá, Ctrl+bấm vào cây hay đá để phá, dọn chỗ xây</p></div>`;
      const list = root.querySelector<HTMLElement>('.m-maps')!; if (keep >= 0) list.scrollTop = keep; else list.querySelector<HTMLElement>('option[selected]')?.scrollIntoView({ block: 'center' }); root.querySelector<HTMLElement>('.m-foes')!.scrollTop = keepFoes; paint();
    };
    render();
    const change = (ev: Event) => {
      const t = ev.target as HTMLInputElement, foe = t.dataset.foe, k = t.dataset.set as keyof Choice | undefined;
      if (foe !== undefined) { const f = c.foes[+foe], field = t.dataset.field as keyof Foe; if (field === 'team') f.team = +t.value; else if (field === 'level') f.level = t.value as BotLevel; else f.country = t.value; render(); return; }
      if (!k) return; (c as unknown as Record<string, unknown>)[k] = t.type === 'checkbox' ? t.checked : k === 'credits' || k === 'team' ? +t.value : t.value;
      if (k === 'land') { const first = MODERN_MAPS.find(m => !c.land || m.biome === c.land); if (first && !MODERN_MAPS.some(m => m.id === c.map && (!c.land || m.biome === c.land))) c.map = first.id; }
      render();
    };
    const click = (ev: Event) => {
      const t = ev.target as HTMLElement, flag = t.closest<HTMLElement>('[data-country]'), load = t.closest<HTMLElement>('[data-load]'), del = t.closest<HTMLElement>('[data-del]'), drop = t.closest<HTMLElement>('[data-drop]'), map = MODERN_MAPS.find(m => m.id === c.map)!;
      if (flag) { c.country = flag.dataset.country!; render(); return; }
      if (drop) { c.foes.splice(+drop.dataset.drop!, 1); render(); return; }
      if (t.id === 'm-more' || t.id === 'm-fill') { do c.foes.push({ country: '', level: c.foes[c.foes.length - 1]?.level ?? c.level, team: 0 }); while (t.id === 'm-fill' && c.foes.length < map.players - 1); render(); root.querySelector<HTMLElement>('.m-foes')!.scrollTop = 99999; return; }
      if (del) { deleteSave(del.dataset.del!); render(); return; }
      const leave = () => { root.removeEventListener('change', change); root.removeEventListener('click', click); root.innerHTML = ''; };
      if (load) { const s = listSaves().find(o => o.id === load.dataset.load); if (!s) return; leave(); resolve({ setup: s.setup, me: s.me, fog: s.fog, resume: s }); return; }
      if (t.id !== 'm-start') return;
      localStorage.setItem(KEY, JSON.stringify(c)); leave();
      const n = c.foes.length + 1, seed = (Date.now() & 0x7fffffff) || 1, taken = new Set([c.country, ...c.foes.map(f => f.country).filter(Boolean)]), spare = COUNTRIES.map(k => k.code).filter(k => !taken.has(k));
      let r = seed; const next = () => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return r / 0x7fffffff; }; for (let i = spare.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [spare[i], spare[j]] = [spare[j], spare[i]]; }
      // Each country fights in its own colour; if the same country is picked twice, the later one takes a spare colour
      const seen = new Set<string>(), paintOf = (code: string, i: number) => { if (!seen.has(code)) { seen.add(code); return NATION_COLOUR[code]; } return COLOURS[(i * 7 + 3) % COLOURS.length]; }, side = (team: number, i: number) => team ? team : 10 + i;
      const players = [{ country: c.country, colour: paintOf(c.country, 0), team: side(c.team, 0), bot: null as BotLevel | null }, ...c.foes.map((f, i) => { const code = f.country || spare.pop() || COUNTRIES[(i * 5) % 30].code; return { country: code, colour: paintOf(code, i + 1), team: side(f.team, i + 1), bot: f.level as BotLevel | null }; })];
      resolve({ setup: { map: { ...map }, seed, nukes: c.nukes, credits: c.credits, players, slots: slotsFor(map, n) }, me: 0, fog: c.fog });
    };
    root.addEventListener('change', change); root.addEventListener('click', click);
  });
}

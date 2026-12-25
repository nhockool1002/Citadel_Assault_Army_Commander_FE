// One battle on screen: the loop, the mouse and keys, the build bar. Everything the player does becomes a command,
// and the commands are kept, so a battle can be saved and picked up again by replaying them.
import { setMusic, setSound, sfx, soundOn, ui, unlockSound, type Sfx } from './audio';
import { botThink } from './ai';
import { BUILDINGS, COUNTRIES, NUKE_CHARGE, STARS, TPS, drillFee, type BuildingId, type UnitDef, REPAIR_SHARE, repairBase } from './data';
import { addBuilding, addUnit, apply, bdef, buildBlocker, centre, createWorld, defOf, enemies, loadOf, lowPower, pack, restore, snapshot, step, trainBlocker, unpack, type Command, type Ent, type Setup, type Snapshot } from './sim';
import { O } from './maps';
import { View } from './view';
import { speak } from './voice';

export const SAVE_VERSION = 4, SLOTS = 6;
const SAVES_KEY = 'cong-thanh.modern.saves';
/** One saved battle. `id` is 'auto' for the one the game keeps by itself, otherwise the time it was made. */
export interface Saved { v: number; id: string; name: string; at: string; setup: Setup; me: number; fog: boolean; tick: number; snap: Snapshot; explored: string }
export function listSaves(): Saved[] { try { const all = JSON.parse(localStorage.getItem(SAVES_KEY) ?? '[]') as Saved[]; return Array.isArray(all) ? all.filter(s => s?.v === SAVE_VERSION && s.snap) : []; } catch { return []; } }
export function deleteSave(id: string): void { localStorage.setItem(SAVES_KEY, JSON.stringify(listSaves().filter(s => s.id !== id))); }
/** Keeps a save, replacing one with the same id; past the limit the oldest hand-made one goes. False when the browser has no room. */
export function writeSave(s: Saved): boolean {
  const all = listSaves().filter(o => o.id !== s.id); all.unshift(s);
  for (;;) { const hand = all.filter(o => o.id !== 'auto'); if (hand.length > SLOTS) all.splice(all.lastIndexOf(hand[hand.length - 1]), 1); try { localStorage.setItem(SAVES_KEY, JSON.stringify(all)); return true; } catch { const old = all.filter(o => o !== s); if (!old.length) return false; all.splice(all.lastIndexOf(old[old.length - 1]), 1); } }
}
type Aim = null | { k: 'nuke' | 'launch'; id: number } | { k: 'support' } | { k: 'drop' };

const BASE = `${import.meta.env.BASE_URL}assets/`;
const TABS = [['build', 'Công trình'], ['defend', 'Phòng thủ'], ['barracks', 'Bộ binh'], ['factory', 'Xe'], ['airfield', 'Máy bay'], ['shipyard', 'Tàu']] as const;
type Tab = typeof TABS[number][0];
const DEV = import.meta.env.DEV || import.meta.env.VITE_DEV_MENU === '1';
const clock = (ticks: number): string => { const s = Math.max(0, Math.ceil(ticks / TPS)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function playMatch(root: HTMLElement, canvas: HTMLCanvasElement, setup: Setup, me: number, fog: boolean, resume?: Saved): Promise<void> {
  return new Promise(done => {
    const world = resume ? restore(setup, resume.snap) : createWorld(setup);
    const view = new View(canvas, world, me), my = world.players[me], country = COUNTRIES.find(c => c.code === my.country)!;
    view.fogOn = fog; if (resume?.explored) unpack(resume.explored, view.explored); const start = world.ents.find(e => e.owner === me && (e.type === 'hq' || e.type === 'mcv')) ?? world.ents.find(e => e.owner === me); if (start) { const c = centre(start); view.lookAt(c.x, c.y); }
    root.innerHTML = `
      <div class="m-top"><img class="m-flag" src="${BASE}flags/${my.country}.svg" alt=""><b>${country.name}</b><span class="m-money" title="Tiền">$ <b id="m-credits">0</b></span>
        <span class="m-power" title="Điện: đang có / đang dùng"><i id="m-power-bar"></i><em id="m-power">0 / 0</em></span><span id="m-time">0:00</span>${my.support ? `<button id="m-support" title="${my.support.note}"></button>` : ''}<span id="m-nukes"></span>
        <span class="m-grow"></span>${DEV ? '<span class="m-dev"><button id="m-dev">Cheat ▾</button><div id="m-dev-menu" hidden><button data-dev="credits">+10.000.000 tiền</button><button data-dev="power">+9999 điện</button><button data-dev="finish">Xong ngay <kbd>F2</kbd></button><button data-dev="nolimit">Mua không giới hạn: tắt</button><button data-dev="reveal">Mở bản đồ</button></div></span>' : ''}<button id="m-save">Lưu trận</button><button id="m-quit">Thoát trận</button></div>
      <div class="m-side"><canvas id="m-mini" width="220" height="220"></canvas><div class="m-tools"><button id="m-fix" title="Sửa chữa công trình (phím R): bấm rồi chọn công trình bị hư. Bấm lại vào công trình để ngừng sửa."><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16"><path d="M21.6 6.3l-3.4 3.4-3-.9-.9-3 3.4-3.4a6 6 0 0 0-7.300 7.800L2.900 17.700a2.400 2.400 0 0 0 3.400 3.400l7.500-7.500a6 6 0 0 0 7.800-7.300z" fill="#ffd84a" stroke="#1b1b1b" stroke-width="1.4" stroke-linejoin="round"/></svg> Sửa chữa <kbd>R</kbd></button></div><div class="m-tabs">${TABS.filter(([k]) => k !== 'shipyard' || world.sea).map(([k, n]) => `<button data-tab="${k}">${n}</button>`).join('')}</div><div class="m-grid" id="m-grid"></div><div class="m-tip" id="m-tip"></div></div>
      <div class="m-info" id="m-info"></div><div class="m-msg" id="m-msg"></div>`;
    const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!, mini = $<HTMLCanvasElement>('m-mini'), grid = $('m-grid'), tip = $('m-tip'), info = $('m-info'), msg = $('m-msg');
    let tab: Tab = 'build', placing: BuildingId | null = null, aim: Aim = null, attackMove = false, fixing = false, mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 }, mouseSeen = false, over = false, raf = 0, last = performance.now(), bank = 0, msgUntil = 0, alertAt: { x: number; y: number } | null = null, lastAlarm = -999;
    let chimed = -1e9;
    let paused = false, pausedAt = 0; const curtain = document.createElement('div'); curtain.className = 'm-pause'; curtain.hidden = true; curtain.innerHTML = '<div><h2>Tạm dừng</h2><p>Trận đấu đang đứng yên. Nhấn <kbd>Esc</kbd> để chơi tiếp.</p><button class="primary" data-pause="go">Chơi tiếp</button> <button data-pause="save">Lưu trận</button> <button data-pause="quit">Thoát trận</button><p class="m-gfx">Hình ảnh: <button data-gfx="auto">Tự động</button> <button data-gfx="sharp">Nét nhất</button> <button data-gfx="fast">Nhanh nhất</button><br><small id="m-gfx-note"></small></p><p class="m-gfx">Âm thanh: <button data-snd="1">Bật</button> <button data-snd="0">Tắt</button></p></div>'; root.appendChild(curtain);
    // How finely the picture is drawn. On 'auto' it starts sharp and steps down while the machine cannot keep up, never back up within a battle, so it does not flicker between the two.
    const full = Math.min(2, window.devicePixelRatio || 1), STEPS = [full, 1.5, 1.25, 1].filter((v, i) => i === 0 || v < full); let gfx = (() => { try { return localStorage.getItem('cong-thanh.modern.gfx') ?? 'auto'; } catch { return 'auto'; } })(), step_ = 0, slow = 0, counted = 0;
    const gfxShow = () => { for (const b of curtain.querySelectorAll<HTMLElement>('[data-gfx]')) b.classList.toggle('primary', b.dataset.gfx === gfx); curtain.querySelector('#m-gfx-note')!.textContent = gfx === 'auto' ? (step_ ? 'Đang tự giảm độ nét để giữ trận đấu mượt.' : 'Tự giảm độ nét khi máy chạy không kịp.') : gfx === 'sharp' ? 'Luôn vẽ nét nhất, kể cả khi chậm.' : 'Vẽ ít điểm ảnh nhất: mượt nhất, hình hơi mềm.'; };
    const sndShow = () => { for (const b of curtain.querySelectorAll<HTMLElement>('[data-snd]')) b.classList.toggle('primary', (b.dataset.snd === '1') === soundOn()); };
    const gfxSet = (mode: string) => { gfx = mode; try { localStorage.setItem('cong-thanh.modern.gfx', mode); } catch { /* private window */ } step_ = 0; slow = counted = 0; view.setScale(mode === 'fast' ? 1 : full); gfxShow(); };
    const WRENCH = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="28" height="28"><path d="M21.6 6.3l-3.4 3.4-3-.9-.9-3 3.4-3.4a6 6 0 0 0-7.300 7.800L2.900 17.700a2.400 2.400 0 0 0 3.400 3.400l7.500-7.500a6 6 0 0 0 7.800-7.300z" fill="#ffd84a" stroke="#1b1b1b" stroke-width="1.4" stroke-linejoin="round"/></svg>')}") 5 23, cell`;
    const setFix = (on: boolean) => { fixing = on; if (on) { placing = null; aim = null; attackMove = false; } root.querySelector('#m-fix')!.classList.toggle('on', on); };
    const pause = (on: boolean) => { if (over || paused === on) return; paused = on; curtain.hidden = !on; ui('pause'); if (on) { pausedAt = performance.now(); setMusic('calm'); } else { view.resume(performance.now() - pausedAt); last = performance.now(); bank = 0; setMusic('march'); } };
    const selected = new Set<number>(), groups: number[][] = [], keys = new Set<string>(); let lastGroup = { n: -1, t: 0 }; let drag: { x: number; y: number; moved: boolean; button: number; camX: number; camY: number } | null = null;
    const send = (c: Command) => apply(world, me, c), say = (text: string, ms = 3500) => { msg.textContent = text; msgUntil = performance.now() + ms; };
    const save = (auto = true): boolean => { if (over || world.winner !== -1) return false; const now = new Date(); return writeSave({ v: SAVE_VERSION, id: auto ? 'auto' : String(now.getTime()), name: `${country.name} · ${setup.map.name} · phút ${Math.floor(world.tick / (60 * TPS))}`, at: now.toLocaleString('vi-VN'), setup, me, fog, tick: world.tick, snap: snapshot(world), explored: pack(view.explored) }); };
    const sel = (): Ent[] => [...selected].map(id => world.byId.get(id)).filter((e): e is Ent => !!e && e.hp > 0);
    const kindOf = (e: Ent) => { const d = defOf(world, e); return d.sea ? 'sea' as const : d.armour === 'air' ? 'air' as const : d.national === 'elite' ? 'elite' as const : d.armour === 'inf' ? 'inf' as const : 'veh' as const; };
    const units = Object.values(my.units), items = (t: Tab): (BuildingId | UnitDef)[] => t === 'build' ? (Object.keys(BUILDINGS) as BuildingId[]).filter(b => b !== 'hq' && !BUILDINGS[b].defence && (b !== 'silo' || setup.nukes) && (b !== 'shipyard' || world.sea)) : t === 'defend' ? (Object.keys(BUILDINGS) as BuildingId[]).filter(b => BUILDINGS[b].defence) : units.filter(u => u.from === t);

    // ---------------- the build bar
    const icon = (c: HTMLCanvasElement, path: string, unit: boolean) => { const im = view.image(path); if (!im) return false; const g = c.getContext('2d')!; g.clearRect(0, 0, c.width, c.height); if (unit) { const n = im.naturalHeight > im.naturalWidth / 8 * 1.5 ? im.naturalWidth / 8 : im.naturalHeight, s = view.sizeOf(path.split('/').pop()!.replace('.png', '')); if (!s) return false; const foot = s <= 80, k = c.height / s * (foot ? 1.5 : s >= 260 ? 2.6 : 1.9), oy = foot ? 0.6 : 0.66; g.imageSmoothingQuality = 'high'; g.drawImage(im, foot ? n * 6 : n, 0, n, n, c.width / 2 - s * k / 2, c.height * 0.56 - s * k * oy, s * k, s * k); } else { const s = im.naturalWidth, bb = { hq: 0.7, airfield: 0.95, factory: 0.85, shipyard: 0.9, academy: 0.85 } as Record<string, number>, k = c.width / (s * (bb[path.split('/').pop()!.replace('.png', '')] ?? 0.62)); g.drawImage(im, c.width / 2 - s * k / 2, c.height / 2 - s * k * 0.58, s * k, s * k); } return true; };
    const fillGrid = () => {
      grid.innerHTML = items(tab).map(it => { const b = typeof it === 'string', id = b ? it : it.id, cost = b ? BUILDINGS[it].cost : it.cost, nat = !b && it.national; return `<button class="m-item${nat ? ' m-nat' : ''}" data-id="${id}" data-b="${b ? 1 : 0}"><canvas width="136" height="100"></canvas><span class="m-cost">${cost}</span><span class="m-q"></span></button>`; }).join('');
      root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    };
    const refresh = () => {
      $('m-credits').textContent = String(Math.floor(my.credits)); $('m-power').textContent = `${my.made} / ${my.used}`; $('m-power-bar').style.width = `${Math.min(100, my.used ? my.made / my.used * 60 : 100)}%`; $('m-power-bar').className = lowPower(my) ? 'low' : '';
      $('m-time').textContent = clock(world.tick);
      if (my.support) { const b = $<HTMLButtonElement>('m-support'), wait = my.supportAt - world.tick; b.textContent = `${my.support.name} · $${my.support.cost}${!my.has.tech ? ' · cần Trung tâm công nghệ' : wait > 0 ? ` · ${clock(wait)}` : ' · SẴN SÀNG'}`; b.classList.toggle('ready', !!my.has.tech && wait <= 0); }
      const name = (o: number) => COUNTRIES.find(c => c.code === world.players[o].country)!.name;
      $('m-nukes').innerHTML = world.ents.filter(e => e.type === 'silo' && e.built >= 1).map(e => `<span style="color:${world.players[e.owner].colour}">☢ ${name(e.owner)} ${e.charge >= NUKE_CHARGE ? 'SẴN SÀNG' : clock(NUKE_CHARGE - e.charge)}</span>`).join('')
        + (setup.nukes ? world.ents.filter(e => !e.b && defOf(world, e).strike).map(e => { const r = defOf(world, e).strike!.reload * TPS; return `<span style="color:${world.players[e.owner].colour}">☢ ${name(e.owner)} ${e.charge >= r ? 'SẴN SÀNG' : clock(r - e.charge)}</span>`; }).join('') : '');
      grid.querySelectorAll<HTMLButtonElement>('.m-item').forEach(btn => {
        const id = btn.dataset.id!, b = btn.dataset.b === '1', c = btn.querySelector('canvas')!;
        if (!c.dataset.done && icon(c, b ? `modern/buildings/${id}.png` : `modern/units/${my.units[id].sprite}.png`, !b)) c.dataset.done = '1';
        const why = b ? buildBlocker(world, me, id as BuildingId, 0, 0, false) : trainBlocker(world, me, id); btn.classList.toggle('locked', !!why && why !== 'Không đủ tiền'); btn.classList.toggle('poor', why === 'Không đủ tiền'); btn.dataset.why = why;
        let q = 0; if (!b) for (const e of world.ents) if (e.owner === me) for (const k of e.queue) if (k.type === id) q++; btn.querySelector('.m-q')!.textContent = q ? `×${q}` : b && placing === id ? 'đặt' : '';
      });
      const s = sel(), act = (a: string, label: string) => ` <button data-act="${a}">${label}</button>`;
      if (fixing) info.innerHTML = '<b>Sửa chữa</b> — bấm vào công trình bị hư của bạn để sửa (tốn tiền dần theo mức hư, sửa toàn bộ tốn nửa giá công trình); bấm lần nữa để ngừng · chuột phải hoặc Esc để thôi';
      else if (!s.length) info.innerHTML = aim ? `<b>${aim.k === 'drop' ? 'Chọn nơi nhảy dù' : aim.k === 'support' ? 'Chọn mục tiêu chi viện' : 'Chọn mục tiêu cho tên lửa'}</b> — chuột phải để huỷ` : placing ? `<b>Đặt ${BUILDINGS[placing].name}</b> — chuột trái để đặt, chuột phải để huỷ` : attackMove ? '<b>Tiến công:</b> bấm vào nơi cần đánh tới' : '';
      else if (s.length === 1) {
        const e = s[0], d = e.b ? null : defOf(world, e), own = e.owner === me;
        info.innerHTML = `<b>${e.b ? bdef(e).name : d!.name}</b> ${Math.ceil(e.hp)}/${e.max}` + (d?.weapon ? ` · sát thương ${d.damage} · tầm ${d.range} ô` : '') + (e.kills ? ` · hạ ${e.kills}` : '') + (e.b && ['barracks', 'factory', 'shipyard'].includes(e.type) && own ? ' · <i>bấm ra bản đồ để đặt điểm tập kết</i>' : '') + (d?.ammo ? ` · đạn ${e.ammo}/${d.ammo}` : '') + (d?.carry ? ` · chở ${loadOf(world, e)}/${d.carry} chỗ` : '')
          + (!own ? '' : (d?.role === 'mcv' ? act('deploy', 'Bung ra (D)') : '') + (e.type === 'hq' ? act('pack', 'Gói lại thành xe') : '') + (e.b && e.type !== 'hq' ? act('sell', 'Bán (Delete)') : '') + (e.type === 'silo' && e.charge >= NUKE_CHARGE ? act('nuke', 'Phóng') : '')
            + (d?.strike ? (e.charge >= d.strike.reload * TPS ? act('launch', 'Phóng tên lửa') : ` · nạp ${clock(d.strike.reload * TPS - e.charge)}`) : '') + (e.riders.length ? act('unload', 'Xuống xe (U)') : '') + (d?.bridge ? (e.charge >= 60 * TPS ? act('bridge', 'Bắc cầu (B)') : ` · cầu ${clock(60 * TPS - e.charge)}`) : '') + (d?.traits?.includes('paradrop') ? (e.charge >= 60 * TPS ? act('drop', 'Nhảy dù (P)') : ` · dù ${clock(60 * TPS - e.charge)}`) : ''))
          + (e.queue.length ? ` · đang làm: ${e.queue.map(q => my.units[q.type].name).join(', ')}` : '') + (d?.note ? `<br><small>${d.note}</small>` : '');
      } else info.innerHTML = `<b>${s.length} đơn vị</b> · S dừng · A tiến công · Ctrl+số gán nhóm, bấm số để chọn · U xuống xe · P nhảy dù · bấm vào nhà dân để phá · Ctrl+bấm vào cây, đá để phá`;
      if (performance.now() > msgUntil) msg.textContent = '';
    };
    fillGrid();
    const deploy = () => { for (const e of sel()) if (!e.b && e.owner === me && defOf(world, e).role === 'mcv') { send({ k: 'deploy', id: e.id }); if (world.byId.has(e.id)) say('Không đủ chỗ trống để bung ra: cần 4×4 ô đất phẳng'); else { selected.clear(); ui('place'); } } };
    const unload = () => { for (const e of sel()) if (e.owner === me && e.riders.length) { send({ k: 'unload', id: e.id }); if (e.riders.length) say('Tàu phải áp sát bờ (trong 4 ô) mới đổ bộ được'); } };
    const bridge = () => { for (const e of sel()) if (e.owner === me && !e.b && defOf(world, e).bridge) { const was = e.charge; send({ k: 'bridge', id: e.id }); say(e.charge < was ? 'Đã bắc cầu' : 'Không bắc được: xe phải quay mặt ra sông hẹp, bờ bên kia trong 14 ô'); } };
    const click = (ev: Event) => {
      const t = ev.target as HTMLElement, tb = t.closest<HTMLElement>('[data-tab]'), it = t.closest<HTMLElement>('.m-item'), dev = t.closest<HTMLElement>('[data-dev]'), a = t.closest<HTMLElement>('[data-act]'); unlockSound();
      const sn = t.closest<HTMLElement>('[data-snd]'); if (sn) { setSound(sn.dataset.snd === '1'); sndShow(); ui('click'); return; }
      const gx = t.closest<HTMLElement>('[data-gfx]'); if (gx) { gfxSet(gx.dataset.gfx!); return; }
      const pz = t.closest<HTMLElement>('[data-pause]'); if (pz) { const k = pz.dataset.pause; if (k === 'go') pause(false); else if (k === 'save') { const ok = save(false); pz.textContent = ok ? 'Đã lưu ✓' : 'Không lưu được'; } else { pause(false); save(); finish('Bạn đã rời trận', false, true); } return; }
      if (t.closest('#m-fix')) { setFix(!fixing); return; }
      if (tb) { tab = tb.dataset.tab as Tab; fillGrid(); refresh(); }
      else if (it) {
        const id = it.dataset.id!, why = it.dataset.why;
        if (why) { say(why); ui('deny'); return; }
        if (it.dataset.b === '1') { placing = id as BuildingId; aim = null; selected.clear(); }
        else { const from = my.units[id].from; let at: Ent | null = null; for (const e of world.ents) if (e.owner === me && e.type === from && e.built >= 1 && (!at || e.queue.length < at.queue.length)) at = e; if (at) { send({ k: 'train', at: at.id, type: id }); ui('click'); } }
        refresh();
      } else if (dev) { send({ k: 'cheat', what: dev.dataset.dev as 'credits' }); if (dev.dataset.dev === 'nolimit') dev.textContent = `Mua không giới hạn: ${my.free ? 'BẬT' : 'tắt'}`; else if (dev.dataset.dev === 'power') say('+9999 điện', 1500); refresh(); }
      else if (t.id === 'm-dev') { const m = $('m-dev-menu'); m.hidden = !m.hidden; }
      else if (t.id === 'm-support') { if (!my.has.tech) say('Cần Trung tâm công nghệ'); else if (world.tick < my.supportAt) say('Chi viện chưa sẵn sàng'); else if (my.credits < my.support!.cost) say('Không đủ tiền'); else { aim = { k: 'support' }; placing = null; selected.clear(); } }
      else if (a) { const e = sel()[0]; if (!e) return; const k = a.dataset.act; if (k === 'deploy') deploy(); else if (k === 'sell') send({ k: 'sell', id: e.id }); else if (k === 'pack') { send({ k: 'pack', id: e.id }); selected.clear(); } else if (k === 'unload') unload(); else if (k === 'bridge') bridge(); else if (k === 'drop') aim = { k: 'drop' }; else if (k === 'nuke' || k === 'launch') { aim = { k, id: e.id }; selected.clear(); } }
      else if (t.id === 'm-save') say(save(false) ? `Đã lưu trận (giữ tối đa ${SLOTS} bản lưu tay, bản cũ nhất sẽ bị thay)` : 'Không lưu được: trình duyệt hết chỗ chứa')
      else if (t.id === 'm-quit') { save(); finish('Bạn đã rời trận', false, true); }
    };
    root.addEventListener('click', click);
    grid.addEventListener('contextmenu', ev => { ev.preventDefault(); const it = (ev.target as HTMLElement).closest<HTMLElement>('.m-item'); if (!it || it.dataset.b === '1') return; const from = my.units[it.dataset.id!].from; for (const e of world.ents) if (e.owner === me && e.type === from && e.queue.some(q => q.type === it.dataset.id)) { send({ k: 'cancel', at: e.id }); break; } });
    grid.addEventListener('mousemove', ev => { const it = (ev.target as HTMLElement).closest<HTMLElement>('.m-item'); if (!it) { tip.textContent = ''; return; } const id = it.dataset.id!, b = it.dataset.b === '1'; if (b) { const d = BUILDINGS[id as BuildingId]; tip.innerHTML = `<b>${d.name}</b> · $${d.cost} · điện ${d.power > 0 ? '+' : ''}${d.power}<br>${d.note}${it.dataset.why ? `<br><i>${it.dataset.why}</i>` : ''}`; } else { const d = my.units[id]; tip.innerHTML = `<b>${d.name}</b> · $${d.cost}<br>Máu ${d.hp}${d.weapon ? ` · sát thương ${d.damage} · tầm ${d.range} ô` : ''}${d.note ? `<br>${d.note}` : ''}${it.dataset.why ? `<br><i>${it.dataset.why}</i>` : ''}`; } });
    grid.addEventListener('mouseleave', () => { tip.textContent = ''; });

    // ---------------- mouse on the battlefield
    const pick = (px: number, py: number): Ent | null => {
      const [wx, wy] = view.toWorld(px, py); let best: Ent | null = null, bd = Infinity;
      for (const e of world.ents) { if (!view.shown(e)) continue; if (e.b) { const d = bdef(e); if (wx >= e.x && wx < e.x + d.w && wy >= e.y && wy < e.y + d.h && bd === Infinity) best = e; continue; } const [sx, sy] = view.toScreen(e.x, e.y), dx = sx / view.dpr - px, dy = (sy - (e.fly ? 56 : 12) * view.zoom) / view.dpr - py, d = Math.hypot(dx, dy); if (d < 26 * view.zoom / view.dpr && d < bd) { bd = d; best = e; } }
      return best;
    };
    const spotFor = (px: number, py: number, type: BuildingId): { x: number; y: number } => { const [wx, wy] = view.toWorld(px, py), d = BUILDINGS[type]; return { x: Math.round(wx - d.w / 2), y: Math.round(wy - d.h / 2) }; };
    const order = (px: number, py: number, force = false) => {
      const s = sel().filter(e => e.owner === me); if (!s.length) return; const t = pick(px, py), [wx, wy] = view.toWorld(px, py), ids = s.filter(e => !e.b).map(e => e.id);
      const makers = s.filter(e => e.b && ['barracks', 'factory', 'shipyard'].includes(e.type)); if (makers.length && !s.some(e => !e.b)) { for (const m of makers) send({ k: 'rally', at: m.id, x: wx, y: wy }); view.ping(wx, wy, false); say('Đã đặt điểm tập kết: quân mới ra sẽ tự chạy tới đây'); return; }
      if (!ids.length) return; const lead = s.find(e => !e.b)!;
      const thing = wx >= 0 && wy >= 0 && wx < world.w && wy < world.h ? world.field.object[Math.floor(wy) * world.w + Math.floor(wx)] : O.NONE;
      if (t && enemies(world, me, t.owner)) { send({ k: 'attack', ids, target: t.id }); speak(kindOf(lead), 'attack'); const c = centre(t); view.ping(c.x, c.y, true); }
      else if (!t && (thing === O.HOUSE || (force && (thing === O.TREE || thing === O.ROCK)))) { send({ k: 'raze', ids, x: wx, y: wy }); view.ping(Math.floor(wx) + 0.5, Math.floor(wy) + 0.5, true); speak(kindOf(lead), 'attack'); say(s.some(e => !e.b && defOf(world, e).weapon) ? 'Phá dọn cả cụm quanh điểm bấm' : 'Đơn vị này không có vũ khí để phá', 1800); }
      else { const hv = s.filter(e => !e.b && defOf(world, e).role === 'harvester'), i = Math.floor(wy) * world.w + Math.floor(wx); if (hv.length && world.ore[i] > 0) send({ k: 'harvest', ids: hv.map(e => e.id) }); else send({ k: 'move', ids, x: wx, y: wy, attack: attackMove }); view.ping(wx, wy, attackMove); speak(kindOf(lead), attackMove ? 'attack' : 'go'); }
      attackMove = false;
    };
    const down = (ev: MouseEvent) => { unlockSound(); const dm = root.querySelector<HTMLElement>('#m-dev-menu'); if (dm) dm.hidden = true; drag = { x: ev.clientX, y: ev.clientY, moved: false, button: ev.button, camX: view.camX, camY: view.camY }; };
    const move = (ev: MouseEvent) => { mouse = { x: ev.clientX, y: ev.clientY }; mouseSeen = true; if (!drag) return; if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 5) drag.moved = true; if (drag.button === 2 && drag.moved) { view.camX = drag.camX - (ev.clientX - drag.x) * view.dpr / view.zoom; view.camY = drag.camY - (ev.clientY - drag.y) * view.dpr / view.zoom; } };
    const up = (ev: MouseEvent) => {
      const d = drag; drag = null; if (!d || over || paused) return;
      if (d.button === 2) { if (!d.moved) { if (placing || aim || attackMove || fixing) { placing = null; aim = null; attackMove = false; setFix(false); } else selected.clear(); } return; }
      if (d.button !== 0) return;
      if (fixing) { if (d.moved) return; const t = pick(ev.clientX, ev.clientY); if (!t || !t.b || t.owner !== me) say('Chọn một công trình của bạn để sửa'); else if (t.built < 1) say('Công trình đang xây, chưa sửa được'); else if (t.hp >= t.max) say('Công trình còn nguyên vẹn'); else { const d0 = BUILDINGS[t.type as BuildingId]; const was = !!t.fix, fee = Math.round(repairBase(t.type as BuildingId) * REPAIR_SHARE * (1 - t.hp / t.max)); send({ k: 'repair', id: t.id }); ui('repair'); say(was ? `Ngừng sửa ${d0.name}` : `Đang sửa ${d0.name} · khoảng $${fee}`, 2200); } return; }
      if (placing) { const at = spotFor(ev.clientX, ev.clientY, placing), why = buildBlocker(world, me, placing, at.x, at.y); if (why) say(why); else { send({ k: 'build', type: placing, x: at.x, y: at.y }); ui('place'); if (!ev.shiftKey && placing !== 'wall') placing = null; } return; }
      if (aim) { const [x, y] = view.toWorld(ev.clientX, ev.clientY); if (aim.k === 'support') send({ k: 'support', x, y }); else if (aim.k === 'drop') send({ k: 'drop', ids: [...selected], x, y }); else if (aim.k === 'nuke') send({ k: 'nuke', at: aim.id, x, y }); else send({ k: 'launch', id: aim.id, x, y }); aim = null; return; }
      if (d.moved) { const x0 = Math.min(d.x, ev.clientX), x1 = Math.max(d.x, ev.clientX), y0 = Math.min(d.y, ev.clientY), y1 = Math.max(d.y, ev.clientY); if (!ev.shiftKey) selected.clear(); for (const e of world.ents) { if (e.owner !== me || e.b) continue; const [sx, sy] = view.toScreen(e.x, e.y), px = sx / view.dpr, py = sy / view.dpr; if (px >= x0 && px <= x1 && py >= y0 && py <= y1) selected.add(e.id); } const f = sel()[0]; if (f) speak(kindOf(f), 'pick'); return; }
      const t = pick(ev.clientX, ev.clientY), mine = sel().filter(e => e.owner === me), ship = !!t && !t.b && !!defOf(world, t).sea, foot = mine.filter(e => !e.b && !e.fly && !defOf(world, e).sea && (ship || defOf(world, e).armour === 'inf'));
      if (t && t.owner === me && !t.b && defOf(world, t).carry && foot.length && !selected.has(t.id)) { send({ k: 'load', ids: foot.map(e => e.id), into: t.id }); say(ship ? 'Lên tàu: quân sẽ ra bờ gần tàu rồi lên' : 'Lên xe'); }
      else if (t && t.owner === me && t.type === 'academy' && t.built >= 1 && mine.some(e => !e.b)) { const able = mine.filter(e => !e.b && !e.fly && !defOf(world, e).sea && !defOf(world, e).role && e.kills < STARS[1]), fee = able.reduce((n, e) => n + drillFee(defOf(world, e).cost, e.kills), 0); if (!able.length) say('Không đơn vị nào huấn luyện thêm được (máy bay, tàu, xe khai thác và đơn vị đã hai sao thì không)'); else { send({ k: 'enrol', ids: able.map(e => e.id), at: t.id }); say(`Đưa ${able.length} đơn vị vào huấn luyện · tổng phí $${fee}${fee > my.credits ? ' — không đủ tiền cho tất cả' : ''}`, 4000); const c = centre(t); view.ping(c.x, c.y, false); } }
      else if (t && t.owner === me && !attackMove) { if (ev.detail >= 2 && !t.b) { for (const e of world.ents) if (e.owner === me && e.type === t.type) { const [sx, sy] = view.toScreen(e.x, e.y); if (sx > 0 && sy > 0 && sx < canvas.width && sy < canvas.height) selected.add(e.id); } } else { if (!ev.shiftKey) selected.clear(); selected.add(t.id); } if (!t.b) speak(kindOf(t), 'pick'); }
      else if (mine.length) order(ev.clientX, ev.clientY, ev.ctrlKey || ev.metaKey);
      else if (t) { selected.clear(); selected.add(t.id); }
    };
    const wheel = (ev: WheelEvent) => { ev.preventDefault(); view.zoomAt(ev.clientX, ev.clientY, Math.exp(-ev.deltaY * 0.0012)); };
    const key = (ev: KeyboardEvent) => {
      if (over) return; const k = ev.key.toLowerCase(); keys.add(k);
      if (k === 'f2' && DEV) { ev.preventDefault(); send({ k: 'cheat', what: 'finish' }); say('Xong ngay', 900); return; }
      if (k === 'escape') { ev.preventDefault(); if (paused) pause(false); else if (placing || aim || attackMove || fixing) { placing = null; aim = null; attackMove = false; setFix(false); } else pause(true); return; }   // Esc backs out of what you were doing; with nothing to back out of, it stops the clock
      if (paused) return;
      if (k === 'r') { setFix(!fixing); return; }
      if (k === 'd') deploy(); else if (k === 's') send({ k: 'stop', ids: [...selected] }); else if (k === 'a') { if (sel().some(e => !e.b)) attackMove = true; }
      else if (k === 'u') unload(); else if (k === 'b') bridge(); else if (k === 'p') { if (sel().some(e => !e.b && defOf(world, e).traits?.includes('paradrop'))) aim = { k: 'drop' }; }
      else if (k === 'delete') { for (const e of sel()) if (e.b && e.owner === me) send({ k: 'sell', id: e.id }); }
      else if (k === 'h') { const hq = world.ents.find(e => e.owner === me && (e.type === 'hq' || e.type === 'mcv')); if (hq) { const c = centre(hq); view.lookAt(c.x, c.y); } }
      else if (k === ' ') { ev.preventDefault(); if (alertAt) view.lookAt(alertAt.x, alertAt.y); }
      else if (/^Digit[0-9]$/.test(ev.code) || /^[0-9]$/.test(k)) {   // by the key itself, so Alt and Shift do not change which number it is
        const n = /^Digit[0-9]$/.test(ev.code) ? +ev.code.slice(5) : +k, now = performance.now();
        if (ev.ctrlKey || ev.metaKey || ev.altKey) { ev.preventDefault(); const ids = sel().filter(e => e.owner === me && !e.b).map(e => e.id); if (!ids.length) { say('Chọn quân trước rồi mới gán nhóm'); return; } for (let i = 0; i < 10; i++) if (groups[i]) groups[i] = groups[i].filter(id => !ids.includes(id)); groups[n] = ids; say(`Đã gán ${ids.length} đơn vị vào nhóm ${n} — bấm ${n} để chọn, bấm hai lần để tới nơi`, 2600); }
        else if (groups[n]?.length) { groups[n] = groups[n].filter(id => world.byId.has(id)); selected.clear(); for (const id of groups[n]) selected.add(id); const g0 = world.byId.get(groups[n][0]); if (g0) { speak(kindOf(g0), 'pick'); if (lastGroup.n === n && now - lastGroup.t < 450) view.lookAt(g0.x, g0.y); } lastGroup = { n, t: now }; }
        view.groups.clear(); groups.forEach((list, i) => list?.forEach(id => view.groups.set(id, i)));
      }
    };
    const keyUp = (ev: KeyboardEvent) => keys.delete(ev.key.toLowerCase()), noMenu = (ev: Event) => ev.preventDefault(), resize = () => view.resize(), leave = () => save();
    const miniGo = (ev: MouseEvent) => { if (ev.buttons & 1) { const r = mini.getBoundingClientRect(), [x, y] = view.miniToWorld(mini, ev.clientX - r.left, ev.clientY - r.top); view.lookAt(x, y); } };
    canvas.addEventListener('mousedown', down); window.addEventListener('mousemove', move); window.addEventListener('mouseup', up); canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('contextmenu', noMenu);
    // Gone to another window: the pointer's last place and any key held are forgotten, or the map would keep sliding away while nobody is looking
    const away = () => { mouseSeen = false; keys.clear(); drag = null; }; window.addEventListener('blur', away); document.documentElement.addEventListener('mouseleave', away);
    window.addEventListener('keydown', key); window.addEventListener('keyup', keyUp); window.addEventListener('resize', resize); window.addEventListener('beforeunload', leave); mini.addEventListener('mousedown', miniGo); mini.addEventListener('mousemove', miniGo);

    // ---------------- the loop
    const finish = (title: string, won: boolean, keep = false) => {
      if (over) return; over = true; ui(won ? 'win' : 'lose'); setMusic('calm'); if (!keep) deleteSave('auto');
      const rows = world.players.map(p => `<tr style="color:${p.colour}"><td><img src="${BASE}flags/${p.country}.svg" alt=""> ${COUNTRIES.find(c => c.code === p.country)!.name}${p.id === me ? ' (bạn)' : ''}</td><td>${p.stats.built}</td><td>${p.stats.trained}</td><td>${p.stats.killed}</td><td>${p.stats.lost}</td><td>${p.stats.mined}</td></tr>`).join('');
      const end = document.createElement('div'); end.className = 'm-end'; end.innerHTML = `<div><h2>${title}</h2><p>Thời gian: ${clock(world.tick)}${keep ? ' · trận đã được lưu, có thể chơi tiếp từ màn hình chính' : ''}</p><table><tr><th>Nước</th><th>Xây</th><th>Huấn luyện</th><th>Hạ</th><th>Mất</th><th>Quặng</th></tr>${rows}</table><button class="primary" id="m-back">Về màn hình chính</button></div>`; root.appendChild(end);
      end.querySelector('#m-back')!.addEventListener('click', () => { cancelAnimationFrame(raf); root.removeEventListener('click', click); canvas.removeEventListener('mousedown', down); window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); window.removeEventListener('blur', away); document.documentElement.removeEventListener('mouseleave', away); canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('contextmenu', noMenu); window.removeEventListener('keydown', key); window.removeEventListener('keyup', keyUp); window.removeEventListener('resize', resize); window.removeEventListener('beforeunload', leave); root.innerHTML = ''; done(); });
    };
    // How loud and how far to one side a thing sounds from where the camera is: full in the middle of the screen, fading out a screen and a half away; fainter still when it is under the fog
    const SHOT_SOUND: Record<string, Sfx> = { small: 'small', sniper: 'sniper', ap: 'ap', he: 'he', missile: 'missile', aa: 'aa', flame: 'flame', shock: 'shock', sonic: 'sonic', laser: 'laser' }; let flameAt = NaN;   // where the last jet of flame fell: its spread is no explosion, and makes no bang
    const hear = (x: number, y: number): [number, number] => { const [sx, sy] = view.toScreen(x, y), W = canvas.width, H = canvas.height, dx = (sx - W / 2) / (W / 2), dy = (sy - H / 2) / (H / 2), far = Math.hypot(dx, dy), i = Math.floor(y) * world.w + Math.floor(x); return [Math.max(0, 1 - far / 2.6) * (fog && !world.reveal && !view.visible[i] ? 0.3 : 1), Math.max(-1, Math.min(1, dx * 0.7))]; };
    const events = () => {
      for (const ev of world.events) {
        if (ev.k === 'attacked' && ev.owner === me && world.tick - lastAlarm > 200) { lastAlarm = world.tick; alertAt = { x: ev.x, y: ev.y }; say('Quân ta đang bị tấn công — phím cách để tới nơi'); ui('alarm'); setMusic('battle'); }
        else if (ev.k === 'ready' && ev.owner === me) ui('ready'); else if (ev.k === 'built' && ev.owner === me) { say(`${BUILDINGS[ev.type as BuildingId].name} đã xong`, 2000); ui('built'); }
        else if (ev.k === 'siren') { say(`☢ ${COUNTRIES.find(c => c.code === world.players[ev.owner].country)!.name} vừa phóng tên lửa hạt nhân!`, 6000); ui('siren'); } else if (ev.k === 'nuke') sfx('nuke');
        else if (ev.k === 'incoming' && enemies(world, me, ev.owner)) { say('Phát hiện đòn tập kích từ xa!', 4000); ui('siren'); } else if (ev.k === 'crate' && ev.owner === me) { say('Nhặt được thùng tiếp tế: +$1000', 2500); ui('cash'); }
        else if (ev.k === 'promoted' && ev.owner === me) { if (performance.now() - chimed > 1500) { chimed = performance.now(); ui('star'); } }   // a whole column promoted at once still rings only once
        else if (ev.k === 'die' && ev.s >= 1) { const [n, pan] = hear(ev.x, ev.y); sfx(ev.b ? 'collapse' : 'boom', ev.b ? Math.max(n, 0.25) : n, pan); }   // a building coming down is heard a long way off; a man falling makes no sound of its own
        else if (ev.k === 'shot') { const [n, pan] = hear(ev.x, ev.y); if (ev.w === 'flame') flameAt = ev.tx * 4096 + ev.ty; sfx(ev.bomb ? 'bomb' : ev.flight ? (ev.w === 'aa' ? 'sam' : 'missile') : (SHOT_SOUND[ev.w] ?? 'small'), n, pan); }
        else if (ev.k === 'boom') { if (ev.x * 4096 + ev.y === flameAt) { flameAt = NaN; continue; } const [n, pan] = hear(ev.x, ev.y); sfx(ev.r >= 2.4 ? 'bigboom' : 'boom', n, pan); }
        else if (ev.k === 'intercept') { const [n, pan] = hear(ev.x, ev.y); sfx('intercept', n, pan); }
      }
    };
    if (gfx === 'fast') view.setScale(1); gfxShow(); sndShow();
    setMusic('march'); if (!resume) { say('Chọn Xe nhà chính rồi bấm D để bung ra thành Sở chỉ huy', 9000); const mcv = world.ents.find(e => e.owner === me && e.type === 'mcv'); if (mcv) selected.add(mcv.id); } else say('Đã vào lại trận đang dở', 4000);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(250, now - last); last = now;
      if (gfx === 'auto' && !paused && !document.hidden && step_ < STEPS.length - 1 && view.frame > 90) { counted++; if (dt > 24) slow++; if (counted >= 90) { if (slow > 45) { view.setScale(STEPS[++step_]); gfxShow(); } slow = counted = 0; } }
      if (!over && !paused) {
        bank += dt; let n = 0;
        while (bank >= 1000 / TPS && n++ < 4) { bank -= 1000 / TPS; for (const p of world.players) if (p.bot) botThink(world, p.id); step(world); view.take(world.events); events(); world.events = []; if (world.tick % (15 * TPS) === 0) save(); }
        if (n >= 4) bank = 0;
        if (world.tick - lastAlarm > 600) setMusic('march');
        const pan = 14 * view.dpr / view.zoom, edge = mouseSeen && !drag && document.hasFocus();   // the map only slides under a pointer that is really here
        if (keys.has('arrowleft') || (edge && mouse.x < 4)) view.camX -= pan; if (keys.has('arrowright') || (edge && mouse.x > window.innerWidth - 4)) view.camX += pan; if (keys.has('arrowup') || (edge && mouse.y < 4)) view.camY -= pan; if (keys.has('arrowdown') || (edge && mouse.y > window.innerHeight - 4)) view.camY += pan;
        for (const id of [...selected]) if (!world.byId.has(id)) selected.delete(id);
        if (world.winner !== -1) finish(world.winner === my.team ? 'Chiến thắng!' : 'Thất bại', world.winner === my.team); else if (!my.alive) finish('Thất bại', false);
      }
      let ghost = null; if (placing && !over) { const at = spotFor(mouse.x, mouse.y, placing); ghost = { type: placing, x: at.x, y: at.y, ok: !buildBlocker(world, me, placing, at.x, at.y) }; }
      view.draw(selected, ghost, drag && drag.moved && drag.button === 0 && !placing ? { x0: drag.x, y0: drag.y, x1: mouse.x, y1: mouse.y } : null);
      const t = !over && !placing && !aim && !fixing ? pick(mouse.x, mouse.y) : null; canvas.style.cursor = fixing ? WRENCH : placing ? 'copy' : aim ? 'crosshair' : t && enemies(world, me, t.owner) && sel().some(e => !e.b) ? 'crosshair' : attackMove ? 'crosshair' : 'default';
      if (view.frame % 6 === 0) { refresh(); view.minimap(mini, !!my.has.radar && !lowPower(my)); }
    };
    // Everything this battle will draw is fetched before the first frame, behind a progress bar
    const wait = document.createElement('div'); wait.className = 'm-loading'; wait.innerHTML = `<div><h2>${setup.map.name}</h2><p id="m-load-text">Đang tải hình…</p><div class="m-load-bar"><i></i></div></div>`; root.appendChild(wait);
    const need = ['g_grass', 'g_water', 'g_dirt', 'g_sand', 'g_snow', 'g_road', 'g_bridge', 'g_big'].map(k => `modern/terrain/${k}.jpg`).concat(['modern/terrain/g_stamps.png']).concat(['tree_a', 'tree_b', 'tree_c', 'rock', 'ore', 'house', 'oil', 'crate', 'crate_money', 'crate_medic'].map(k => `modern/terrain/${k}.png`), Object.keys(BUILDINGS).map(k => `modern/buildings/${k}.png`), world.players.flatMap(p => Object.values(p.units).filter(u => p.id === me || u.national || !my.units[u.id]).flatMap(u => ['mbt', 'light_tank', 'heavy_tank', 'ru_heavy', 'eg_tank', 'jp_tank', 'sp_de_eq'].includes(u.sprite) ? [`modern/units/${u.sprite}.png`, `modern/units/${u.sprite}_t.png`] : u.rocket && u.sprite !== 'sp_il_eq' ? [`modern/units/${u.sprite}.png`, `modern/units/${u.sprite}_up.png`] : [`modern/units/${u.sprite}.png`])));
    void view.preload(need, (n, total) => { wait.querySelector<HTMLElement>('i')!.style.width = `${Math.round(n / total * 100)}%`; wait.querySelector('#m-load-text')!.textContent = `Đang tải hình… ${n} / ${total}`; }).then(() => { wait.remove(); last = performance.now(); raf = requestAnimationFrame(loop); });
    (window as unknown as { __modern?: unknown }).__modern = { world, view, send, selected, spawn: (owner: number, type: string, x: number, y: number) => addUnit(world, owner, type, x, y), blocker: (t: BuildingId, x: number, y: number) => buildBlocker(world, me, t, x, y), put: (owner: number, t: BuildingId, x: number, y: number) => addBuilding(world, owner, t, x, y, true) };
  });
}

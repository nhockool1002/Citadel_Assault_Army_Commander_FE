// One battle on screen: the loop, the mouse and keys, the build bar. Everything the player does becomes a command.
import { play, setMusic, unlockSound } from '../engine/sound';
import { botThink } from './ai';
import { BUILDINGS, COUNTRIES, NUKE_CHARGE, TPS, type BuildingId, type UnitDef } from './data';
import { apply, bdef, buildBlocker, centre, createWorld, defOf, enemies, lowPower, step, trainBlocker, type Command, type Ent, type Setup } from './sim';
import { View } from './view';

const BASE = `${import.meta.env.BASE_URL}assets/`;
const TABS = [['build', 'Công trình'], ['defend', 'Phòng thủ'], ['barracks', 'Bộ binh'], ['factory', 'Xe'], ['airfield', 'Máy bay']] as const;
type Tab = typeof TABS[number][0];
const DEV = import.meta.env.DEV || import.meta.env.VITE_DEV_MENU === '1';
const clock = (ticks: number): string => { const s = Math.max(0, Math.ceil(ticks / TPS)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function playMatch(root: HTMLElement, canvas: HTMLCanvasElement, setup: Setup, me: number, fog: boolean): Promise<void> {
  return new Promise(done => {
    const world = createWorld(setup), view = new View(canvas, world, me), my = world.players[me], country = COUNTRIES.find(c => c.code === my.country)!;
    view.fogOn = fog; const start = world.field.starts[setup.slots?.[me] ?? me]; view.lookAt(start.x, start.y);
    root.innerHTML = `
      <div class="m-top"><img class="m-flag" src="${BASE}flags/${my.country}.svg" alt=""><b>${country.name}</b><span class="m-money" title="Tiền">$ <b id="m-credits">0</b></span>
        <span class="m-power" title="Điện: đang có / đang dùng"><i id="m-power-bar"></i><em id="m-power">0 / 0</em></span><span id="m-time">0:00</span><span id="m-nukes"></span>
        <span class="m-grow"></span>${DEV ? '<button data-dev="credits">+10.000</button><button data-dev="finish">Xong ngay</button><button data-dev="reveal">Mở bản đồ</button>' : ''}<button id="m-quit">Thoát trận</button></div>
      <div class="m-side"><canvas id="m-mini" width="220" height="220"></canvas><div class="m-tabs">${TABS.map(([k, n]) => `<button data-tab="${k}">${n}</button>`).join('')}</div><div class="m-grid" id="m-grid"></div><div class="m-tip" id="m-tip"></div></div>
      <div class="m-info" id="m-info"></div><div class="m-msg" id="m-msg"></div>`;
    const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!, mini = $<HTMLCanvasElement>('m-mini'), grid = $('m-grid'), tip = $('m-tip'), info = $('m-info'), msg = $('m-msg');
    let tab: Tab = 'build', placing: BuildingId | null = null, nuking = 0, attackMove = false, mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 }, mouseSeen = false, over = false, raf = 0, last = performance.now(), bank = 0, msgUntil = 0, alertAt: { x: number; y: number } | null = null, lastAlarm = -999;
    const selected = new Set<number>(), groups: number[][] = [], keys = new Set<string>(); let drag: { x: number; y: number; moved: boolean; button: number; camX: number; camY: number } | null = null;
    const send = (c: Command) => apply(world, me, c), say = (text: string, ms = 3500) => { msg.textContent = text; msgUntil = performance.now() + ms; };
    const sel = (): Ent[] => [...selected].map(id => world.byId.get(id)).filter((e): e is Ent => !!e && e.hp > 0);
    const units = Object.values(my.units), items = (t: Tab): (BuildingId | UnitDef)[] => t === 'build' ? (Object.keys(BUILDINGS) as BuildingId[]).filter(b => b !== 'hq' && !BUILDINGS[b].defence && (b !== 'silo' || setup.nukes)) : t === 'defend' ? (Object.keys(BUILDINGS) as BuildingId[]).filter(b => BUILDINGS[b].defence) : units.filter(u => u.from === t);

    // ---------------- the build bar
    const icon = (c: HTMLCanvasElement, path: string, unit: boolean) => { const im = view.image(path); if (!im) return false; const g = c.getContext('2d')!; g.clearRect(0, 0, c.width, c.height); if (unit) { const s = im.naturalHeight, k = c.height / s * (s <= 64 ? 1.55 : s >= 200 ? 2.6 : 1.9), oy = s <= 64 ? 0.6 : 0.66; g.drawImage(im, s, 0, s, s, c.width / 2 - s * k / 2, c.height * 0.56 - s * k * oy, s * k, s * k); } else { const s = im.naturalWidth, bb = { hq: 0.7, airfield: 0.95, factory: 0.85 } as Record<string, number>, k = c.width / (s * (bb[path.split('/').pop()!.replace('.png', '')] ?? 0.62)); g.drawImage(im, c.width / 2 - s * k / 2, c.height / 2 - s * k * 0.58, s * k, s * k); } return true; };
    const fillGrid = () => {
      grid.innerHTML = items(tab).map(it => { const b = typeof it === 'string', id = b ? it : it.id, cost = b ? BUILDINGS[it].cost : it.cost, nat = !b && it.national; return `<button class="m-item${nat ? ' m-nat' : ''}" data-id="${id}" data-b="${b ? 1 : 0}"><canvas width="68" height="50"></canvas><span class="m-cost">${cost}</span><span class="m-q"></span></button>`; }).join('');
      root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    };
    const refresh = () => {
      $('m-credits').textContent = String(Math.floor(my.credits)); $('m-power').textContent = `${my.made} / ${my.used}`; $('m-power-bar').style.width = `${Math.min(100, my.used ? my.made / my.used * 60 : 100)}%`; $('m-power-bar').className = lowPower(my) ? 'low' : '';
      $('m-time').textContent = clock(world.tick);
      $('m-nukes').innerHTML = world.ents.filter(e => e.type === 'silo' && e.built >= 1).map(e => `<span style="color:${world.players[e.owner].colour}">☢ ${COUNTRIES.find(c => c.code === world.players[e.owner].country)!.name} ${e.charge >= NUKE_CHARGE ? 'SẴN SÀNG' : clock(NUKE_CHARGE - e.charge)}</span>`).join('');
      grid.querySelectorAll<HTMLButtonElement>('.m-item').forEach(btn => {
        const id = btn.dataset.id!, b = btn.dataset.b === '1', c = btn.querySelector('canvas')!;
        if (!c.dataset.done && icon(c, b ? `modern/buildings/${id}.png` : `modern/units/${my.units[id].sprite}.png`, !b)) c.dataset.done = '1';
        const why = b ? buildBlocker(world, me, id as BuildingId, 0, 0, false) : trainBlocker(world, me, id); btn.classList.toggle('locked', !!why && why !== 'Không đủ tiền'); btn.classList.toggle('poor', why === 'Không đủ tiền'); btn.dataset.why = why;
        let q = 0; if (!b) for (const e of world.ents) if (e.owner === me) for (const k of e.queue) if (k.type === id) q++; btn.querySelector('.m-q')!.textContent = q ? `×${q}` : b && placing === id ? 'đặt' : '';
      });
      const s = sel();
      if (!s.length) info.innerHTML = nuking ? '<b>Chọn mục tiêu cho tên lửa hạt nhân</b> — chuột phải để huỷ' : placing ? `<b>Đặt ${BUILDINGS[placing].name}</b> — chuột trái để đặt, chuột phải để huỷ` : attackMove ? '<b>Tiến công:</b> bấm vào nơi cần đánh tới' : '';
      else if (s.length === 1) { const e = s[0], name = e.b ? bdef(e).name : defOf(world, e).name, d = e.b ? null : defOf(world, e); info.innerHTML = `<b>${name}</b> ${Math.ceil(e.hp)}/${e.max}` + (d?.weapon ? ` · sát thương ${d.damage} · tầm ${d.range} ô` : '') + (e.kills ? ` · hạ ${e.kills}` : '') + (d?.role === 'mcv' ? ' <button data-act="deploy">Bung ra (D)</button>' : '') + (e.b && e.type !== 'hq' ? ' <button data-act="sell">Bán (Delete)</button>' : '') + (e.type === 'silo' && e.charge >= NUKE_CHARGE ? ' <button data-act="nuke">Phóng</button>' : '') + (e.queue.length ? ` · đang làm: ${e.queue.map(q => my.units[q.type].name).join(', ')}` : '') + (d?.note ? `<br><small>${d.note}</small>` : ''); }
      else info.innerHTML = `<b>${s.length} đơn vị</b> · S dừng · A tiến công`;
      if (performance.now() > msgUntil) msg.textContent = '';
    };
    fillGrid();
    root.addEventListener('click', ev => {
      const t = ev.target as HTMLElement, tb = t.closest<HTMLElement>('[data-tab]'), it = t.closest<HTMLElement>('.m-item'), dev = t.closest<HTMLElement>('[data-dev]'), act = t.closest<HTMLElement>('[data-act]'); unlockSound();
      if (tb) { tab = tb.dataset.tab as Tab; fillGrid(); refresh(); }
      else if (it) {
        const id = it.dataset.id!, why = it.dataset.why;
        if (why) { say(why); return; }
        if (it.dataset.b === '1') { placing = id as BuildingId; nuking = 0; selected.clear(); }
        else { const from = my.units[id].from; let at: Ent | null = null; for (const e of world.ents) if (e.owner === me && e.type === from && e.built >= 1 && (!at || e.queue.length < at.queue.length)) at = e; if (at) { send({ k: 'train', at: at.id, type: id }); play('tap'); } }
        refresh();
      } else if (dev) send({ k: 'cheat', what: dev.dataset.dev as 'credits' });
      else if (act) { const e = sel()[0]; if (!e) return; if (act.dataset.act === 'deploy') deploy(); else if (act.dataset.act === 'sell') send({ k: 'sell', id: e.id }); else if (act.dataset.act === 'nuke') { nuking = e.id; selected.clear(); } }
      else if (t.id === 'm-quit') finish('Bạn đã rời trận', false);
    });
    grid.addEventListener('contextmenu', ev => { ev.preventDefault(); const it = (ev.target as HTMLElement).closest<HTMLElement>('.m-item'); if (!it || it.dataset.b === '1') return; const from = my.units[it.dataset.id!].from; for (const e of world.ents) if (e.owner === me && e.type === from && e.queue.some(q => q.type === it.dataset.id)) { send({ k: 'cancel', at: e.id }); break; } });
    grid.addEventListener('mousemove', ev => { const it = (ev.target as HTMLElement).closest<HTMLElement>('.m-item'); if (!it) { tip.textContent = ''; return; } const id = it.dataset.id!, b = it.dataset.b === '1'; if (b) { const d = BUILDINGS[id as BuildingId]; tip.innerHTML = `<b>${d.name}</b> · $${d.cost} · điện ${d.power > 0 ? '+' : ''}${d.power}<br>${d.note}${it.dataset.why ? `<br><i>${it.dataset.why}</i>` : ''}`; } else { const d = my.units[id]; tip.innerHTML = `<b>${d.name}</b> · $${d.cost}<br>Máu ${d.hp}${d.weapon ? ` · sát thương ${d.damage} · tầm ${d.range} ô` : ''}${d.note ? `<br>${d.note}` : ''}${it.dataset.why ? `<br><i>${it.dataset.why}</i>` : ''}`; } });
    grid.addEventListener('mouseleave', () => { tip.textContent = ''; });
    const deploy = () => { for (const e of sel()) if (!e.b && defOf(world, e).role === 'mcv') { send({ k: 'deploy', id: e.id }); if (world.byId.has(e.id)) say('Không đủ chỗ trống để bung ra: cần 4×4 ô đất phẳng'); else { selected.clear(); play('gate'); } } };

    // ---------------- mouse on the battlefield
    const pick = (px: number, py: number): Ent | null => {
      const [wx, wy] = view.toWorld(px, py); let best: Ent | null = null, bd = Infinity;
      for (const e of world.ents) { if (!view.shown(e)) continue; if (e.b) { const d = bdef(e); if (wx >= e.x && wx < e.x + d.w && wy >= e.y && wy < e.y + d.h && bd === Infinity) best = e; continue; } const [sx, sy] = view.toScreen(e.x, e.y), dx = sx / view.dpr - px, dy = (sy - (e.fly ? 44 : 10) * view.zoom) / view.dpr - py, d = Math.hypot(dx, dy); if (d < 20 * view.zoom / view.dpr && d < bd) { bd = d; best = e; } }
      return best;
    };
    const spotFor = (px: number, py: number, type: BuildingId): { x: number; y: number } => { const [wx, wy] = view.toWorld(px, py), d = BUILDINGS[type]; return { x: Math.round(wx - d.w / 2), y: Math.round(wy - d.h / 2) }; };
    const order = (px: number, py: number) => {
      const s = sel().filter(e => e.owner === me); if (!s.length) return; const t = pick(px, py), [wx, wy] = view.toWorld(px, py), ids = s.filter(e => !e.b).map(e => e.id);
      if (s.length === 1 && s[0].b) { send({ k: 'rally', at: s[0].id, x: wx, y: wy }); say('Đã đặt điểm tập kết'); return; }
      if (!ids.length) return;
      if (t && enemies(world, me, t.owner)) { send({ k: 'attack', ids, target: t.id }); play('march'); }
      else { const hv = s.filter(e => !e.b && defOf(world, e).role === 'harvester'), i = Math.floor(wy) * world.w + Math.floor(wx); if (hv.length && world.ore[i] > 0) send({ k: 'harvest', ids: hv.map(e => e.id) }); else send({ k: 'move', ids, x: wx, y: wy, attack: attackMove }); play('tap'); }
      attackMove = false;
    };
    const down = (ev: MouseEvent) => { unlockSound(); drag = { x: ev.clientX, y: ev.clientY, moved: false, button: ev.button, camX: view.camX, camY: view.camY }; };
    const move = (ev: MouseEvent) => { mouse = { x: ev.clientX, y: ev.clientY }; mouseSeen = true; if (!drag) return; if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 5) drag.moved = true; if (drag.button === 2 && drag.moved) { view.camX = drag.camX - (ev.clientX - drag.x) * view.dpr / view.zoom; view.camY = drag.camY - (ev.clientY - drag.y) * view.dpr / view.zoom; } };
    const up = (ev: MouseEvent) => {
      const d = drag; drag = null; if (!d || over) return;
      if (d.button === 2) { if (!d.moved) { if (placing || nuking || attackMove) { placing = null; nuking = 0; attackMove = false; } else selected.clear(); } return; }
      if (d.button !== 0) return;
      if (placing) { const at = spotFor(ev.clientX, ev.clientY, placing), why = buildBlocker(world, me, placing, at.x, at.y); if (why) say(why); else { send({ k: 'build', type: placing, x: at.x, y: at.y }); play('gate'); if (!ev.shiftKey || placing !== 'wall') placing = null; } return; }
      if (nuking) { const [wx, wy] = view.toWorld(ev.clientX, ev.clientY); send({ k: 'nuke', at: nuking, x: wx, y: wy }); nuking = 0; return; }
      if (d.moved) { const x0 = Math.min(d.x, ev.clientX), x1 = Math.max(d.x, ev.clientX), y0 = Math.min(d.y, ev.clientY), y1 = Math.max(d.y, ev.clientY); if (!ev.shiftKey) selected.clear(); for (const e of world.ents) { if (e.owner !== me || e.b) continue; const [sx, sy] = view.toScreen(e.x, e.y), px = sx / view.dpr, py = sy / view.dpr; if (px >= x0 && px <= x1 && py >= y0 && py <= y1) selected.add(e.id); } return; }
      const t = pick(ev.clientX, ev.clientY), have = sel().some(e => e.owner === me);
      if (t && t.owner === me && !attackMove) { if (ev.detail >= 2 && !t.b) { for (const e of world.ents) if (e.owner === me && e.type === t.type) { const [sx, sy] = view.toScreen(e.x, e.y); if (sx > 0 && sy > 0 && sx < canvas.width && sy < canvas.height) selected.add(e.id); } } else { if (!ev.shiftKey) selected.clear(); selected.add(t.id); } }
      else if (have) order(ev.clientX, ev.clientY);
      else if (t) { selected.clear(); selected.add(t.id); }
    };
    const wheel = (ev: WheelEvent) => { ev.preventDefault(); view.zoomAt(ev.clientX, ev.clientY, Math.exp(-ev.deltaY * 0.0012)); };
    const key = (ev: KeyboardEvent) => {
      if (over) return; const k = ev.key.toLowerCase(); keys.add(k);
      if (k === 'escape') { placing = null; nuking = 0; attackMove = false; selected.clear(); }
      else if (k === 'd') deploy(); else if (k === 's') send({ k: 'stop', ids: [...selected] }); else if (k === 'a') { if (sel().some(e => !e.b)) attackMove = true; }
      else if (k === 'delete') { for (const e of sel()) if (e.b) send({ k: 'sell', id: e.id }); }
      else if (k === 'h') { const hq = world.ents.find(e => e.owner === me && (e.type === 'hq' || e.type === 'mcv')); if (hq) { const c = centre(hq); view.lookAt(c.x, c.y); } }
      else if (k === ' ') { ev.preventDefault(); if (alertAt) view.lookAt(alertAt.x, alertAt.y); }
      else if (/^[1-9]$/.test(k)) { const n = +k; if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); groups[n] = [...selected]; say(`Đã lưu nhóm ${n}`, 1200); } else if (groups[n]?.length) { selected.clear(); for (const id of groups[n]) if (world.byId.has(id)) selected.add(id); } }
    };
    const keyUp = (ev: KeyboardEvent) => keys.delete(ev.key.toLowerCase()), noMenu = (ev: Event) => ev.preventDefault(), resize = () => view.resize();
    const miniGo = (ev: MouseEvent) => { if (ev.buttons & 1) { const r = mini.getBoundingClientRect(), [x, y] = view.miniToWorld(mini, ev.clientX - r.left, ev.clientY - r.top); view.lookAt(x, y); } };
    canvas.addEventListener('mousedown', down); window.addEventListener('mousemove', move); window.addEventListener('mouseup', up); canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('contextmenu', noMenu);
    window.addEventListener('keydown', key); window.addEventListener('keyup', keyUp); window.addEventListener('resize', resize); mini.addEventListener('mousedown', miniGo); mini.addEventListener('mousemove', miniGo);

    // ---------------- the loop
    const finish = (title: string, won: boolean) => {
      if (over) return; over = true; play(won ? 'victory' : 'alarm'); setMusic('calm');
      const rows = world.players.map(p => `<tr style="color:${p.colour}"><td><img src="${BASE}flags/${p.country}.svg" alt=""> ${COUNTRIES.find(c => c.code === p.country)!.name}${p.id === me ? ' (bạn)' : ''}</td><td>${p.stats.built}</td><td>${p.stats.trained}</td><td>${p.stats.killed}</td><td>${p.stats.lost}</td><td>${p.stats.mined}</td></tr>`).join('');
      const end = document.createElement('div'); end.className = 'm-end'; end.innerHTML = `<div><h2>${title}</h2><p>Thời gian: ${clock(world.tick)}</p><table><tr><th>Nước</th><th>Xây</th><th>Huấn luyện</th><th>Hạ</th><th>Mất</th><th>Quặng</th></tr>${rows}</table><button class="primary" id="m-back">Về màn hình chính</button></div>`; root.appendChild(end);
      end.querySelector('#m-back')!.addEventListener('click', () => { cancelAnimationFrame(raf); canvas.removeEventListener('mousedown', down); window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('contextmenu', noMenu); window.removeEventListener('keydown', key); window.removeEventListener('keyup', keyUp); window.removeEventListener('resize', resize); root.innerHTML = ''; done(); });
    };
    setMusic('march'); say('Chọn Xe nhà chính rồi bấm D để bung ra thành Sở chỉ huy', 9000);
    const mcv = world.ents.find(e => e.owner === me && e.type === 'mcv'); if (mcv) selected.add(mcv.id);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(250, now - last); last = now;
      if (!over) {
        bank += dt; let n = 0;
        while (bank >= 1000 / TPS && n++ < 4) { bank -= 1000 / TPS; for (const p of world.players) if (p.bot) botThink(world, p.id); step(world); }
        if (n >= 4) bank = 0;
        view.take(world.events);
        for (const ev of world.events) {
          if (ev.k === 'attacked' && ev.owner === me && world.tick - lastAlarm > 200) { lastAlarm = world.tick; alertAt = { x: ev.x, y: ev.y }; say('Quân ta đang bị tấn công — phím cách để tới nơi'); play('alarm'); setMusic('battle'); }
          else if (ev.k === 'ready' && ev.owner === me) play('tap'); else if (ev.k === 'built' && ev.owner === me) { say(`${BUILDINGS[ev.type as BuildingId].name} đã xong`, 2000); play('gate'); }
          else if (ev.k === 'siren') { say(`☢ ${COUNTRIES.find(c => c.code === world.players[ev.owner].country)!.name} vừa phóng tên lửa hạt nhân!`, 6000); play('alarm'); } else if (ev.k === 'nuke') play('clash');
          else if (ev.k === 'die' && ev.b) play('clash');
        }
        world.events = [];
        if (world.tick - lastAlarm > 600) setMusic('march');
        const pan = 14 * view.dpr / view.zoom, edge = mouseSeen && !drag;
        if (keys.has('arrowleft') || (edge && mouse.x < 4)) view.camX -= pan; if (keys.has('arrowright') || (edge && mouse.x > window.innerWidth - 4)) view.camX += pan; if (keys.has('arrowup') || (edge && mouse.y < 4)) view.camY -= pan; if (keys.has('arrowdown') || (edge && mouse.y > window.innerHeight - 4)) view.camY += pan;
        for (const id of [...selected]) if (!world.byId.has(id)) selected.delete(id);
        if (world.winner !== -1) finish(world.winner === my.team ? 'Chiến thắng!' : 'Thất bại', world.winner === my.team); else if (!my.alive) finish('Thất bại', false);
      }
      let ghost = null; if (placing && !over) { const at = spotFor(mouse.x, mouse.y, placing); ghost = { type: placing, x: at.x, y: at.y, ok: !buildBlocker(world, me, placing, at.x, at.y) }; }
      view.draw(selected, ghost, drag && drag.moved && drag.button === 0 && !placing ? { x0: drag.x, y0: drag.y, x1: mouse.x, y1: mouse.y } : null);
      const t = !over && !placing && !nuking ? pick(mouse.x, mouse.y) : null; canvas.style.cursor = placing ? 'copy' : nuking ? 'crosshair' : t && enemies(world, me, t.owner) && sel().some(e => !e.b) ? 'crosshair' : attackMove ? 'crosshair' : 'default';
      if (view.frame % 6 === 0) { refresh(); view.minimap(mini, !!my.has.radar && !lowPower(my)); }
    };
    raf = requestAnimationFrame(loop);
    (window as unknown as { __modern?: unknown }).__modern = { world, view, send, selected, blocker: (t: BuildingId, x: number, y: number) => buildBlocker(world, me, t, x, y) };
  });
}

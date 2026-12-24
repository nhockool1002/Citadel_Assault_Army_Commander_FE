import type { Assets } from '../engine/assets';
import { play as sound, setMusic, setSound, soundOn, unlockSound } from '../engine/sound';
import { BUILDING_TYPES, BUILDINGS, MAX_LEVEL, TICKS_PER_SEC, UNIT_TYPES, UNITS, levelNote, upgradeCost, upgradeTime, type BuildingType, type UnitType } from './data';
import { FOREST } from './map';
import { BUILDING, MINE, RUIN, SPAN, UNIT, buildBlocker, createWorld, cx, cy, gap, hostile, nearestWood, step, trainBlocker, trainer, upgradeBlocker, type Command, type Ent, type Setup, type World } from './sim';
import { View } from './view';
import { speak } from './voice';
import { spriteOf } from './data';

/** A blade for a cursor: shown over anything the selected troops would attack. */
const SWORD = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M3 3l4 1 15 15-3 3L4 7z" fill="#e8e4dc" stroke="#1a1420" stroke-width="1.5"/><path d="M17 24l7-7 2 2-3 3 5 5-2 2-5-5-2 2z" fill="#c9a03a" stroke="#1a1420" stroke-width="1.5"/></svg>')}") 3 3, crosshair`;
/** The testing menu shows in development builds, or when the site is built with VITE_DEV_MENU=1. */
const DEV = import.meta.env.DEV || import.meta.env.VITE_DEV_MENU === '1';
export const SAVE_KEY = 'cong-thanh.save';
export interface MatchResult { won: boolean; world: World; me: number; seconds: number }
const KEYS: Record<string, string> = { hall: 'L', house: 'N', storehouse: 'K', barracks: 'B', stable: 'G', workshop: 'X', tower: 'T', wall: '[', gate: ']', cart: 'C', militia: 'D', spearman: 'F', archer: 'R', shield: 'E', cavalry: 'V', ram: 'U', cannon: 'P', guard: 'J', bowman: 'I', mercenary: 'M', musketeer: 'O', levy: 'W', skirmisher: 'Y', ironrider: 'Z', zealot: 'M' };
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** One battle on screen: runs the world forward, turns mouse and keys into commands, and keeps the panels up to date. */
export async function playMatch(root: HTMLElement, canvas: HTMLCanvasElement, assets: Assets, setup: Setup, me: number, fog: boolean, resume?: { tick: number; log: Array<[number, Command[]]> }): Promise<MatchResult> {
  const w = createWorld(setup);
  // A saved battle is its commands: play them back, quickly, to stand where the player left off.
  if (resume) { let i = 0; while (w.tick < resume.tick && !w.winner) { const cmds = resume.log[i] && resume.log[i][0] === w.tick ? resume.log[i++][1] : []; step(w, cmds); } }
  const team = w.players[me].team, view = new View(canvas, w, assets, team);
  view.fogOn = fog; await view.dress();
  root.innerHTML = `<div class="rts-top"><span class="res gold" title="Vàng; số nhỏ là thuế dân nộp mỗi phút"><i></i><b data-s="gold"></b><small data-s="tax"></small></span><span class="res wood" title="Gỗ"><i></i><b data-s="wood"></b></span><span class="res pop" title="Quân số / sức chứa"><i></i><b data-s="pop"></b></span><span class="clock" data-s="clock"></span><span class="alert" data-s="alert"></span>
      <span class="grow"></span>${DEV ? '<button data-a="dev" class="dev">DEV</button>' : ''}<button data-a="speed" title="Tốc độ trận">Tốc độ ×1</button><button data-a="sound" title="Âm thanh">♪</button><button data-a="menu">Trình đơn (Esc)</button></div>
    <aside class="rts-side"><canvas class="mini" width="232" height="116"></canvas>
      <div class="tabs"><button data-tab="b" aria-selected="true">Công trình</button><button data-tab="u" aria-selected="false">Quân</button></div><div class="grid" data-s="grid"></div><div class="tipbox" data-s="tip">Rê chuột lên một ô để xem.</div></aside>
    <div class="rts-sel" data-s="sel" hidden></div><div class="rts-mode" data-s="mode"></div><div class="rts-guide" data-s="guide" hidden></div><div class="rts-hover" data-s="hover" hidden></div><div class="rts-over" data-s="over" hidden></div><div class="dev-pop" data-s="dev" hidden><button data-cheat="gold">+5.000 vàng</button><button data-cheat="wood">+5.000 gỗ</button><button data-cheat="finish">Xong ngay mọi công trình và quân đang luyện</button><button data-cheat="army">+20 quân (giáo, cung, khiên, kỵ)</button><button data-cheat="fog">Bật/tắt sương mù</button><button data-cheat="win">Thắng ngay</button></div>`;
  const slot = (name: string) => root.querySelector<HTMLElement>(`[data-s="${name}"]`)!, mini = root.querySelector<HTMLCanvasElement>('.mini')!;
  const icons: Record<string, string> = {};
  for (const u of UNIT_TYPES) icons[u] = view.icon(u, me);
  const faction = w.players[me].faction, myUnits = UNIT_TYPES.filter((u) => !UNITS[u].faction || UNITS[u].faction === faction);
  for (const b of BUILDING_TYPES) icons[b] = b === 'wall' || b === 'gate' ? view.blockIcon(b === 'gate', w.players[me].colour) : (assets.sprites[spriteOf(b, 0, faction)]?.image as HTMLImageElement | undefined)?.src ?? '';

  const selected = new Set<number>(), groups: number[][] = [], pending: Command[] = [];
  let look = 0, mouseSeen = false;
  const lastLook: Partial<Record<BuildingType, number>> = {};
  let tab: 'b' | 'u' = 'b', placing: BuildingType | null = null, amove = false, mouse = { x: 0, y: 0 }, drag: { x0: number; y0: number; moved: boolean } | null = null, panning: { x: number; y: number } | null = null;
  let fightAt = -1e9;
  setMusic('march');
  let patrolMode = false;
  let panned = 0, wallFrom: { x: number; y: number } | null = null, ordered = false, guideOff = false;
  try { guideOff = localStorage.getItem('cong-thanh.guide') === 'off'; } catch { /* shown */ }
  const log: Array<[number, Command[]]> = [];
  let speed = 1, paused = false, over = false, alertText = '', alertUntil = 0, lastAlert = { x: 0, y: 0 }, lastClick = { t: 0, id: 0 };
  const held = new Set<string>();
  const start = w.ents.find((e) => e.owner === me && e.kind === BUILDING)!;
  view.resize(); view.lookAt(cx(start), cy(start)); view.updateFog();
  const own = () => [...selected].map((id) => w.byId.get(id)).filter((e): e is Ent => !!e && e.owner === me);
  const send = (c: Command) => { pending.push(c); };
  const say = (text: string, x?: number, y?: number) => { alertText = text; alertUntil = performance.now() + 4000; if (x !== undefined && y !== undefined) lastAlert = { x, y }; };

  /** What is under a point of the screen: a unit first, then a building or mine. */
  const pick = (sx: number, sy: number): Ent | null => {
    let best: Ent | null = null, bestD = 16;
    for (const e of w.ents) { if (e.kind !== UNIT || !(e.owner > 0 && w.players[e.owner].team === team) && !view.canSee(e)) continue; const p = view.toScreen(e.x, e.y), d = Math.hypot(p.x - sx, p.y - 14 * view.zoom - sy); if (d < bestD * view.zoom) { bestD = d / view.zoom; best = e; } }
    if (best) return best;
    const t = view.toTile(sx, sy);
    for (const e of w.ents) if (e.kind !== UNIT && view.canSee(e) && t.x >= e.x && t.x < e.x + e.w && t.y >= e.y && t.y < e.y + e.h) return e;
    // A tall building is also hit by clicking its roof.
    for (const e of w.ents) if (e.kind === BUILDING && view.canSee(e) && t.x + 1.5 >= e.x && t.x + 1.5 < e.x + e.w && t.y + 1.5 >= e.y && t.y + 1.5 < e.y + e.h) return e;
    return null;
  };
  const ghostAt = () => { if (!placing) return null; const t = view.toTile(mouse.x, mouse.y), [bw, bh] = BUILDINGS[placing].size, x = Math.round(t.x - bw / 2), y = Math.round(t.y - bh / 2); return { type: placing, x, y, look, faction, ok: !buildBlocker(w, me, placing, x, y) }; };
  const order = (sx: number, sy: number, attackMove: boolean) => {
    const mine = own(), units = mine.filter((e) => e.kind === UNIT), t = view.toTile(sx, sy);
    if (!units.length) { for (const b of mine) if (b.kind === BUILDING) send({ p: me, k: 'rally', id: b.id, x: t.x, y: t.y }); return; }
    const ids = units.map((e) => e.id), target = attackMove ? null : pick(sx, sy), carts = units.filter((e) => e.type === 'cart').map((e) => e.id);
    if (target && target.kind === RUIN) { if (carts.length) { send({ p: me, k: 'repair', ids: carts, target: target.id }); speak('cart', 'go'); } else say('Cần xe thồ để dựng lại cầu'); return; }
    const lead = units.find((u) => u.type !== 'cart') ?? units[0];
    if (target && (target.kind === SPAN ? false : hostile(w, me, target.owner) && target.kind !== MINE)) { send({ p: me, k: 'attack', ids, target: target.id }); if (!speak(lead.type as UnitType, 'attack')) sound('clash'); return; }
    speak(attackMove ? lead.type as UnitType : (carts.length === units.length ? 'cart' : lead.type as UnitType), attackMove ? 'attack' : 'go');
    if (target && target.kind === MINE && carts.length) { send({ p: me, k: 'gather', ids: carts, res: 'gold', at: target.id }); return; }
    const tile = Math.floor(t.x) * w.h + Math.floor(t.y);
    if (!attackMove && carts.length && t.x >= 0 && t.y >= 0 && t.x < w.w && t.y < w.h && w.tiles[tile] === FOREST && view.explored[tile]) { send({ p: me, k: 'gather', ids: carts, res: 'wood', at: w.wood[tile] ? tile : nearestWood(w, t.x, t.y) }); return; }
    ordered = true;
    if (target && target.kind === BUILDING && !hostile(w, me, target.owner) && target.hp < target.maxHp && !target.build && carts.length && !(BUILDINGS[target.type as BuildingType].depot && units.some((u) => u.type === 'cart' && u.load > 0))) { send({ p: me, k: 'repair', ids: carts, target: target.id }); speak('cart', 'go'); return; }
    if (target && target.kind === BUILDING && target.owner === me && BUILDINGS[target.type as BuildingType].depot && carts.length) { for (const id of carts) { const c = w.byId.get(id)!; send({ p: me, k: 'gather', ids: [id], res: c.loadKind, at: -1 }); } return; }
    send({ p: me, k: attackMove ? 'amove' : 'move', ids, x: t.x, y: t.y });
  };

  // ----- Mouse and keys -----
  // Everything on the canvas is measured in the display's real pixels.
  const at = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * view.dpr, y: (e.clientY - r.top) * view.dpr }; };
  const down = (e: MouseEvent) => {
    unlockSound(); mouse = at(e);
    if (over || paused) return;
    if (e.button === 1 || e.button === 2) { panning = { x: e.clientX, y: e.clientY }; panned = 0; e.preventDefault(); return; }
    if (placing === 'wall') { const gh = ghostAt()!; wallFrom = { x: gh.x, y: gh.y }; return; } // press, drag, release: a whole run of wall
    if (placing) { const gh = ghostAt()!; if (gh.ok) { send({ p: me, k: 'build', type: gh.type, x: gh.x, y: gh.y, look }); sound('tap'); if (!e.shiftKey) placing = null; } else say(buildBlocker(w, me, gh.type, gh.x, gh.y) ?? ''); return; }
    if (patrolMode) { const t = view.toTile(mouse.x, mouse.y), ids = own().filter((u) => u.kind === UNIT).map((u) => u.id); if (ids.length) { send({ p: me, k: 'patrol', ids, x: t.x, y: t.y }); view.ping(mouse.x, mouse.y); } patrolMode = false; return; }
    if (amove) { order(mouse.x, mouse.y, true); amove = false; return; }
    drag = { x0: mouse.x, y0: mouse.y, moved: false };
  };
  const move = (e: MouseEvent) => {
    mouse = at(e); mouseSeen = true;
    if (panning) { panned += Math.abs(panning.x - e.clientX) + Math.abs(panning.y - e.clientY); view.pan((panning.x - e.clientX) * view.dpr, (panning.y - e.clientY) * view.dpr); panning = { x: e.clientX, y: e.clientY }; }
    if (drag && Math.hypot(mouse.x - drag.x0, mouse.y - drag.y0) > 6) drag.moved = true;
  };
  const up = (e: MouseEvent) => {
    if (e.button === 1 || e.button === 2) {
      // A right click that did not drag the map: cancel what is in hand, or let go of the selection.
      if (panning && e.button === 2 && panned < 6 && !over && !paused) { if (placing || amove || patrolMode) { placing = null; amove = false; patrolMode = false; } else selected.clear(); }
      panning = null; return;
    }
    if (e.button === 0 && wallFrom) {
      const gh = ghostAt(), from = wallFrom; wallFrom = null;
      if (gh) { const n = Math.max(Math.abs(gh.x - from.x), Math.abs(gh.y - from.y)); for (let i = 0; i <= n; i++) send({ p: me, k: 'build', type: 'wall', x: Math.round(from.x + ((gh.x - from.x) * i) / (n || 1)), y: Math.round(from.y + ((gh.y - from.y) * i) / (n || 1)) }); sound('tap'); }
      return;
    }
    if (e.button !== 0 || !drag) return;
    const d = drag; drag = null;
    if (!d.moved) {
      // A plain left click with troops (or a building) in hand is an order, unless it lands on something of your own to select.
      const hit = pick(mouse.x, mouse.y), mine = own();
      const cartJob = hit && hit.owner === me && hit.kind === BUILDING && mine.some((u) => u.type === 'cart') && ((BUILDINGS[hit.type as BuildingType].depot && mine.some((u) => u.type === 'cart' && u.load > 0)) || (hit.hp < hit.maxHp && !hit.build));
      if (mine.length && !e.shiftKey && (!hit || hit.owner !== me || cartJob) && (mine.some((u) => u.kind === UNIT) || !hit)) { order(mouse.x, mouse.y, false); view.ping(mouse.x, mouse.y); return; }
    }
    if (!e.shiftKey) selected.clear();
    if (d.moved) {
      const x0 = Math.min(d.x0, mouse.x), x1 = Math.max(d.x0, mouse.x), y0 = Math.min(d.y0, mouse.y), y1 = Math.max(d.y0, mouse.y);
      const inBox = w.ents.filter((u) => { if (u.owner !== me || u.kind !== UNIT) return false; const p = view.toScreen(u.x, u.y); return p.x >= x0 && p.x <= x1 && p.y - 10 >= y0 && p.y - 10 <= y1; });
      // Soldiers if there are any in the box; carts only when the box holds nothing else.
      const fighters = inBox.filter((u) => u.type !== 'cart');
      for (const u of fighters.length ? fighters : inBox) selected.add(u.id);
    } else {
      const hit = pick(mouse.x, mouse.y);
      if (hit) {
        const now = performance.now();
        if (hit.owner === me && hit.kind === UNIT && lastClick.id === hit.id && now - lastClick.t < 350) { for (const u of w.ents) if (u.owner === me && u.type === hit.type) { const p = view.toScreen(u.x, u.y); if (p.x > 0 && p.y > 0 && p.x < canvas.width && p.y < canvas.height) selected.add(u.id); } }
        else if (selected.has(hit.id) && e.shiftKey) selected.delete(hit.id); else selected.add(hit.id);
        lastClick = { t: now, id: hit.id };
        if (hit.owner === me) tab = hit.kind === BUILDING && hit.type !== 'hall' ? 'u' : tab;
      }
    }
    const first = own().find((u) => u.kind === UNIT && u.type !== 'cart') ?? own().find((u) => u.kind === UNIT);
    if (selected.size && !(first && speak(first.type as UnitType, 'pick'))) sound('tap');
  };
  // A mouse wheel sends big steps, a trackpad a stream of small ones: both scale by how far they turned.
  const wheel = (e: WheelEvent) => { e.preventDefault(); const m = at(e), turn = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; view.zoomBy(Math.exp(-Math.max(-240, Math.min(240, turn)) * 0.0022), m.x, m.y); };
  const startBuild = (type: BuildingType) => { const d = BUILDINGS[type]; if (d.needs && !w.ents.some((e) => e.owner === me && e.type === d.needs && !e.build)) { say(`Cần ${BUILDINGS[d.needs].name.toLowerCase()} trước`); return; } if (w.players[me].gold < d.cost.gold || w.players[me].wood < d.cost.wood) { say('Không đủ tài nguyên'); return; } if (placing !== type) look = lastLook[type] ?? 0; placing = type; amove = false; };
  const setLook = (n: number) => { if (!placing) return; const count = BUILDINGS[placing].looks?.length ?? 1; look = ((n % count) + count) % count; lastLook[placing] = look; };
  const train = (type: UnitType, many: boolean) => { for (let i = 0; i < (many ? 5 : 1); i++) { const why = trainBlocker(w, me, type), sel = own().find((e) => e.kind === BUILDING && e.type === UNITS[type].from && !e.build && e.queue.length < 8), b = sel ?? trainer(w, me, type); if (why || !b) { say(why ?? 'Hàng đợi đã đầy'); return; } w.players[me].gold -= 0; send({ p: me, k: 'train', id: b.id, type }); } sound('tap'); };
  const upgrade = () => { for (const b of own()) { if (b.kind !== BUILDING) continue; const why = upgradeBlocker(w, b); if (why) say(why); else { send({ p: me, k: 'upgrade', id: b.id }); sound('tap'); } } };
  const key = (e: KeyboardEvent) => {
    if (e.type === 'keyup') { held.delete(e.key); return; }
    held.add(e.key);
    if (e.key === 'Escape') { if (placing || amove || patrolMode) { placing = null; amove = false; patrolMode = false; } else toggleMenu(); return; }
    if (over || paused) return;
    if (e.key === 'Tab') { e.preventDefault(); setLook(look + (e.shiftKey ? -1 : 1)); return; }
    const k = e.key.toLowerCase();
    if (/^[0-9]$/.test(k)) { const n = Number(k); if (e.ctrlKey || e.metaKey) { groups[n] = [...selected]; say(`Đã lập nhóm ${n}`); e.preventDefault(); } else if (groups[n]?.length) { selected.clear(); for (const id of groups[n]) if (w.byId.has(id)) selected.add(id); const first = own()[0]; if (first && held.has('Alt')) view.lookAt(cx(first), cy(first)); } return; }
    if (k === 'a' && own().some((u) => u.kind === UNIT)) { amove = true; placing = null; }
    else if (k === 's') send({ p: me, k: 'stop', ids: [...selected] });
    else if (k === '.') send({ p: me, k: 'hold', ids: [...selected] });
    else if (k === ';' && own().some((u) => u.kind === UNIT)) { patrolMode = true; amove = false; placing = null; }
    else if (k === 'h') view.lookAt(cx(start), cy(start));
    else if (k === 'q') upgrade();
    else if (k === ' ') { view.lookAt(lastAlert.x || cx(start), lastAlert.y || cy(start)); e.preventDefault(); }
    else if (k === 'delete') { for (const b of own()) if (b.kind === BUILDING) send({ p: me, k: 'sell', id: b.id }); }
    else { const hit = Object.entries(KEYS).find(([id, v]) => v.toLowerCase() === k && (id in BUILDINGS || myUnits.includes(id as UnitType))); if (hit) { if (hit[0] in BUILDINGS) startBuild(hit[0] as BuildingType); else train(hit[0] as UnitType, e.shiftKey); } }
  };
  const menuClick = (e: Event) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a],[data-tab],[data-build],[data-train],[data-cancel],[data-look],[data-cheat]'); if (!b) return;
    if (b.dataset.cheat) {
      const what = b.dataset.cheat;
      if (what === 'fog') { view.fogOn = !view.fogOn; if (view.fogOn) { view.explored.fill(0); } view.updateFog(); }
      else if (what === 'win') { for (const p of w.players) if (p.id && p.team !== team) send({ p: p.id, k: 'surrender' }); }
      else send({ p: me, k: 'cheat', what: what as 'gold' | 'wood' | 'finish' | 'army' });
      return;
    }
    if (b.dataset.look) { setLook(Number(b.dataset.look)); return; }
    unlockSound();
    if (b.dataset.tab) { tab = b.dataset.tab as 'b' | 'u'; return; }
    if (b.dataset.build) { startBuild(b.dataset.build as BuildingType); return; }
    if (b.dataset.train) { train(b.dataset.train as UnitType, (e as MouseEvent).shiftKey); return; }
    if (b.dataset.cancel) { send({ p: me, k: 'cancel', id: Number(b.dataset.cancel) }); return; }
    switch (b.dataset.a) {
      case 'menu': case 'resume': toggleMenu(); break;
      case 'dev': slot('dev').hidden = !slot('dev').hidden; break;
      case 'speed': speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1; b.textContent = `Tốc độ ×${speed}`; break;
      case 'sound': setSound(!soundOn()); b.classList.toggle('off', !soundOn()); break;
      case 'sell': for (const s of own()) if (s.kind === BUILDING) send({ p: me, k: 'sell', id: s.id }); break;
      case 'upgrade': upgrade(); break;
      case 'stop': send({ p: me, k: 'stop', ids: [...selected] }); break;
      case 'amove': amove = true; break;
      case 'hold': send({ p: me, k: 'hold', ids: [...selected] }); break;
      case 'patrol': patrolMode = true; break;
      case 'surrender': paused = false; send({ p: me, k: 'surrender' }); slot('over').hidden = true; break;
      case 'quit': finish(false); break;
      case 'save': try { localStorage.setItem(SAVE_KEY, JSON.stringify({ map: setup.map.spec.id, seed: setup.seed, slots: setup.slots, startGold: setup.startGold, startWood: setup.startWood, me, fog, tick: w.tick, log })); } catch { say('Không lưu được'); break; } done(); break;
      case 'guide-off': guideOff = true; try { localStorage.setItem('cong-thanh.guide', 'off'); } catch { /* not kept */ } break;
      case 'leave': done(); break;
    }
  };
  const hover = (e: Event) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tip]'); if (b) slot('tip').innerHTML = b.dataset.tip ?? ''; };
  const miniGo = (e: MouseEvent) => { if (!(e.buttons & 1) && e.type !== 'mousedown') return; const r = mini.getBoundingClientRect(), t = view.miniToTile(mini, ((e.clientX - r.left) / r.width) * mini.width, ((e.clientY - r.top) / r.height) * mini.height); if (e.type === 'mousedown' && e.button === 2) { const ids = own().filter((u) => u.kind === UNIT).map((u) => u.id); if (ids.length) send({ p: me, k: 'move', ids, x: t.x, y: t.y }); } else view.lookAt(t.x, t.y); };
  const toggleMenu = () => {
    if (over) return;
    paused = !paused; const o = slot('over'); o.hidden = !paused;
    o.innerHTML = `<div class="card"><h2>Tạm dừng</h2><button data-a="resume" class="primary">Chơi tiếp</button><button data-a="save">Lưu trận và thoát</button><button data-a="surrender">Đầu hàng</button><button data-a="quit">Thoát về trình đơn</button>
      <p class="keys"><b>Chuột trái</b> chọn, kéo để chọn nhiều; khi đang chọn quân thì nhấn để đi, đánh, khai thác; đang chọn công trình thì đặt điểm tập kết · <b>Chuột phải</b> bỏ chọn hoặc huỷ, giữ và kéo để cuộn bản đồ · <b>A</b> + chuột trái: vừa đi vừa đánh · <b>S</b> dừng · <b>Ctrl+số</b> lập nhóm, <b>số</b> gọi nhóm · <b>Nhấn đúp</b> chọn cùng loại · <b>Mũi tên</b>, rê chuột ra mép hoặc giữ chuột giữa để cuộn · <b>Lăn chuột</b> phóng to thu nhỏ · <b>H</b> về căn cứ · <b>Dấu cách</b> tới nơi vừa báo động · <b>Shift</b> khi luyện: 5 quân · <b>Delete</b> bán công trình</p></div>`;
  };
  const onResize = () => { const c = view.centre(); view.resize(); view.lookAt(c.x, c.y); };
  const noMenu = (e: Event) => e.preventDefault();
  canvas.addEventListener('mousedown', down); window.addEventListener('mousemove', move); window.addEventListener('mouseup', up); canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('contextmenu', noMenu);
  window.addEventListener('keydown', key); window.addEventListener('keyup', key); window.addEventListener('resize', onResize);
  root.addEventListener('click', menuClick); root.addEventListener('mouseover', hover); mini.addEventListener('mousedown', miniGo); mini.addEventListener('mousemove', miniGo); mini.addEventListener('contextmenu', noMenu);

  // ----- Panels -----
  let gridKey = '', selKey = '', modeShown = '';
  const longCost = (c: { gold: number; wood: number }) => `${c.gold} vàng${c.wood ? `, ${c.wood} gỗ` : ''}`;
  const cost = (c: { gold: number; wood: number }) => `${c.gold}v${c.wood ? ` ${c.wood}g` : ''}`;
  const panels = () => {
    const pl = w.players[me];
    slot('gold').textContent = String(Math.floor(pl.gold)); slot('wood').textContent = String(Math.floor(pl.wood)); slot('pop').textContent = `${pl.pop}/${pl.popCap}`; slot('tax').textContent = `+${Math.round(pl.taxPerMin)}/phút`;
    slot('clock').textContent = clock(w.tick / TICKS_PER_SEC); slot('alert').textContent = performance.now() < alertUntil ? alertText : pl.pop >= pl.popCap && w.ents.some((e) => e.owner === me && e.queue.length) ? 'Hết chỗ quân: xây thêm nhà dân (N)' : '';
    const modeKey = `${placing}|${look}|${amove}|${patrolMode}`;
    if (modeKey !== modeShown) {
      modeShown = modeKey;
      const looks = placing ? BUILDINGS[placing].looks ?? [] : [];
      slot('mode').innerHTML = placing ? `<span>Đặt ${BUILDINGS[placing].name.toLowerCase()}: chuột trái để đặt, chuột phải để huỷ</span>` + (looks.length > 1 ? `<div class="looks">${looks.map((name, i) => `<button data-look="${i}" aria-pressed="${i === look}" title="Mẫu ${i + 1}"><img src="${(assets.sprites[name]?.image as HTMLImageElement | undefined)?.src ?? ''}" alt="Mẫu ${i + 1}"></button>`).join('')}<small>Chọn mẫu (phím Tab để đổi)</small></div>` : '') : amove ? 'Vừa đi vừa đánh: chọn nơi tới' : patrolMode ? 'Tuần tra: chọn điểm đầu kia' : '';
    }
    const built = new Set(w.ents.filter((e) => e.owner === me && e.kind === BUILDING && !e.build).map((e) => e.type)), queued: Record<string, number> = {};
    for (const e of w.ents) if (e.owner === me) for (const q of e.queue) queued[q.type] = (queued[q.type] ?? 0) + 1;
    const cells = tab === 'b'
      ? BUILDING_TYPES.map((t) => { const d = BUILDINGS[t], locked = !!d.needs && !built.has(d.needs), poor = pl.gold < d.cost.gold || pl.wood < d.cost.wood; return { id: t, attr: `data-build="${t}"`, name: d.name, long: longCost(d.cost), cost: cost(d.cost), off: locked || poor, why: locked ? `Cần ${BUILDINGS[d.needs!].name.toLowerCase()}` : poor ? 'Không đủ tài nguyên' : '', hint: d.hint, n: 0 }; })
      : myUnits.map((t) => { const d = UNITS[t], why = trainBlocker(w, me, t); return { id: t, attr: `data-train="${t}"`, name: d.name, long: longCost(d.cost), cost: cost(d.cost), off: !!why, why: why ?? '', hint: `${d.hint} Máu ${d.hp}, đánh ${d.damage}, tầm ${d.range}, ${d.pop} chỗ.`, n: queued[t] ?? 0 }; });
    const key2 = tab + cells.map((c) => `${c.off ? 0 : 1}${c.n}`).join('');
    if (key2 !== gridKey) {
      gridKey = key2;
      slot('grid').innerHTML = cells.map((c) => `<button ${c.attr} class="${c.off ? 'off' : ''}" data-tip="<b>${c.name}</b> · ${c.long} · phím ${KEYS[c.id]}<br>${c.hint}${c.why ? `<br><em>${c.why}</em>` : ''}"><img src="${icons[c.id]}" alt=""><span>${c.name}</span><small>${c.cost}</small><kbd>${KEYS[c.id] ?? ''}</kbd>${c.n ? `<i>${c.n}</i>` : ''}</button>`).join('');
      root.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    }
    // What is selected
    const sel = [...selected].map((id) => w.byId.get(id)).filter((e): e is Ent => !!e);
    for (const id of [...selected]) if (!w.byId.has(id)) selected.delete(id);
    let html = '';
    if (sel.length === 1) {
      const e = sel[0], name = e.kind === UNIT ? UNITS[e.type as UnitType].name : e.kind === BUILDING ? BUILDINGS[e.type as BuildingType].name : e.kind === MINE ? 'Mỏ vàng' : e.kind === RUIN ? 'Cầu gãy' : 'Cầu gỗ', owner = e.owner ? w.players[e.owner] : null;
      html = `<b>${name}${e.kind === BUILDING ? ` · cấp ${e.level}` : ''}</b>${owner ? ` <span style="color:${owner.colour}">■</span> ${owner.name}` : e.kind === UNIT ? ' · lính lạc' : ''}<br>` + (e.kind === MINE ? `Còn ${e.amount} vàng` : `Máu ${Math.ceil(e.hp)}/${e.maxHp}`) + (e.build ? ` · đang xây ${Math.round(100 - (e.build / BUILDINGS[e.type as BuildingType].time) * 100)}%` : '') + (e.type === 'cart' && e.load ? ` · chở ${e.load} ${e.loadKind === 'gold' ? 'vàng' : 'gỗ'}` : '');
      if (e.owner === me && e.kind === BUILDING) html += `<div class="q">${e.queue.map((q, i) => `<span title="${UNITS[q.type].name}"><img src="${icons[q.type]}" alt="">${i ? '' : Math.round(100 - (q.left / UNITS[q.type].time) * 100) + '%'}</span>`).join('')}${e.queue.length ? `<button data-cancel="${e.id}">Huỷ cuối</button>` : ''}${e.level < MAX_LEVEL && !e.build ? (e.upgrade ? `<span class="up">Đang nâng cấp ${Math.round(100 - (e.upgrade / upgradeTime(e.type as BuildingType, e.level)) * 100)}%</span>` : `<button data-a="upgrade" data-tip="<b>Lên cấp ${e.level + 1}</b>: ${levelNote(e.type as BuildingType)}" title="Lên cấp ${e.level + 1}: ${levelNote(e.type as BuildingType)}">Nâng cấp (Q) · ${cost(upgradeCost(e.type as BuildingType, e.level))}</button>`) : ''}<button data-a="sell">Bán</button></div>`;
    } else if (sel.length) {
      const by: Record<string, number> = {}; for (const e of sel) by[e.type] = (by[e.type] ?? 0) + 1;
      html = `<b>${sel.length} đơn vị</b><div class="q">${Object.entries(by).map(([t, n]) => `<span><img src="${icons[t] ?? ''}" alt="">${n}</span>`).join('')}</div>`;
    }
    if (sel.some((e) => e.owner === me && e.kind === UNIT)) html += '<div class="q"><button data-a="amove" title="Vừa đi vừa đánh">Tấn công (A)</button><button data-a="stop">Dừng (S)</button><button data-a="hold" title="Đứng yên, chỉ đánh kẻ vào tầm, không đuổi theo">Giữ vị trí (.)</button><button data-a="patrol" title="Đi lại giữa chỗ đang đứng và điểm bạn chọn">Tuần tra (;)</button></div>';
    const k3 = html.replace(/\d+%/g, (m) => String(Math.floor(parseInt(m) / 10))); // do not rebuild the panel for every percent
    if (k3 !== selKey) { selKey = k3; slot('sel').innerHTML = html; slot('sel').hidden = !html; }
    view.drawMini(mini, me);
    // First steps, ticked off as they are done
    if (!guideOff && !over) {
      const mineNow = w.ents.filter((e) => e.owner === me), has = (t: string) => mineNow.some((e) => e.type === t && !e.build), soldiers = mineNow.filter((e) => e.kind === UNIT && e.type !== 'cart').length;
      const steps: Array<[string, boolean]> = [['Xây <b>nhà dân</b> (phím N) để có thêm chỗ quân và thuế', has('house')], ['Xây <b>nhà luyện binh</b> (B)', has('barracks')], ['Sang tab <b>Quân</b>, luyện thêm 5 lính', soldiers >= 9], ['<b>Kéo chuột</b> chọn lính, rồi <b>nhấn chuột trái</b> tới nơi cần đi', ordered && soldiers > 0], ['Xây <b>tường</b> ([) bằng cách nhấn giữ và kéo; thêm một <b>cổng</b> (])', has('wall') && has('gate')], ['Tìm và phá hết công trình của địch', false]];
      const html = '<b>Bước đầu</b><button data-a="guide-off" title="Ẩn hướng dẫn">×</button><ol>' + steps.map(([text, done]) => `<li class="${done ? 'done' : ''}">${text}</li>`).join('') + '</ol>', g2 = slot('guide');
      if (g2.dataset.k !== html) { g2.dataset.k = html; g2.innerHTML = html; }
      g2.hidden = false;
    } else slot('guide').hidden = true;
    // Under the pointer: name and level of a building, and a blade for a cursor over anything your troops would attack.
    const tip = slot('hover'), under = !over && !paused && !drag?.moved && !panning && mouseSeen && mouse.x < canvas.width - 240 * view.dpr && mouse.y > 40 * view.dpr ? pick(mouse.x, mouse.y) : null;
    const foe = !!under && under.kind !== MINE && under.kind !== SPAN && under.kind !== RUIN && hostile(w, me, under.owner) && own().some((u) => u.kind === UNIT && UNITS[u.type as UnitType].damage > 0);
    canvas.style.cursor = placing ? 'cell' : amove || foe ? SWORD : 'default';
    if (under && under.kind !== UNIT && !placing) {
      const who = under.owner ? w.players[under.owner] : null, label = under.kind === BUILDING ? `<b>${BUILDINGS[under.type as BuildingType].name}</b> · cấp ${under.level}${under.build ? ' · đang xây' : under.upgrade ? ' · đang nâng cấp' : ''}` : under.kind === MINE ? `<b>Mỏ vàng</b> · còn ${under.amount}` : under.kind === RUIN ? '<b>Cầu gãy</b> · chọn xe thồ rồi nhấn vào đây để dựng lại (tốn gỗ)' : '<b>Cầu gỗ</b> · phá được';
      const html = label + (who ? `<br><span style="color:${who.colour}">■</span> ${who.name}${who.id === me ? '' : who.team === team ? ' · đồng minh' : ' · địch'}` : '') + (under.kind !== MINE && under.kind !== RUIN ? `<br>Máu ${Math.ceil(under.hp)}/${under.maxHp}` : '');
      if (tip.dataset.k !== html) { tip.dataset.k = html; tip.innerHTML = html; }
      tip.hidden = false; tip.style.left = `${mouse.x / view.dpr + 16}px`; tip.style.top = `${mouse.y / view.dpr + 18}px`;
    } else tip.hidden = true;
  };

  // ----- The loop -----
  let resolve!: (r: MatchResult) => void, raf = 0, last = performance.now(), owed = 0, frame = 0;
  const result = new Promise<MatchResult>((r) => { resolve = r; });
  const done = () => {
    cancelAnimationFrame(raf);
    canvas.removeEventListener('mousedown', down); window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('contextmenu', noMenu);
    window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); window.removeEventListener('resize', onResize); root.removeEventListener('click', menuClick); root.removeEventListener('mouseover', hover);
    root.innerHTML = ''; canvas.style.cursor = 'default';
    resolve({ won: w.winner === team, world: w, me, seconds: w.tick / TICKS_PER_SEC });
  };
  const finish = (won: boolean) => {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* nothing saved */ }
    over = true; paused = false; setMusic(won ? 'march' : 'calm'); view.fogOn = false; view.updateFog(); sound(won ? 'victory' : 'alarm');
    const rows = w.players.filter((p) => p.id).map((p) => `<tr class="${p.team === w.winner ? 'win' : ''}"><td><span style="color:${p.colour}">■</span> ${p.name}</td><td>${p.team}</td><td>${p.stats.unitsBuilt}</td><td>${p.stats.unitsKilled}</td><td>${p.stats.unitsLost}</td><td>${p.stats.buildingsDestroyed}</td><td>${p.stats.goldGathered}</td><td>${p.stats.woodGathered}</td></tr>`).join('');
    const o = slot('over'); o.hidden = false;
    o.innerHTML = `<div class="card wide"><h2 class="${won ? 'won' : 'lost'}">${won ? 'Chiến thắng' : 'Thất bại'}</h2><p>Thời gian trận: ${clock(w.tick / TICKS_PER_SEC)}</p>
      <table><tr><th>Phe</th><th>Đội</th><th>Quân ra</th><th>Diệt</th><th>Mất</th><th>Phá công trình</th><th>Vàng</th><th>Gỗ</th></tr>${rows}</table><button data-a="leave" class="primary">Về trình đơn</button></div>`;
  };
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now; view.time += dt;
    view.glide(dt);
    if (!paused) view.townsfolk(dt * speed);
    // Scroll: arrow keys, or the pointer against the edge of the window
    const edge = 6 * view.dpr, sp = 900 * dt * view.dpr;
    let dx = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0), dy = (held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0);
    if (mouseSeen && document.hasFocus() && !panning && !paused) { if (mouse.x <= edge) dx = -1; else if (mouse.x >= canvas.width - edge) dx = 1; if (mouse.y <= 2) dy = -1; else if (mouse.y >= canvas.height - edge) dy = 1; }
    if (dx || dy) view.pan(dx * sp, dy * sp);
    if (!paused && !over) {
      owed += dt * TICKS_PER_SEC * speed;
      let ran = 0;
      while (owed >= 1 && ran++ < 8) {
        owed -= 1; const cmds = pending.splice(0); if (cmds.length) log.push([w.tick, cmds]); step(w, cmds); view.addEvents(w.events);
        for (const ev of w.events) {
          if (ev.k === 'attacked' && ev.owner === me) { const p = view.toScreen(ev.x, ev.y); if (p.x < 0 || p.y < 0 || p.x > canvas.width || p.y > canvas.height) { if (performance.now() > alertUntil) sound('alarm'); say('Quân ta đang bị tấn công! (dấu cách để tới)', ev.x, ev.y); } }
          if ((ev.k === 'hit' || ev.k === 'shot') && w.tick % 4 === 0) { const p = view.toScreen(ev.k === 'hit' ? ev.x : ev.x1, ev.k === 'hit' ? ev.y : ev.y1); if (p.x > 0 && p.y > 0 && p.x < canvas.width && p.y < canvas.height) fightAt = now; }
          if (ev.k === 'shot' && Math.random() < 0.15) { const p = view.toScreen(ev.x1, ev.y1); if (p.x > 0 && p.y > 0 && p.x < canvas.width && p.y < canvas.height) sound('clash'); }
          else if (ev.k === 'built' && ev.owner === me && ev.type in BUILDINGS) say(`${BUILDINGS[ev.type as BuildingType].name} đã xây xong`);
        }
        if (w.tick % 5 === 0) view.updateFog();
        if (w.winner || !w.players[me].alive) { finish(w.winner === team); break; }
      }
      if (ran > 8) owed = 0;
    }
    // The score drives harder while there is fighting on screen, and eases off a few seconds after.
    if (!over) setMusic(now - fightAt < 6000 ? 'battle' : 'march');
    const box = drag?.moved ? { x0: drag.x0, y0: drag.y0, x1: mouse.x, y1: mouse.y } : null;
    view.render(selected, ghostAt(), box, me);
    if (frame++ % 6 === 0) panels();
  };
  raf = requestAnimationFrame(loop);
  void gap;
  return result;
}

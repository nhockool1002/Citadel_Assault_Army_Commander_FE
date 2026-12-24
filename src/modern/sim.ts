// The modern battle itself. The world only ever changes through step() and the commands given to it, with its own
// random numbers, so the same commands always give the same battle (needed later for saved games and online play).
import { BUILDINGS, BUILD_REACH, HARVEST_LOAD, NUKE_CHARGE, NUKE_DAMAGE, NUKE_FLIGHT, NUKE_RADIUS, ORE_PER_TILE, TPS, VERSUS, edge, unitsOf, type BotLevel, type BuildingDef, type BuildingId, type UnitDef } from './data';
import { G, O, grow, type Battlefield, type MapSpec } from './maps';

export type Order =
  | { k: 'idle' } | { k: 'move'; x: number; y: number; attack?: boolean } | { k: 'attack'; id: number } | { k: 'harvest'; back?: boolean };
export interface Ent {
  id: number; owner: number; b: boolean; type: string; x: number; y: number; hp: number; max: number; dir: number;
  order: Order; path: number[] | null; repath: number; wait: number; target: number; cool: number; kills: number; cargo: number;
  /** Buildings: 0..1 while going up, then 1. */ built: number; queue: { type: string; left: number; total: number }[]; rally: { x: number; y: number } | null; charge: number; hitAt: number; fly: boolean;
}
export interface Player {
  id: number; team: number; country: string; colour: string; credits: number; made: number; used: number; alive: boolean; bot: BotLevel | null;
  units: Record<string, UnitDef>; has: Partial<Record<BuildingId, number>>; stats: { built: number; trained: number; killed: number; lost: number; mined: number }; ai?: unknown;
}
export type Command =
  | { k: 'move'; ids: number[]; x: number; y: number; attack?: boolean } | { k: 'attack'; ids: number[]; target: number } | { k: 'stop'; ids: number[] }
  | { k: 'deploy'; id: number } | { k: 'build'; type: BuildingId; x: number; y: number } | { k: 'train'; at: number; type: string } | { k: 'cancel'; at: number }
  | { k: 'sell'; id: number } | { k: 'rally'; at: number; x: number; y: number } | { k: 'harvest'; ids: number[] } | { k: 'nuke'; at: number; x: number; y: number }
  | { k: 'cheat'; what: 'credits' | 'finish' | 'reveal' };
export type Event =
  | { k: 'shot'; x: number; y: number; tx: number; ty: number; w: string; air: boolean } | { k: 'boom'; x: number; y: number; r: number } | { k: 'die'; x: number; y: number; b: boolean; owner: number }
  | { k: 'built'; owner: number; type: string } | { k: 'ready'; owner: number; type: string } | { k: 'attacked'; owner: number; x: number; y: number } | { k: 'nuke'; x: number; y: number; owner: number } | { k: 'siren'; owner: number };
export interface Setup { map: MapSpec; seed: number; nukes: boolean; credits: number; players: { country: string; colour: string; team: number; bot: BotLevel | null }[]; /** Which of the map's starting places each side takes; in order when left out. */ slots?: number[] }
export interface World {
  setup: Setup; field: Battlefield; w: number; h: number; tick: number; seed: number; ents: Ent[]; byId: Map<number, Ent>; next: number; players: Player[];
  /** 0 free, otherwise the id of the building standing on the tile. */ solid: Int32Array; ore: Uint16Array; oreTiles: number[];
  events: Event[]; nukes: { owner: number; x: number; y: number; at: number }[]; winner: number; paths: number; cells: Map<number, Ent[]>; reveal: boolean;
}

export const rand = (w: World): number => { w.seed = (w.seed + 0x6d2b79f5) >>> 0; let t = w.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const defOf = (w: World, e: Ent): UnitDef => w.players[e.owner].units[e.type];
export const bdef = (e: Ent): BuildingDef => BUILDINGS[e.type as BuildingId];
export const lowPower = (p: Player): boolean => p.used > p.made;
export const enemies = (w: World, a: number, b: number): boolean => w.players[a].team !== w.players[b].team;

export function createWorld(setup: Setup): World {
  const field = grow(setup.map), { w, h } = setup.map, ore = new Uint16Array(w * h), oreTiles: number[] = [];
  for (let i = 0; i < w * h; i++) if (field.object[i] === O.ORE) { ore[i] = ORE_PER_TILE; oreTiles.push(i); }
  const world: World = { setup, field, w, h, tick: 0, seed: setup.seed >>> 0, ents: [], byId: new Map(), next: 1, players: [], solid: new Int32Array(w * h), ore, oreTiles, events: [], nukes: [], winner: -1, paths: 0, cells: new Map(), reveal: false };
  setup.players.forEach((p, i) => {
    world.players.push({ id: i, team: p.team, country: p.country, colour: p.colour, credits: setup.credits, made: 0, used: 0, alive: true, bot: p.bot, units: Object.fromEntries(unitsOf(p.country).map(u => [u.id, u])), has: {}, stats: { built: 0, trained: 0, killed: 0, lost: 0, mined: 0 } });
    const s = field.starts[setup.slots?.[i] ?? i]; addUnit(world, i, 'mcv', s.x + 0.5, s.y + 0.5);
    for (const [dx, dy] of [[-2, 2], [2, 2], [0, 3]]) addUnit(world, i, 'rifleman', s.x + dx + 0.5, s.y + dy + 0.5);
  });
  return world;
}
function blank(w: World, owner: number, type: string, x: number, y: number, hp: number): Ent {
  const e: Ent = { id: w.next++, owner, b: false, type, x, y, hp, max: hp, dir: 1, order: { k: 'idle' }, path: null, repath: 0, wait: 0, target: 0, cool: 0, kills: 0, cargo: 0, built: 1, queue: [], rally: null, charge: 0, hitAt: -99, fly: false };
  w.ents.push(e); w.byId.set(e.id, e); return e;
}
export function addUnit(w: World, owner: number, type: string, x: number, y: number): Ent {
  const d = w.players[owner].units[type], e = blank(w, owner, type, x, y, d.hp); e.fly = d.armour === 'air';
  if (d.role === 'harvester') e.order = { k: 'harvest' };
  return e;
}
export function addBuilding(w: World, owner: number, type: BuildingId, x: number, y: number, done = false): Ent {
  const d = BUILDINGS[type], e = blank(w, owner, type, x, y, d.hp); e.b = true; e.built = done || d.time === 0 ? 1 : 0; if (e.built < 1) e.hp = Math.max(1, Math.round(d.hp * 0.1));
  for (let ty = y; ty < y + d.h; ty++) for (let tx = x; tx < x + d.w; tx++) w.solid[ty * w.w + tx] = e.id;
  return e;
}
export const centre = (e: Ent): { x: number; y: number } => e.b ? { x: e.x + bdef(e).w / 2, y: e.y + bdef(e).h / 2 } : { x: e.x, y: e.y };
export function walkable(w: World, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= w.w || y >= w.h) return false;
  const i = y * w.w + x, o = w.field.object[i];
  return !w.solid[i] && w.field.ground[i] !== G.WATER && (o === O.NONE || o === O.ORE || o === O.CRATE);
}

// ---------------------------------------------------------------- building rules
export function countOf(w: World, owner: number, type: string): number { let n = 0; for (const e of w.ents) if (e.owner === owner && e.hp > 0) { if (e.type === type) n++; for (const q of e.queue) if (q.type === type) n++; } return n; }
/** Why this building may not be put here, or '' if it may. */
export function buildBlocker(w: World, owner: number, type: BuildingId, x: number, y: number, place = true): string {
  const d = BUILDINGS[type], p = w.players[owner];
  if (type === 'hq') return 'Sở chỉ huy chỉ có bằng cách bung Xe nhà chính';
  if (type === 'silo' && !w.setup.nukes) return 'Trận này không bật vũ khí hạt nhân';
  if (type === 'silo' && countOf(w, owner, 'silo')) return 'Mỗi nước chỉ có một bệ phóng';
  if (!p.has.hq) return 'Cần Sở chỉ huy';
  for (const n of d.needs) if (!p.has[n]) return `Cần ${BUILDINGS[n].name}`;
  if (p.credits < d.cost) return 'Không đủ tiền';
  if (!place) return '';
  for (let ty = y; ty < y + d.h; ty++) for (let tx = x; tx < x + d.w; tx++) { if (!walkable(w, tx, ty) || w.field.object[ty * w.w + tx] === O.ORE) return 'Chỗ này bị chắn'; }
  for (const e of w.ents) if (!e.b && !e.fly && e.x >= x && e.x < x + d.w && e.y >= y && e.y < y + d.h) return 'Có đơn vị đang đứng ở đây';
  for (const e of w.ents) {
    if (!e.b || e.owner !== owner || !bdef(e).extends) continue;
    const o = bdef(e), gapX = Math.max(e.x - (x + d.w), x - (e.x + o.w), 0), gapY = Math.max(e.y - (y + d.h), y - (e.y + o.h), 0);
    if (Math.max(gapX, gapY) <= BUILD_REACH) return '';
  }
  return 'Quá xa căn cứ: phải xây gần công trình của mình';
}
export function trainBlocker(w: World, owner: number, type: string): string {
  const p = w.players[owner], d = p.units[type];
  if (!d) return 'Không có đơn vị này';
  if (!p.has[d.from]) return `Cần ${BUILDINGS[d.from].name}`;
  if (d.needs && !p.has[d.needs]) return `Cần ${BUILDINGS[d.needs].name}`;
  if (d.limit && countOf(w, owner, type) >= d.limit) return `Tối đa ${d.limit}`;
  if (p.credits < d.cost) return 'Không đủ tiền';
  return '';
}
function recount(w: World): void {
  for (const p of w.players) { p.made = 0; p.used = 0; p.has = {}; }
  for (const e of w.ents) if (e.b && e.hp > 0 && e.built >= 1) {
    const p = w.players[e.owner], d = bdef(e); p.has[d.id] = (p.has[d.id] ?? 0) + 1;
    if (d.power > 0) p.made += Math.round(d.power * (0.5 + 0.5 * e.hp / e.max)); else p.used -= d.power;
  }
}

// ---------------------------------------------------------------- finding the way
let open: number[] = [], cost = new Float32Array(0), stamp = new Int32Array(0), from = new Int32Array(0), mark = 0;
/** A path of tile indices from (sx, sy) to within `reach` tiles of the rectangle, or as near as a limited search gets. */
export function findPath(w: World, sx: number, sy: number, gx: number, gy: number, gw: number, gh: number, reach: number): number[] {
  const W = w.w, n = W * w.h; if (cost.length < n) { cost = new Float32Array(n); stamp = new Int32Array(n); from = new Int32Array(n); }
  mark++; open = [];
  const gap = (x: number, y: number) => Math.max(gx - x, x - (gx + gw - 1), 0, gy - y, y - (gy + gh - 1));
  const key = (i: number) => cost[i] + gap(i % W, (i - i % W) / W) * 1.01;
  const push = (i: number) => { open.push(i); let c = open.length - 1; const k = key(i); while (c > 0) { const p = (c - 1) >> 1; if (key(open[p]) <= k) break; open[c] = open[p]; c = p; } open[c] = i; };
  const pop = () => { const top = open[0], last = open.pop()!; if (open.length) { let c = 0; const k = key(last); for (;;) { let m = c * 2 + 1; if (m >= open.length) break; if (m + 1 < open.length && key(open[m + 1]) < key(open[m])) m++; if (key(open[m]) >= k) break; open[c] = open[m]; c = m; } open[c] = last; } return top; };
  const start = sy * W + sx; cost[start] = 0; stamp[start] = mark; from[start] = -1; push(start);
  let best = start, bestGap = gap(sx, sy), seen = 0;
  while (open.length && seen++ < 12000) {
    const i = pop(), x = i % W, y = (i - x) / W, d = gap(x, y);
    if (d < bestGap) { bestGap = d; best = i; }
    if (d <= reach) { best = i; break; }
    for (let k = 0; k < 8; k++) {
      const dx = [1, -1, 0, 0, 1, 1, -1, -1][k], dy = [0, 0, 1, -1, 1, -1, 1, -1][k], nx = x + dx, ny = y + dy;
      if (!walkable(w, nx, ny)) continue;
      if (k > 3 && (!walkable(w, x + dx, y) || !walkable(w, x, y + dy))) continue;
      const j = ny * W + nx, c = cost[i] + (k > 3 ? 1.414 : 1);
      if (stamp[j] !== mark || c < cost[j]) { stamp[j] = mark; cost[j] = c; from[j] = i; push(j); }
    }
  }
  const out: number[] = []; for (let i = best; i !== start && i >= 0; i = from[i]) out.push(i);
  return out.reverse();
}
function nearFree(w: World, x: number, y: number): { x: number; y: number } {
  for (let r = 0; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && walkable(w, x + dx, y + dy)) return { x: x + dx, y: y + dy };
  return { x, y };
}

// ---------------------------------------------------------------- commands
export function apply(w: World, owner: number, c: Command): void {
  const p = w.players[owner], mine = (id: number) => { const e = w.byId.get(id); return e && e.owner === owner && e.hp > 0 ? e : null; };
  switch (c.k) {
    case 'move': {
      const list = c.ids.map(mine).filter((e): e is Ent => !!e && !e.b), side = Math.ceil(Math.sqrt(list.length));
      list.forEach((e, i) => { const ox = (i % side) - (side - 1) / 2, oy = Math.floor(i / side) - (side - 1) / 2, t = e.fly ? { x: Math.floor(c.x + ox * 1.5), y: Math.floor(c.y + oy * 1.5) } : nearFree(w, Math.floor(c.x + ox), Math.floor(c.y + oy)); e.order = { k: 'move', x: t.x + 0.5, y: t.y + 0.5, attack: c.attack }; e.path = null; e.target = 0; });
      break;
    }
    case 'attack': { const t = w.byId.get(c.target); if (!t) break; for (const id of c.ids) { const e = mine(id); if (e && !e.b && canHit(w, e, t)) { e.order = { k: 'attack', id: t.id }; e.path = null; e.target = t.id; } } break; }
    case 'stop': for (const id of c.ids) { const e = mine(id); if (e && !e.b) { e.order = { k: 'idle' }; e.path = null; e.target = 0; } } break;
    case 'harvest': for (const id of c.ids) { const e = mine(id); if (e && defOf(w, e)?.role === 'harvester') { e.order = { k: 'harvest' }; e.path = null; } } break;
    case 'deploy': {
      const e = mine(c.id); if (!e || e.b || defOf(w, e).role !== 'mcv') break;
      const x = Math.floor(e.x) - 2, y = Math.floor(e.y) - 2, d = BUILDINGS.hq; let ok = true;
      for (let ty = y; ty < y + d.h; ty++) for (let tx = x; tx < x + d.w; tx++) if (!walkable(w, tx, ty) || w.field.object[ty * w.w + tx] === O.ORE) ok = false;
      if (!ok) break;
      e.hp = 0; remove(w, e, false); addBuilding(w, owner, 'hq', x, y, true); p.stats.built++; w.events.push({ k: 'built', owner, type: 'hq' }); recount(w);
      for (const u of w.ents) if (!u.b && !u.fly && u.hp > 0 && u.x >= x && u.x < x + 4 && u.y >= y && u.y < y + 4) { const t = nearFree(w, Math.floor(u.x), Math.floor(u.y)); u.x = t.x + 0.5; u.y = t.y + 0.5; u.path = null; }
      break;
    }
    case 'build': if (!buildBlocker(w, owner, c.type, c.x, c.y)) { p.credits -= BUILDINGS[c.type].cost; addBuilding(w, owner, c.type, c.x, c.y); } break;
    case 'train': { const at = mine(c.at), d = p.units[c.type]; if (at && at.b && at.built >= 1 && d && at.type === d.from && at.queue.length < 9 && !trainBlocker(w, owner, c.type)) { p.credits -= d.cost; at.queue.push({ type: c.type, left: d.time * TPS, total: d.time * TPS }); } break; }
    case 'cancel': { const at = mine(c.at); const q = at?.queue.pop(); if (q) p.credits += p.units[q.type].cost; break; }
    case 'rally': { const at = mine(c.at); if (at?.b) at.rally = { x: c.x, y: c.y }; break; }
    case 'sell': { const e = mine(c.id); if (e?.b && e.type !== 'hq') { p.credits += Math.round(bdef(e).cost * 0.5 * e.hp / e.max); e.hp = 0; } break; }
    case 'nuke': { const at = mine(c.at); if (at && at.type === 'silo' && at.built >= 1 && at.charge >= NUKE_CHARGE) { at.charge = 0; w.nukes.push({ owner, x: c.x, y: c.y, at: w.tick + NUKE_FLIGHT }); w.events.push({ k: 'siren', owner }); } break; }
    case 'cheat': if (c.what === 'credits') p.credits += 10000; else if (c.what === 'reveal') w.reveal = !w.reveal; else for (const e of w.ents) if (e.owner === owner) { if (e.b && e.built < 1) { e.built = 0.9999; e.hp = e.max; } for (const q of e.queue) q.left = 0; if (e.type === 'silo') e.charge = NUKE_CHARGE; } break;
  }
}

// ---------------------------------------------------------------- fighting
const armourOf = (w: World, e: Ent) => e.b ? 'building' as const : defOf(w, e).armour;
export function canHit(w: World, a: Ent, t: Ent): boolean {
  const wp = a.b ? bdef(a).weapon : defOf(w, a).weapon;
  return !!wp && t.hp > 0 && enemies(w, a.owner, t.owner) && VERSUS[wp][armourOf(w, t)] > 0;
}
const dist = (a: Ent, t: Ent): number => { if (!t.b) { const c = centre(a); return Math.hypot(c.x - t.x, c.y - t.y); } const d = bdef(t), c = centre(a); return Math.hypot(Math.max(t.x - c.x, 0, c.x - (t.x + d.w)), Math.max(t.y - c.y, 0, c.y - (t.y + d.h))); };
function hurt(w: World, by: Ent | null, t: Ent, amount: number): void {
  if (t.hp <= 0) return;
  // Infantry beside trees are harder to hit
  if (!t.b && defOf(w, t).armour === 'inf') { const i = Math.floor(t.y) * w.w + Math.floor(t.x); if (w.field.object[i + 1] === O.TREE || w.field.object[i - 1] === O.TREE || w.field.object[i + w.w] === O.TREE || w.field.object[i - w.w] === O.TREE) amount *= 0.75; }
  t.hp -= amount; if (w.tick - t.hitAt > 100) w.events.push({ k: 'attacked', owner: t.owner, x: t.x, y: t.y }); t.hitAt = w.tick;
  if (t.hp <= 0 && by) { by.kills++; w.players[by.owner].stats.killed++; }
  if (t.hp > 0 && by && !t.b && t.order.k === 'idle' && !t.target && canHit(w, t, by)) { t.target = by.id; t.order = { k: 'attack', id: by.id }; }
}
function fire(w: World, a: Ent, t: Ent, wp: keyof typeof VERSUS, damage: number, splash: number | undefined): void {
  const from = centre(a), to = centre(t), rank = a.kills >= 7 ? 1.3 : a.kills >= 3 ? 1.15 : 1; let amount = damage * rank * edge(w.players[a.owner].country, wp);
  if (w.players[a.owner].country === 'vn' && !a.b && defOf(w, a).armour === 'inf') { const i = Math.floor(a.y) * w.w + Math.floor(a.x); if (w.field.object[i + 1] === O.TREE || w.field.object[i - 1] === O.TREE || w.field.object[i + w.w] === O.TREE || w.field.object[i - w.w] === O.TREE) amount *= 1.1; }
  w.events.push({ k: 'shot', x: from.x, y: from.y, tx: to.x, ty: to.y, w: wp, air: a.fly });
  if (splash && !t.fly) { w.events.push({ k: 'boom', x: to.x, y: to.y, r: splash }); for (const o of around(w, to.x, to.y, splash + 2)) if (!o.fly && o.hp > 0 && (enemies(w, a.owner, o.owner)) && dist2(o, to.x, to.y) <= splash) hurt(w, a, o, amount * VERSUS[wp][armourOf(w, o)] / 100 * (o === t ? 1 : 0.6)); }
  else hurt(w, a, t, amount * VERSUS[wp][armourOf(w, t)] / 100);
}
const dist2 = (t: Ent, x: number, y: number): number => { if (!t.b) return Math.hypot(t.x - x, t.y - y); const d = bdef(t); return Math.hypot(Math.max(t.x - x, 0, x - (t.x + d.w)), Math.max(t.y - y, 0, y - (t.y + d.h))); };
const CELL = 8;
function around(w: World, x: number, y: number, r: number): Ent[] {
  const out: Ent[] = [], x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { const list = w.cells.get(cy * 4096 + cx); if (list) for (const e of list) out.push(e); }
  return out;
}
function seek(w: World, a: Ent, range: number): Ent | null {
  const c = centre(a); let best: Ent | null = null, bd = Infinity;
  for (const t of around(w, c.x, c.y, range + 3)) { if (!canHit(w, a, t)) continue; const raw = dist(a, t); if (raw > range) continue; const d = raw + (t.b && !bdef(t).weapon ? 3 : 0); if (d < bd) { bd = d; best = t; } }
  return best;
}
function remove(w: World, e: Ent, loud = true): void {
  if (e.b) { const d = bdef(e); for (let ty = e.y; ty < e.y + d.h; ty++) for (let tx = e.x; tx < e.x + d.w; tx++) if (w.solid[ty * w.w + tx] === e.id) w.solid[ty * w.w + tx] = 0; }
  if (loud) { const c = centre(e); w.events.push({ k: 'die', x: c.x, y: c.y, b: e.b, owner: e.owner }); w.players[e.owner].stats.lost++; }
  w.byId.delete(e.id);
}

// ---------------------------------------------------------------- one tick
function walk(w: World, e: Ent, tx: number, ty: number, gw: number, gh: number, reach: number, speed: number): boolean {
  // Returns true once there is nothing more to walk
  if (e.fly) { const dx = tx + gw / 2 - e.x, dy = ty + gh / 2 - e.y, d = Math.hypot(dx, dy); if (d <= Math.max(reach, speed)) return true; e.x += dx / d * speed; e.y += dy / d * speed; face(e, dx, dy); return false; }
  if (!e.path) {
    if (w.paths <= 0 || e.wait > w.tick) return false;
    w.paths--; e.path = findPath(w, Math.floor(e.x), Math.floor(e.y), Math.floor(tx), Math.floor(ty), gw, gh, reach); e.repath = w.tick + 40;
    if (!e.path.length) { e.path = null; e.wait = w.tick + 20; return true; }
  }
  const i = e.path[0], px = i % w.w + 0.5, py = (i - i % w.w) / w.w + 0.5;
  if (!walkable(w, Math.floor(px), Math.floor(py))) { e.path = null; return false; }
  const dx = px - e.x, dy = py - e.y, d = Math.hypot(dx, dy);
  if (d <= speed) { e.x = px; e.y = py; e.path.shift(); if (!e.path.length) { e.path = null; const gx = Math.floor(tx), gy = Math.floor(ty), far = Math.max(gx - px, px - (gx + gw), 0, gy - py, py - (gy + gh)); return far <= reach + 1.5; } } else { e.x += dx / d * speed; e.y += dy / d * speed; face(e, dx, dy); }
  return false;
}
const face = (e: Ent, dx: number, dy: number): void => { e.dir = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8; };

export function step(w: World): void {
  w.tick++; w.paths = 30;
  if (w.tick % 10 === 1) recount(w);
  w.cells.clear();
  for (const e of w.ents) { const c = centre(e), k = Math.floor(c.y / CELL) * 4096 + Math.floor(c.x / CELL); let l = w.cells.get(k); if (!l) w.cells.set(k, l = []); l.push(e); }

  for (const e of w.ents) {
    if (e.hp <= 0) continue;
    const p = w.players[e.owner], low = lowPower(p);
    if (e.cool > 0) e.cool--;
    if (e.b) {
      const d = bdef(e);
      if (e.built < 1) { e.built = Math.min(1, e.built + (low ? 0.5 : 1) / (d.time * TPS)); e.hp = Math.min(e.max, e.hp + e.max * 0.9 / (d.time * TPS) * (low ? 0.5 : 1)); if (e.built >= 1) { p.stats.built++; w.events.push({ k: 'built', owner: e.owner, type: e.type }); recount(w); if (e.type === 'refinery') { const t = nearFree(w, e.x + 1, e.y + d.h); addUnit(w, e.owner, 'harvester', t.x + 0.5, t.y + 0.5); } } continue; }
      if (e.queue.length) {
        const q = e.queue[0]; q.left -= low ? 0.5 : 1;
        if (q.left <= 0) { e.queue.shift(); const t = nearFree(w, e.x + Math.floor(d.w / 2), e.y + d.h), u = addUnit(w, e.owner, q.type, t.x + 0.5, t.y + 0.5); p.stats.trained++; w.events.push({ k: 'ready', owner: e.owner, type: q.type }); if (e.rally && !defOf(w, u).role) { u.order = { k: 'move', x: e.rally.x, y: e.rally.y }; } else if (u.fly) { u.order = { k: 'move', x: t.x + 0.5, y: t.y + 2.5 }; } }
      }
      if (e.type === 'silo' && !low && e.charge < NUKE_CHARGE) e.charge++;
      if (e.type === 'depot' && w.tick % 10 === 0) for (const o of around(w, e.x + 1.5, e.y + 1, 5)) if (!o.b && o.owner === e.owner && o.hp > 0 && o.hp < o.max && defOf(w, o).armour !== 'inf' && dist2(e, o.x, o.y) < 3) o.hp = Math.min(o.max, o.hp + 8);
      if (d.weapon && !(low && d.power < 0)) {
        let t = e.target ? w.byId.get(e.target) : undefined; if (!t || t.hp <= 0 || dist(e, t) > d.range!) { t = undefined; e.target = 0; if ((w.tick + e.id) % 6 === 0) { const s = seek(w, e, d.range!); if (s) { t = s; e.target = s.id; } } }
        if (t && e.cool <= 0) { fire(w, e, t, d.weapon, d.damage!, undefined); e.cool = d.cooldown!; }
      }
      continue;
    }
    const d = defOf(w, e), speed = d.speed / TPS;
    if (e.kills >= 7 && e.hp < e.max && w.tick % 20 === 0) e.hp = Math.min(e.max, e.hp + 2);
    if (d.heals && w.tick % d.cooldown === 0) {
      for (const o of around(w, e.x, e.y, d.range + 3)) { if (o.owner !== e.owner || o.hp <= 0 || o.hp >= o.max || o === e) continue; const a = armourOf(w, o), fits = d.heals === 'building' ? o.b && o.built >= 1 : d.heals === 'inf' ? a === 'inf' : (a === 'light' || a === 'heavy'); if (fits && dist2(o, e.x, e.y) <= d.range) { o.hp = Math.min(o.max, o.hp + d.damage); break; } }
    }
    if (d.role === 'harvester' && e.order.k === 'harvest') { harvest(w, e, speed); continue; }
    // Who to shoot
    let t = e.target ? w.byId.get(e.target) : undefined;
    if (t && (t.hp <= 0 || !canHit(w, e, t))) { t = undefined; e.target = 0; if (e.order.k === 'attack') e.order = { k: 'idle' }; }
    if (d.weapon && !t && e.order.k !== 'attack' && (e.order.k !== 'move' || e.order.attack) && (w.tick + e.id) % 6 === 0) { const s = seek(w, e, e.order.k === 'idle' ? d.range : d.sight); if (s) { t = s; e.target = s.id; } }
    if (d.weapon && t) {
      const far = dist(e, t), chase = e.order.k === 'attack' || (e.order.k === 'move' && e.order.attack);
      if (far <= d.range) { const c = centre(t); face(e, c.x - e.x, c.y - e.y); if (e.cool <= 0) { fire(w, e, t, d.weapon, d.damage, d.splash); e.cool = d.cooldown; } e.path = chase ? null : e.path; if (chase || e.order.k === 'idle') continue; }
      else if (chase) { if (e.path && w.tick > e.repath && !t.b) e.path = null; const bd = t.b ? bdef(t) : null; walk(w, e, t.b ? t.x : Math.floor(t.x), t.b ? t.y : Math.floor(t.y), bd ? bd.w : 1, bd ? bd.h : 1, Math.max(1, Math.floor((d.range - 0.5) * 0.7)), speed); continue; }
      else if (e.order.k === 'idle') { e.target = 0; }
    }
    if (e.order.k === 'move') { if (walk(w, e, Math.floor(e.order.x), Math.floor(e.order.y), 1, 1, 0, speed)) e.order = { k: 'idle' }; }
  }

  // Ore slowly comes back where it was mined, so a long war never runs dry
  if (w.tick % (30 * TPS) === 0) for (const t of w.oreTiles) if (w.ore[t] < ORE_PER_TILE && !w.solid[t]) { w.ore[t] = Math.min(ORE_PER_TILE, w.ore[t] + 90); w.field.object[t] = O.ORE; }

  // Nuclear strikes landing
  for (const n of w.nukes) if (n.at === w.tick) { w.events.push({ k: 'nuke', x: n.x, y: n.y, owner: n.owner }); for (const e of w.ents) { if (e.hp <= 0) continue; const far = dist2(e, n.x, n.y); if (far <= NUKE_RADIUS) hurt(w, null, e, NUKE_DAMAGE * (1 - far / NUKE_RADIUS * 0.6)); } }
  w.nukes = w.nukes.filter(n => n.at > w.tick);

  // The fallen, and who is still in the fight
  let any = false; for (const e of w.ents) if (e.hp <= 0) { if (w.byId.has(e.id)) remove(w, e); any = true; }
  if (any) { w.ents = w.ents.filter(e => e.hp > 0); recount(w); }
  if (w.tick % 20 === 0 && w.winner < 0) {
    const has = w.players.map(() => false); for (const e of w.ents) if (e.b || defOf(w, e).role === 'mcv') has[e.owner] = true;
    for (const p of w.players) if (p.alive && !has[p.id]) { p.alive = false; for (const e of w.ents) if (e.owner === p.id) e.hp = 0; }
    const teams = new Set(w.players.filter(p => p.alive).map(p => p.team)); if (teams.size <= 1) w.winner = teams.size ? [...teams][0] : -2;
  }
}

function harvest(w: World, e: Ent, speed: number): void {
  const p = w.players[e.owner], o = e.order as { k: 'harvest'; back?: boolean }, i = Math.floor(e.y) * w.w + Math.floor(e.x);
  if (!o.back && e.cargo < HARVEST_LOAD) {
    if (w.ore[i] > 0 && !e.path) { const take = Math.min(4, w.ore[i], HARVEST_LOAD - e.cargo); w.ore[i] -= take; e.cargo += take; if (w.ore[i] === 0) { w.field.object[i] = O.NONE; } return; }
    if (!e.path) { if ((w.tick + e.id) % 10) return; let best = -1, bd = Infinity; for (const t of w.oreTiles) { if (!w.ore[t]) continue; const d = Math.hypot(t % w.w + 0.5 - e.x, Math.floor(t / w.w) + 0.5 - e.y); if (d < bd) { bd = d; best = t; } } if (best < 0) { if (e.cargo > 0) o.back = true; return; } e.charge = best; }
    const t = e.charge; if (!e.path && w.ore[t] === 0) return;
    walk(w, e, t % w.w, Math.floor(t / w.w), 1, 1, 0, speed); return;
  }
  o.back = true; let home: Ent | null = null, bd = Infinity;
  for (const r of w.ents) if (r.b && r.owner === e.owner && r.type === 'refinery' && r.built >= 1 && r.hp > 0) { const d = dist2(r, e.x, e.y); if (d < bd) { bd = d; home = r; } }
  if (!home) return;
  if (bd <= 1.6) { p.credits += e.cargo; p.stats.mined += e.cargo; e.cargo = 0; o.back = false; e.path = null; return; }
  walk(w, e, home.x, home.y, 4, 3, 1, speed);
}

/** A fingerprint of the whole battle, for checking two runs went the same way. */
export function hashWorld(w: World): number {
  let h = 2166136261 >>> 0; const mix = (n: number) => { h = Math.imul(h ^ (n | 0), 16777619) >>> 0; };
  mix(w.tick); mix(w.seed); for (const p of w.players) mix(p.credits); for (const e of w.ents) { mix(e.id); mix(e.owner); mix(Math.round(e.x * 1000)); mix(Math.round(e.y * 1000)); mix(Math.round(e.hp * 100)); }
  return h;
}

import { FACTIONS, type Faction } from './data';
import { BUILD_REACH, BUILDINGS, CART_LOAD, CART_LOAD_TICKS, MAX_LEVEL, POP_MAX, TAX_EVERY, UNITS, levelHp, upgradeCost, upgradeTime, type BuildingType, type Difficulty, type UnitType } from './data';
import { BRIDGE, GRASS, MINE_GOLD, WATER, pickStarts, type GameMap } from './map';
import { botThink, newBot, type BotState } from './ai';

/**
 * The battle itself: a world that moves forward one tick at a time from the commands it is given.
 * Nothing here reads the clock, the screen or Math.random, so the same commands always give the
 * same battle: that is what lets a replay, a bot, or another player's machine stay in step.
 */
export const UNIT = 0, BUILDING = 1, MINE = 2, SPAN = 3, RUIN = 4;
/** Ticks of cart work to put a fallen bridge back. */
export const REBUILD_TICKS = 260;
export type Order =
  | { k: 'idle' } | { k: 'move'; x: number; y: number; /** Keep to the pace of the slowest in the group. */ pace?: number } | { k: 'amove'; x: number; y: number; pace?: number }
  | { k: 'hold' } | { k: 'patrol'; ax: number; ay: number; bx: number; by: number; leg: number }
  | { k: 'attack'; target: number; /** Picked a fight on its own: goes back to this afterwards. */ then?: Order }
  | { k: 'repair'; target: number }
  | { k: 'gather'; res: 'gold' | 'wood'; /** Mine id, or tile index for wood. */ at: number; phase: 'go' | 'load' | 'back' };

export interface Ent {
  id: number; owner: number; kind: number; type: string; x: number; y: number; w: number; h: number; hp: number; maxHp: number;
  order: Order; path: number[]; pi: number; needPath: boolean; repathAt: number; cd: number; dir: number; moving: boolean;
  /** Cart: what it carries. */ load: number; loadKind: 'gold' | 'wood'; work: number;
  /** Building: ticks of construction left; what it is training; where new units go. */ build: number; queue: Array<{ type: UnitType; left: number }>; rally: { x: number; y: number } | null;
  /** Mine: gold left. */ amount: number; hitAt: number; /** Building: which of its looks the player chose. */ look: number; /** Building: its level, and ticks left on the upgrade under way. */ level: number; upgrade: number;
}
export interface Stats { unitsBuilt: number; unitsLost: number; unitsKilled: number; buildingsBuilt: number; buildingsLost: number; buildingsDestroyed: number; goldGathered: number; woodGathered: number }
export interface Player { id: number; name: string; team: number; colour: string; faction: Faction; gold: number; wood: number; alive: boolean; bot: Difficulty | null; ai: BotState | null; pop: number; popCap: number; /** Gold a minute from the townsfolk's taxes. */ taxPerMin: number; stats: Stats }
export type Command =
  | { p: number; k: 'move' | 'amove'; ids: number[]; x: number; y: number }
  | { p: number; k: 'attack'; ids: number[]; target: number }
  | { p: number; k: 'gather'; ids: number[]; res: 'gold' | 'wood'; at: number }
  | { p: number; k: 'repair'; ids: number[]; target: number }
  | { p: number; k: 'stop' | 'hold'; ids: number[] } | { p: number; k: 'patrol'; ids: number[]; x: number; y: number }
  | { p: number; k: 'build'; type: BuildingType; x: number; y: number; look?: number }
  | { p: number; k: 'train'; id: number; type: UnitType } | { p: number; k: 'cancel'; id: number }
  | { p: number; k: 'upgrade'; id: number }
  | { p: number; k: 'rally'; id: number; x: number; y: number } | { p: number; k: 'sell'; id: number } | { p: number; k: 'surrender' }
  /** Testing only: free resources, or everything under way finished at once. Never sent in a network game. */
  | { p: number; k: 'cheat'; what: 'gold' | 'wood' | 'finish' | 'army' };
export type Event = { k: 'shot'; x0: number; y0: number; x1: number; y1: number; big: boolean } | { k: 'die'; x: number; y: number; building: boolean; owner: number; type: string; dir: number; w: number } | { k: 'built'; owner: number; type: string } | { k: 'hit'; x: number; y: number } | { k: 'attacked'; owner: number; x: number; y: number };

export interface World {
  tick: number; seed: number; map: GameMap; w: number; h: number; tiles: Uint8Array; wood: Uint16Array; /** 1 where nothing can walk. */ blocked: Uint8Array;
  ents: Ent[]; byId: Map<number, Ent>; nextId: number; players: Player[]; /** Winning team once the battle is decided (0 while it runs). */ winner: number; events: Event[];
  cells: Int32Array[]; cellN: number; pathQueue: number[];
}
export interface Slot { name: string; team: number; colour: string; bot: Difficulty | null; faction?: Faction }
export interface Setup { map: GameMap; seed: number; slots: Slot[]; startGold: number; startWood: number }

const CELL = 4;
const emptyStats = (): Stats => ({ unitsBuilt: 0, unitsLost: 0, unitsKilled: 0, buildingsBuilt: 0, buildingsLost: 0, buildingsDestroyed: 0, goldGathered: 0, woodGathered: 0 });
export const rand = (w: World): number => { let t = (w.seed += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const isUnit = (e: Ent) => e.kind === UNIT, isBuilding = (e: Ent) => e.kind === BUILDING;
export const hostile = (w: World, a: number, b: number): boolean => a !== b && (a === 0 || b === 0 || w.players[a].team !== w.players[b].team);
/** Centre of anything. */
export const cx = (e: Ent) => (e.kind === UNIT ? e.x : e.x + e.w / 2), cy = (e: Ent) => (e.kind === UNIT ? e.y : e.y + e.h / 2);
/** Distance from a point to the nearest edge of an entity (0 inside it). */
export const gap = (e: Ent, x: number, y: number): number => (e.kind === UNIT ? Math.hypot(e.x - x, e.y - y) : Math.hypot(Math.max(e.x - x, 0, x - (e.x + e.w)), Math.max(e.y - y, 0, y - (e.y + e.h))));

function spawn(w: World, owner: number, kind: number, type: string, x: number, y: number, bw = 0, bh = 0, hp = 1): Ent {
  const e: Ent = { id: w.nextId++, owner, kind, type, x, y, w: bw, h: bh, hp, maxHp: hp, order: { k: 'idle' }, path: [], pi: 0, needPath: false, repathAt: 0, cd: 0, dir: 0, moving: false, load: 0, loadKind: 'gold', work: 0, build: 0, queue: [], rally: null, amount: 0, hitAt: -999, look: 0, level: 1, upgrade: 0 };
  w.ents.push(e); w.byId.set(e.id, e);
  return e;
}
const block = (w: World, e: Ent, v: number) => { for (let x = e.x; x < e.x + e.w; x++) for (let y = e.y; y < e.y + e.h; y++) w.blocked[x * w.h + y] = v; };
export function addUnit(w: World, owner: number, type: UnitType, x: number, y: number): Ent { return spawn(w, owner, UNIT, type, x, y, 0, 0, Math.round(UNITS[type].hp * (owner && type !== 'cart' ? FACTIONS[w.players[owner].faction].unitHp : 1))); }
export function addBuilding(w: World, owner: number, type: BuildingType, x: number, y: number, done: boolean, look = 0): Ent {
  const d = BUILDINGS[type], e = spawn(w, owner, BUILDING, type, x, y, d.size[0], d.size[1], Math.round(d.hp * (owner ? FACTIONS[w.players[owner].faction].buildingHp : 1)));
  e.look = Math.max(0, Math.min((d.looks?.length ?? 1) - 1, look | 0));
  if (!done) { e.build = d.time; e.hp = Math.ceil(e.maxHp * 0.1); }
  block(w, e, type === 'gate' ? 2 + w.players[owner].team : 1); // a gate is open to its own team only
  return e;
}

export function createWorld(setup: Setup): World {
  const { map } = setup, n = map.w * map.h, cellN = Math.ceil(map.w / CELL);
  const w: World = { tick: 0, seed: setup.seed | 0, map, w: map.w, h: map.h, tiles: map.tiles.slice(), wood: map.wood.slice(), blocked: new Uint8Array(n), ents: [], byId: new Map(), nextId: 1,
    players: [{ id: 0, name: 'Lính lạc', team: 0, colour: '#86767a', faction: 'trieu_dinh', gold: 0, wood: 0, alive: true, bot: null, ai: null, pop: 0, popCap: 0, taxPerMin: 0, stats: emptyStats() }], winner: 0, events: [], cells: Array.from({ length: cellN * cellN }, () => new Int32Array(0)), cellN, pathQueue: [] };
  for (let i = 0; i < n; i++) w.blocked[i] = w.tiles[i] === GRASS || w.tiles[i] === BRIDGE || w.tiles[i] === 5 ? 0 : 1;
  for (const m of map.mines) { const e = spawn(w, 0, MINE, 'mine', m.x, m.y, 2, 2, 1); e.amount = MINE_GOLD; block(w, e, 1); }
  for (const b of map.bridges) spawn(w, 0, SPAN, 'bridge', b.x, b.y, b.w, b.h, 700);
  for (const s of map.strays) for (let i = 0; i < s.count; i++) addUnit(w, 0, s.type, s.x + (i % 3) * 0.8, s.y + Math.floor(i / 3) * 0.8);
  const places = pickStarts(map, setup.slots.length);
  setup.slots.forEach((slot, i) => {
    const id = i + 1, at = map.starts[places[i]];
    w.players.push({ id, name: slot.name, team: slot.team, colour: slot.colour, faction: slot.faction ?? 'trieu_dinh', gold: setup.startGold, wood: setup.startWood, alive: true, bot: slot.bot, ai: slot.bot ? newBot() : null, pop: 0, popCap: 0, taxPerMin: 0, stats: emptyStats() });
    addBuilding(w, id, 'hall', at.x - 2, at.y - 2, true);
    // Carts set to work at once: three to the nearest mine, one to the nearest wood.
    for (let k = 0; k < 4; k++) {
      const cart = addUnit(w, id, 'cart', at.x - 2.6 + k * 1.4, at.y + 5.6), m = nearestMine(w, at.x, at.y), tree = nearestWood(w, at.x, at.y, 20);
      if (k === 3 && tree >= 0) setOrder(cart, { k: 'gather', res: 'wood', at: tree, phase: 'go' }); else if (m) setOrder(cart, { k: 'gather', res: 'gold', at: m.id, phase: 'go' });
    }
    // The guard forms up on the forecourt, clear of the hall's eaves.
    for (let k = 0; k < 4; k++) addUnit(w, id, 'militia', at.x - 1.4 + k * 0.95, at.y + 7.2);
  });
  return w;
}

// ----- Finding a way -----
let stamp = new Uint32Array(0), gCost = new Float32Array(0), from = new Int32Array(0), heap = new Int32Array(0), fCost = new Float32Array(0), mark = 0;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** A* over the tiles to a goal rectangle (stops beside it when the goal itself is solid). Returns tile centres, or as near as it got. */
/** May this team walk on a tile holding this value? (0 open ground, 1 solid, 2 + team a gate of that team.) */
export const open = (v: number, team: number): boolean => v === 0 || v === 2 + team;
export function findPath(w: World, sx: number, sy: number, gx: number, gy: number, gw = 1, gh = 1, limit = 5000, team = -1): number[] {
  const W = w.w, H = w.h, n = W * H, gateOf = 2 + team, shut = (i: number) => { const v = w.blocked[i]; return v !== 0 && v !== gateOf; };
  if (stamp.length < n) { stamp = new Uint32Array(n); gCost = new Float32Array(n); from = new Int32Array(n); heap = new Int32Array(n); fCost = new Float32Array(n); }
  mark++;
  const startX = Math.max(0, Math.min(W - 1, Math.floor(sx))), startY = Math.max(0, Math.min(H - 1, Math.floor(sy))), start = startX * H + startY;
  const hOf = (x: number, y: number) => { const dx = Math.max(gx - x, 0, x - (gx + gw - 1)), dy = Math.max(gy - y, 0, y - (gy + gh - 1)); return Math.max(dx, dy) + Math.min(dx, dy) * 0.414; };
  let size = 0, best = start, bestH = hOf(startX, startY), found = -1, spent = 0;
  const push = (i: number) => { let k = size++; heap[k] = i; while (k > 0) { const p = (k - 1) >> 1; if (fCost[heap[p]] <= fCost[i]) break; heap[k] = heap[p]; k = p; } heap[k] = i; };
  const pop = () => { const top = heap[0], last = heap[--size]; let k = 0; for (;;) { let c = k * 2 + 1; if (c >= size) break; if (c + 1 < size && fCost[heap[c + 1]] < fCost[heap[c]]) c++; if (fCost[heap[c]] >= fCost[last]) break; heap[k] = heap[c]; k = c; } heap[k] = last; return top; };
  stamp[start] = mark; gCost[start] = 0; fCost[start] = bestH; from[start] = -1; push(start);
  while (size && spent++ < limit) {
    const cur = pop(), x = Math.floor(cur / H), y = cur % H, hh = hOf(x, y);
    if (hh < bestH) { bestH = hh; best = cur; }
    if (hh <= (w.blocked[Math.min(W - 1, gx) * H + Math.min(H - 1, gy)] || gw > 1 || gh > 1 ? 1 : 0) && !shut(cur)) { found = cur; break; }
    for (let d = 0; d < 8; d++) {
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const k = nx * H + ny;
      if (shut(k)) continue;
      if (d > 3 && (shut(nx * H + y) || shut(x * H + ny))) continue;
      const g = gCost[cur] + (d > 3 ? 1.414 : 1);
      if (stamp[k] === mark && gCost[k] <= g) continue;
      stamp[k] = mark; gCost[k] = g; from[k] = cur; fCost[k] = g + hOf(nx, ny) * 1.05; push(k);
    }
  }
  const out: number[] = [];
  for (let cur = found >= 0 ? found : best; cur !== start && cur >= 0; cur = from[cur]) out.push(Math.floor(cur / H) + 0.5, (cur % H) + 0.5);
  // Stored goal-first as [x, y, x, y…]; flip into walking order.
  const path: number[] = [];
  for (let i = out.length - 2; i >= 0; i -= 2) path.push(out[i], out[i + 1]);
  return path;
}

// ----- Rules shared with the bots and the screen -----
export const popOf = (w: World, p: number): number => w.players[p].pop;
export const has = (w: World, p: number, type: BuildingType): boolean => w.ents.some((e) => e.owner === p && e.kind === BUILDING && e.type === type && !e.build);
export const canAfford = (pl: Player, c: { gold: number; wood: number }): boolean => pl.gold >= c.gold && pl.wood >= c.wood;
/** Why a building cannot go here, or null if it can. */
export function buildBlocker(w: World, p: number, type: BuildingType, x: number, y: number): string | null {
  const d = BUILDINGS[type], pl = w.players[p];
  if (d.needs && !has(w, p, d.needs)) return `Cần ${BUILDINGS[d.needs].name.toLowerCase()} trước`;
  if (!canAfford(pl, d.cost)) return 'Không đủ tài nguyên';
  if (x < 1 || y < 1 || x + d.size[0] >= w.w - 1 || y + d.size[1] >= w.h - 1) return 'Ngoài bản đồ';
  for (let tx = x; tx < x + d.size[0]; tx++) for (let ty = y; ty < y + d.size[1]; ty++) if (w.blocked[tx * w.h + ty] || w.tiles[tx * w.h + ty] === BRIDGE) return 'Chỗ này vướng';
  const mx = x + d.size[0] / 2, my = y + d.size[1] / 2;
  let near = false;
  for (const e of w.ents) {
    if (e.kind === UNIT && gap(e, Math.max(x, Math.min(e.x, x + d.size[0])), Math.max(y, Math.min(e.y, y + d.size[1]))) < 0.01) return 'Có quân đang đứng';
    if (e.owner !== p) { if (e.kind === BUILDING && hostile(w, p, e.owner) && gap(e, mx, my) < 6) return 'Quá gần công trình địch'; continue; }
    if (e.kind === BUILDING ? gap(e, mx, my) <= BUILD_REACH + Math.max(d.size[0], d.size[1]) / 2 : type === 'hall' && Math.hypot(e.x - mx, e.y - my) <= BUILD_REACH) near = true;
  }
  return near ? null : type === 'hall' ? 'Phải gần công trình hoặc quân của bạn' : 'Phải gần công trình của bạn';
}
export function trainBlocker(w: World, p: number, type: UnitType): string | null {
  const d = UNITS[type], pl = w.players[p];
  if (d.faction && d.faction !== pl.faction) return `Chỉ ${FACTIONS[d.faction].name} mới có`;
  if (!has(w, p, d.from)) return `Cần ${BUILDINGS[d.from].name.toLowerCase()}`;
  if (d.needs && !has(w, p, d.needs)) return `Cần ${BUILDINGS[d.needs].name.toLowerCase()}`;
  if (!canAfford(pl, d.cost)) return 'Không đủ tài nguyên';
  return null;
}
/** Why a building cannot be upgraded right now, or null if it can. */
export function upgradeBlocker(w: World, b: Ent): string | null {
  if (b.kind !== BUILDING) return 'Không nâng cấp được';
  if (b.build) return 'Đang xây';
  if (b.upgrade) return 'Đang nâng cấp';
  if (b.level >= MAX_LEVEL) return 'Đã đạt cấp cao nhất';
  return canAfford(w.players[b.owner], upgradeCost(b.type as BuildingType, b.level)) ? null : 'Không đủ tài nguyên';
}
/** The building that would train this soonest. */
export function trainer(w: World, p: number, type: UnitType): Ent | null {
  let best: Ent | null = null;
  for (const e of w.ents) if (e.owner === p && e.kind === BUILDING && e.type === UNITS[type].from && !e.build && e.queue.length < 8 && (!best || e.queue.length < best.queue.length)) best = e;
  return best;
}
export const near = (w: World, x: number, y: number, r: number, out: Ent[] = []): Ent[] => {
  out.length = 0;
  const x0 = Math.max(0, Math.floor((x - r) / CELL)), x1 = Math.min(w.cellN - 1, Math.floor((x + r) / CELL)), y0 = Math.max(0, Math.floor((y - r) / CELL)), y1 = Math.min(w.cellN - 1, Math.floor((y + r) / CELL));
  for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { const cell = w.cells[a * w.cellN + b]; for (let i = 0; i < cell.length; i++) { const e = w.byId.get(cell[i]); if (e) out.push(e); } }
  return out;
};

// ----- One tick -----
const scratch: Ent[] = [];
function setOrder(e: Ent, order: Order): void { e.order = order; e.path = []; e.pi = 0; e.needPath = order.k !== 'idle'; e.work = 0; }
const mine = (w: World, c: { ids: number[]; p: number }): Ent[] => c.ids.map((id) => w.byId.get(id)).filter((e): e is Ent => !!e && e.owner === c.p && e.kind === UNIT);

export function apply(w: World, c: Command): void {
  const pl = w.players[c.p];
  if (!pl || !pl.alive || c.p === 0) return;
  switch (c.k) {
    case 'move': case 'amove': {
      // A group goes in ranks facing the way it is headed: shields and blades in front, horse behind them, bows and engines at the back.
      const rank = (e: Ent) => { const d = UNITS[e.type as UnitType]; return e.type === 'cart' ? 5 : d.splash || e.type === 'ram' ? 4 : d.ranged ? 3 : d.pop >= 2 && d.speed > 0.1 ? 2 : d.missileArmour ? 0 : 1; };
      const units = mine(w, c).sort((a, b) => rank(a) - rank(b) || a.id - b.id), n = units.length, cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.6)));
      let mx = 0, my = 0, pace = 9; for (const e of units) { mx += e.x / n; my += e.y / n; pace = Math.min(pace, UNITS[e.type as UnitType].speed); }
      const len = Math.hypot(c.x - mx, c.y - my) || 1, fx = (c.x - mx) / len, fy = (c.y - my) / len, rows = Math.ceil(n / cols);
      units.forEach((e, i) => {
        const col = (i % cols) - (Math.min(cols, n - Math.floor(i / cols) * cols) - 1) / 2, row = Math.floor(i / cols) - (rows - 1) / 2;
        let x = Math.max(0.5, Math.min(w.w - 0.5, c.x - fy * col * 0.85 - fx * row * 0.85)), y = Math.max(0.5, Math.min(w.h - 0.5, c.y + fx * col * 0.85 - fy * row * 0.85));
        if (w.blocked[Math.floor(x) * w.h + Math.floor(y)]) { x = c.x; y = c.y; }
        setOrder(e, { k: c.k === 'amove' && UNITS[e.type as UnitType].damage ? 'amove' : 'move', x, y, pace: n > 1 && len > 6 ? pace * 1.15 : undefined });
      });
      break;
    }
    case 'attack': { const t = w.byId.get(c.target); if (t) for (const e of mine(w, c)) if (UNITS[e.type as UnitType].damage) setOrder(e, { k: 'attack', target: t.id }); break; }
    case 'hold': for (const e of mine(w, c)) if (UNITS[e.type as UnitType].damage) setOrder(e, { k: 'hold' }); break;
    case 'patrol': for (const e of mine(w, c)) if (UNITS[e.type as UnitType].damage) setOrder(e, { k: 'patrol', ax: e.x, ay: e.y, bx: c.x, by: c.y, leg: 1 }); break;
    case 'repair': { const t = w.byId.get(c.target); if (t && (t.kind === RUIN || (t.kind === BUILDING && !hostile(w, c.p, t.owner)))) for (const e of mine(w, c)) if (e.type === 'cart') setOrder(e, { k: 'repair', target: t.id }); break; }
    case 'gather': for (const e of mine(w, c)) if (e.type === 'cart') setOrder(e, { k: 'gather', res: c.res, at: c.at, phase: e.load >= CART_LOAD && e.loadKind === c.res ? 'back' : 'go' }); break;
    case 'stop': for (const e of mine(w, c)) setOrder(e, { k: 'idle' }); break;
    case 'build': if (!buildBlocker(w, c.p, c.type, c.x, c.y)) { const d = BUILDINGS[c.type]; pl.gold -= d.cost.gold; pl.wood -= d.cost.wood; addBuilding(w, c.p, c.type, c.x, c.y, false, c.look); } break;
    case 'train': {
      const b = w.byId.get(c.id), d = UNITS[c.type];
      if (b && b.owner === c.p && b.kind === BUILDING && !b.build && b.type === d.from && b.queue.length < 8 && !trainBlocker(w, c.p, c.type)) { pl.gold -= d.cost.gold; pl.wood -= d.cost.wood; b.queue.push({ type: c.type, left: Math.round(d.time * FACTIONS[pl.faction].train) }); }
      break;
    }
    case 'cancel': { const b = w.byId.get(c.id), q = b && b.owner === c.p ? b.queue.pop() : undefined; if (q) { pl.gold += UNITS[q.type].cost.gold; pl.wood += UNITS[q.type].cost.wood; } break; }
    case 'upgrade': {
      const b = w.byId.get(c.id);
      if (b && b.owner === c.p && !upgradeBlocker(w, b)) { const cost = upgradeCost(b.type as BuildingType, b.level); pl.gold -= cost.gold; pl.wood -= cost.wood; b.upgrade = upgradeTime(b.type as BuildingType, b.level); }
      break;
    }
    case 'rally': { const b = w.byId.get(c.id); if (b && b.owner === c.p && b.kind === BUILDING) b.rally = { x: c.x, y: c.y }; break; }
    case 'sell': { const b = w.byId.get(c.id); if (b && b.owner === c.p && b.kind === BUILDING) { const d = BUILDINGS[b.type as BuildingType]; pl.gold += Math.floor(d.cost.gold * 0.5 * (b.hp / b.maxHp)); pl.wood += Math.floor(d.cost.wood * 0.5 * (b.hp / b.maxHp)); b.hp = 0; b.hitAt = -1; } break; }
    case 'surrender': for (const e of w.ents) if (e.owner === c.p && e.kind === BUILDING) e.hp = 0; break;
    case 'cheat':
      if (c.what === 'gold') pl.gold += 5000; else if (c.what === 'wood') pl.wood += 5000;
      else if (c.what === 'finish') { for (const e of w.ents) if (e.owner === c.p && e.kind === BUILDING) { if (e.build) { e.build = 1; e.hp = e.maxHp; } for (const q of e.queue) q.left = 0; } }
      else { const hall = w.ents.find((e) => e.owner === c.p && e.kind === BUILDING), own = (Object.keys(UNITS) as UnitType[]).filter((u) => UNITS[u].faction === pl.faction); if (hall) (['spearman', 'archer', ...own] as UnitType[]).forEach((type, i) => { for (let k = 0; k < 5; k++) addUnit(w, c.p, type, hall.x - 1 + k * 0.9, hall.y + hall.h + 2.5 + i * 0.9); }); }
      break;
  }
}

function hurt(w: World, by: Ent, target: Ent, base: number): void {
  if (target.hp <= 0) return;
  const d = by.kind === UNIT ? UNITS[by.type as UnitType] : null;
  let dmg = base;
  if (d) {
    if (target.kind !== UNIT) dmg *= d.vsBuilding ?? 0.5; else { dmg *= d.vsUnit ?? 1; if (target.type === 'cavalry') dmg *= d.vsCavalry ?? 1; }
  }
  if (target.kind === UNIT && (d?.ranged || by.kind === BUILDING)) dmg *= UNITS[target.type as UnitType].missileArmour ?? 1;
  target.hp -= dmg; target.hitAt = w.tick;
  if (target.owner && target.hp > 0 && w.tick % 40 === 0) w.events.push({ k: 'attacked', owner: target.owner, x: cx(target), y: cy(target) });
  if (target.hp <= 0 && by.owner && target.owner !== by.owner) { const s = w.players[by.owner].stats; if (target.kind === UNIT) s.unitsKilled++; else if (target.kind === BUILDING) s.buildingsDestroyed++; }
  // Whoever is struck while standing about strikes back.
  if (target.kind === UNIT && target.hp > 0 && target.order.k === 'idle' && UNITS[target.type as UnitType].damage && by.kind !== SPAN) setOrder(target, { k: 'attack', target: by.id, then: { k: 'idle' } });
}
function strike(w: World, e: Ent, target: Ent, damage: number, cooldown: number, ranged: boolean, splash = 0): void {
  e.cd = cooldown;
  const tx = cx(target), ty = cy(target);
  if (ranged) w.events.push({ k: 'shot', x0: cx(e), y0: cy(e), x1: tx, y1: ty, big: splash > 0 }); else w.events.push({ k: 'hit', x: tx, y: ty });
  if (splash) { for (const o of near(w, tx, ty, splash + 1, scratch).slice()) if (o !== target && o.kind !== MINE && o.kind !== SPAN && hostile(w, e.owner, o.owner) && gap(o, tx, ty) <= splash) hurt(w, e, o, damage * 0.5); }
  hurt(w, e, target, damage);
}
/** Nearest enemy worth attacking within reach of a point. Bridges and mines are never picked on their own. */
function acquire(w: World, e: Ent, r: number): Ent | null {
  let best: Ent | null = null, bestD = r;
  for (const o of near(w, cx(e), cy(e), r, scratch)) {
    if (o.kind > BUILDING || o.hp <= 0 || !hostile(w, e.owner, o.owner)) continue;
    const d = gap(o, cx(e), cy(e)) + (o.kind === BUILDING ? 1.5 : 0); // men before walls
    if (d < bestD) { bestD = d; best = o; }
  }
  return best;
}
/** Take a step along the path; true once there is nowhere further to go. */
function walk(w: World, e: Ent, speed: number): boolean {
  if (e.needPath) return false;
  if (e.pi >= e.path.length) { e.moving = false; return true; }
  const tx = e.path[e.pi], ty = e.path[e.pi + 1], dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
  if (!open(w.blocked[Math.floor(tx) * w.h + Math.floor(ty)], w.players[e.owner].team)) { e.needPath = true; return false; } // something was built in the way
  if (d <= speed) { e.x = tx; e.y = ty; e.pi += 2; } else { e.x += (dx / d) * speed; e.y += (dy / d) * speed; }
  if (d > 0.001) e.dir = (((1 - Math.round(Math.atan2(dy, dx) / (Math.PI / 4))) % 8) + 8) % 8;
  e.moving = true;
  return false;
}
function route(w: World, e: Ent, gx: number, gy: number, gw = 1, gh = 1): void {
  e.path = findPath(w, e.x, e.y, Math.floor(gx), Math.floor(gy), gw, gh, 5000, w.players[e.owner].team); e.pi = 0; e.needPath = false; e.repathAt = w.tick + 40;
  // The last step goes to the exact spot asked for, not the middle of its tile.
  if (gw === 1 && gh === 1 && !w.blocked[Math.floor(gx) * w.h + Math.floor(gy)] && (e.path.length ? Math.floor(e.path[e.path.length - 2]) === Math.floor(gx) && Math.floor(e.path[e.path.length - 1]) === Math.floor(gy) : Math.floor(e.x) === Math.floor(gx) && Math.floor(e.y) === Math.floor(gy))) { if (e.path.length) e.path.length -= 2; e.path.push(gx, gy); }
}
function nearestDepot(w: World, e: Ent): Ent | null {
  let best: Ent | null = null, bestD = 1e9;
  for (const o of w.ents) if (o.owner === e.owner && o.kind === BUILDING && !o.build && BUILDINGS[o.type as BuildingType].depot) { const d = gap(o, e.x, e.y); if (d < bestD) { bestD = d; best = o; } }
  return best;
}
/** The closest tree to a point that still has wood, searching outward. */
export function nearestWood(w: World, x: number, y: number, r = 14): number {
  let best = -1, bestD = 1e9;
  for (let tx = Math.max(0, Math.floor(x - r)); tx <= Math.min(w.w - 1, x + r); tx++) for (let ty = Math.max(0, Math.floor(y - r)); ty <= Math.min(w.h - 1, y + r); ty++) {
    const i = tx * w.h + ty; if (!w.wood[i]) continue;
    const d = Math.abs(tx + 0.5 - x) + Math.abs(ty + 0.5 - y) + (w.blocked[Math.max(0, tx - 1) * w.h + ty] && w.blocked[Math.min(w.w - 1, tx + 1) * w.h + ty] && w.blocked[tx * w.h + Math.max(0, ty - 1)] && w.blocked[tx * w.h + Math.min(w.h - 1, ty + 1)] ? 50 : 0);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}
export function nearestMine(w: World, x: number, y: number): Ent | null {
  let best: Ent | null = null, bestD = 1e9;
  for (const o of w.ents) if (o.kind === MINE && o.amount > 0) { const d = gap(o, x, y); if (d < bestD) { bestD = d; best = o; } }
  return best;
}

function tickCart(w: World, e: Ent, o: Extract<Order, { k: 'gather' }>): void {
  const pl = w.players[e.owner];
  if (o.phase === 'back') {
    const depot = nearestDepot(w, e);
    if (!depot) { e.moving = false; return; }
    if (gap(depot, e.x, e.y) <= 1.3) {
      const got = Math.round(e.load * (pl.bot && pl.ai ? pl.ai.income : 1));
      if (e.loadKind === 'gold') { pl.gold += got; pl.stats.goldGathered += got; } else { pl.wood += got; pl.stats.woodGathered += got; }
      e.load = 0; o.phase = 'go'; e.needPath = true; e.path = []; e.pi = 0; return;
    }
    if (e.needPath || (e.pi >= e.path.length)) { route(w, e, depot.x, depot.y, depot.w, depot.h); if (!e.path.length) return; }
    walk(w, e, UNITS.cart.speed * 0.85); return;
  }
  // Is there still something to take?
  let tx: number, ty: number, tw = 1, th = 1, left: number;
  if (o.res === 'gold') {
    let m = w.byId.get(o.at);
    if (!m || m.amount <= 0) { m = nearestMine(w, e.x, e.y) ?? undefined; if (!m || gap(m, e.x, e.y) > 30) { setOrder(e, { k: 'idle' }); return; } o.at = m.id; e.needPath = true; }
    tx = m.x; ty = m.y; tw = m.w; th = m.h; left = m.amount;
  } else {
    if (!w.wood[o.at]) { const next = nearestWood(w, e.x, e.y); if (next < 0) { setOrder(e, { k: 'idle' }); return; } o.at = next; e.needPath = true; }
    tx = Math.floor(o.at / w.h); ty = o.at % w.h; left = w.wood[o.at];
  }
  const d = Math.hypot(Math.max(tx - e.x, 0, e.x - (tx + tw)), Math.max(ty - e.y, 0, e.y - (ty + th)));
  if (d <= 1.25) {
    e.moving = false; o.phase = 'load';
    if (++e.work >= CART_LOAD_TICKS) {
      const take = Math.min(Math.round(CART_LOAD * FACTIONS[pl.faction].load), left); e.work = 0; e.load = take; e.loadKind = o.res;
      if (o.res === 'gold') w.byId.get(o.at)!.amount -= take;
      else { w.wood[o.at] -= take; if (!w.wood[o.at]) { w.tiles[o.at] = GRASS; w.blocked[o.at] = 0; } }
      o.phase = 'back'; e.needPath = true; e.path = []; e.pi = 0;
    }
    return;
  }
  o.phase = 'go';
  if (e.needPath || e.pi >= e.path.length) { route(w, e, tx, ty, tw, th); if (!e.path.length) { if (++e.work > 40) setOrder(e, { k: 'idle' }); return; } e.work = 0; }
  walk(w, e, UNITS.cart.speed);
}

function tickUnit(w: World, e: Ent): void {
  const d = UNITS[e.type as UnitType], o = e.order;
  if (e.cd > 0) e.cd--;
  switch (o.k) {
    case 'idle':
      e.moving = false;
      if (d.damage && (w.tick + e.id) % 8 === 0) { const t = acquire(w, e, d.sight); if (t) setOrder(e, { k: 'attack', target: t.id, then: { k: 'idle' } }); }
      else if (e.type === 'cart' && e.owner && e.load) setOrder(e, { k: 'gather', res: e.loadKind, at: -1, phase: 'back' });
      break;
    case 'move': case 'amove':
      if (o.k === 'amove' && (w.tick + e.id) % 8 === 0) { const t = acquire(w, e, d.sight); if (t) { setOrder(e, { k: 'attack', target: t.id, then: o }); break; } }
      if (e.needPath) { w.pathQueue.push(e.id); break; }
      if (walk(w, e, Math.min(d.speed, o.pace ?? 9))) setOrder(e, { k: 'idle' });
      break;
    case 'hold': { // stand fast: strike what comes within reach, never give chase
      e.moving = false;
      if (e.cd <= 0) { const t = acquire(w, e, d.range + 0.6); if (t && gap(t, e.x, e.y) <= d.range + 0.25) { const dx = cx(t) - e.x, dy = cy(t) - e.y; e.dir = (((1 - Math.round(Math.atan2(dy, dx) / (Math.PI / 4))) % 8) + 8) % 8; strike(w, e, t, d.damage, d.cooldown, !!d.ranged, d.splash); } }
      break;
    }
    case 'patrol': // back and forth between two points, fighting whatever turns up
      if ((w.tick + e.id) % 8 === 0) { const t = acquire(w, e, d.sight); if (t) { setOrder(e, { k: 'attack', target: t.id, then: o }); break; } }
      if (e.needPath) { w.pathQueue.push(e.id); break; }
      if (walk(w, e, d.speed)) { o.leg ^= 1; e.needPath = true; e.path = []; e.pi = 0; }
      break;
    case 'attack': {
      const t = w.byId.get(o.target);
      if (!t || t.hp <= 0 || t.kind === MINE || (o.then && t.kind === UNIT && gap(t, e.x, e.y) > d.sight * 1.6)) { setOrder(e, o.then ?? { k: 'idle' }); break; }
      const reach = gap(t, e.x, e.y);
      if (reach <= d.range + 0.25) {
        e.moving = false; e.path = []; e.pi = 0; e.needPath = false;
        const dx = cx(t) - e.x, dy = cy(t) - e.y; e.dir = (((1 - Math.round(Math.atan2(dy, dx) / (Math.PI / 4))) % 8) + 8) % 8;
        if (e.cd <= 0) strike(w, e, t, d.damage, d.cooldown, !!d.ranged, d.splash);
      } else {
        if (e.needPath || e.pi >= e.path.length || (t.kind === UNIT && w.tick >= e.repathAt)) { if (!e.needPath) e.needPath = true; w.pathQueue.push(e.id); }
        if (!e.needPath) walk(w, e, d.speed);
      }
      break;
    }
    case 'gather': tickCart(w, e, o); break;
    case 'repair': { // a cart beside a damaged building mends it, for a little gold
      const t = w.byId.get(o.target), pl = w.players[e.owner];
      if (t && t.kind === RUIN && t.hp > 0) { // a fallen bridge: carts on the bank put it back, plank by plank, for wood
        if (gap(t, e.x, e.y) <= 1.6) {
          e.moving = false;
          if (pl.wood >= 1) { t.amount++; if (w.tick % 8 === 0) pl.wood -= 1; }
          if (t.amount >= REBUILD_TICKS) { for (let x = t.x; x < t.x + t.w; x++) for (let y = t.y; y < t.y + t.h; y++) { w.tiles[x * w.h + y] = BRIDGE; w.blocked[x * w.h + y] = 0; } spawn(w, 0, SPAN, 'bridge', t.x, t.y, t.w, t.h, 700); t.hp = 0; w.events.push({ k: 'built', owner: e.owner, type: 'bridge' }); }
        } else { if (e.needPath || e.pi >= e.path.length) { route(w, e, t.x, t.y, t.w, t.h); if (!e.path.length) { setOrder(e, { k: 'idle' }); break; } } walk(w, e, d.speed); }
        break;
      }
      if (!t || t.hp <= 0 || t.hp >= t.maxHp || t.build) { setOrder(e, { k: 'idle' }); break; }
      if (gap(t, e.x, e.y) <= 1.3) { e.moving = false; if (pl.gold >= 1) { t.hp = Math.min(t.maxHp, t.hp + 3); if (w.tick % 6 === 0) pl.gold -= 1; } }
      else { if (e.needPath || e.pi >= e.path.length) { route(w, e, t.x, t.y, t.w, t.h); if (!e.path.length) { setOrder(e, { k: 'idle' }); break; } } walk(w, e, d.speed); }
      break;
    }
  }
}
function spawnPoint(w: World, b: Ent): { x: number; y: number } | null {
  // The free tile nearest the door, which is in the middle of the front (the side towards larger y).
  const doorX = b.x + b.w / 2, doorY = b.y + b.h + 0.5;
  let best: { x: number; y: number } | null = null, bestD = 1e9;
  for (let x = b.x - 3; x < b.x + b.w + 3; x++) for (let y = b.y - 3; y < b.y + b.h + 3; y++) {
    if (x < 0 || y < 0 || x >= w.w || y >= w.h || w.blocked[x * w.h + y]) continue;
    const d = Math.abs(x + 0.5 - doorX) + Math.abs(y + 0.5 - doorY) + (y < b.y + b.h && x < b.x + b.w ? 6 : 0); // not round the back
    if (d < bestD) { bestD = d; best = { x: x + 0.5, y: y + 0.5 }; }
  }
  return best;
}
function tickBuilding(w: World, e: Ent): void {
  const d = BUILDINGS[e.type as BuildingType], pl = w.players[e.owner];
  if (e.build > 0) { e.build--; e.hp = Math.min(e.maxHp, e.hp + (e.maxHp * 0.9) / d.time); if (!e.build) { pl.stats.buildingsBuilt++; w.events.push({ k: 'built', owner: e.owner, type: e.type }); } return; }
  if (e.cd > 0) e.cd--;
  if (e.upgrade > 0 && --e.upgrade === 0) { e.level++; const hp = Math.round(levelHp(e.type as BuildingType, e.level) * FACTIONS[pl.faction].buildingHp); e.hp += hp - e.maxHp; e.maxHp = hp; w.events.push({ k: 'built', owner: e.owner, type: e.type }); }
  if (d.attack && e.cd <= 0 && (w.tick + e.id) % 4 === 0) { const t = acquire(w, e, d.attack.range); if (t && t.kind === UNIT) strike(w, e, t, d.attack.damage * (1 + 0.3 * (e.level - 1)), d.attack.cooldown, true); }
  const q = e.queue[0];
  if (!q) return;
  // A higher level trains faster: an extra tick of work every fourth tick at level 2, every second at level 3.
  if (q.left > 0) { if (pl.pop + UNITS[q.type].pop <= pl.popCap || q.left > 1) { q.left--; if (e.level > 1 && q.left > 1 && w.tick % (e.level === 2 ? 4 : 2) === 0) q.left--; } return; }
  const at = spawnPoint(w, e);
  if (!at) return;
  const u = addUnit(w, e.owner, q.type, at.x, at.y); e.queue.shift(); pl.stats.unitsBuilt++; pl.pop += UNITS[q.type].pop;
  w.events.push({ k: 'built', owner: e.owner, type: q.type });
  if (q.type === 'cart' && !e.rally) { const m = nearestMine(w, u.x, u.y); if (m && gap(m, u.x, u.y) < 24) setOrder(u, { k: 'gather', res: 'gold', at: m.id, phase: 'go' }); }
  else if (e.rally) setOrder(u, { k: 'move', x: e.rally.x, y: e.rally.y });
}

export function step(w: World, commands: Command[]): void {
  w.events.length = 0;
  for (const c of commands) apply(w, c);
  if (w.winner) { w.tick++; return; }
  for (const pl of w.players) if (pl.ai && pl.alive && (w.tick + pl.id * 7) % pl.ai.think === 0) for (const c of botThink(w, pl)) apply(w, c);
  // Who is where, for the neighbourhood searches
  const buckets: number[][] = w.cells.map(() => []);
  const tax = w.players.map(() => 0);
  for (const pl of w.players) { pl.pop = 0; pl.popCap = 0; }
  for (const e of w.ents) {
    if (e.kind === UNIT) { buckets[Math.min(w.cellN - 1, Math.floor(e.x / CELL)) * w.cellN + Math.min(w.cellN - 1, Math.floor(e.y / CELL))].push(e.id); w.players[e.owner].pop += UNITS[e.type as UnitType].pop; }
    else { for (let a = Math.floor(e.x / CELL); a <= Math.floor((e.x + e.w - 0.01) / CELL); a++) for (let b = Math.floor(e.y / CELL); b <= Math.floor((e.y + e.h - 0.01) / CELL); b++) buckets[a * w.cellN + b].push(e.id); if (e.kind === BUILDING && !e.build) { const d = BUILDINGS[e.type as BuildingType]; const f = FACTIONS[w.players[e.owner].faction]; w.players[e.owner].popCap += (d.pop ?? 0) + (e.type === 'house' ? 5 * (e.level - 1) + f.housePop : 0); tax[e.owner] += (d.tax ?? 0) * (1 + 0.5 * (e.level - 1)) * f.tax; } }
  }
  // The townsfolk work and pay their taxes whether or not the carts are running.
  for (const pl of w.players) { pl.popCap = Math.min(POP_MAX, pl.popCap); pl.taxPerMin = (tax[pl.id] * 1200) / TAX_EVERY; if (pl.id && pl.alive && w.tick % TAX_EVERY === 0) { pl.gold += Math.round(tax[pl.id]); pl.stats.goldGathered += Math.round(tax[pl.id]); } }
  buckets.forEach((b, i) => { w.cells[i] = Int32Array.from(b); });
  w.pathQueue.length = 0;
  for (let i = 0, n = w.ents.length; i < n; i++) { const e = w.ents[i]; if (e.hp <= 0) continue; if (e.kind === UNIT) tickUnit(w, e); else if (e.kind === BUILDING) tickBuilding(w, e); }
  // A share of the route requests each tick, so a big army setting off does not stall the game.
  let budget = 40;
  for (const id of w.pathQueue) {
    if (budget-- <= 0) break;
    const e = w.byId.get(id); if (!e || !e.needPath) continue;
    const o = e.order;
    if (o.k === 'move' || o.k === 'amove') route(w, e, o.x, o.y);
    else if (o.k === 'patrol') route(w, e, o.leg ? o.bx : o.ax, o.leg ? o.by : o.ay);
    else if (o.k === 'attack') { const t = w.byId.get(o.target); if (t) route(w, e, t.kind === UNIT ? t.x : t.x, t.kind === UNIT ? t.y : t.y, Math.max(1, t.w), Math.max(1, t.h)); }
    if (!e.path.length && (o.k === 'move' || o.k === 'amove')) setOrder(e, { k: 'idle' });
  }
  // Men standing on the same spot ease apart.
  for (const e of w.ents) {
    if (e.kind !== UNIT || e.moving) continue;
    for (const o of near(w, e.x, e.y, 0.6, scratch)) {
      if (o.kind !== UNIT || o.id >= e.id) continue;
      const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy);
      if (d >= 0.55) continue;
      const push = (0.55 - d) * 0.5, ux = d > 0.001 ? dx / d : ((e.id * 7) % 3) - 1, uy = d > 0.001 ? dy / d : ((e.id * 5) % 3) - 1, nx = e.x + ux * push, ny = e.y + uy * push;
      if (nx > 0 && ny > 0 && nx < w.w && ny < w.h && open(w.blocked[Math.floor(nx) * w.h + Math.floor(ny)], w.players[e.owner].team)) { e.x = nx; e.y = ny; }
    }
  }
  // The dead
  let died = false;
  for (const e of w.ents) {
    if (e.hp > 0 && !(e.kind === MINE && e.amount <= 0)) continue;
    died = true; w.byId.delete(e.id);
    if (e.kind === MINE) { block(w, e, 0); continue; }
    w.events.push({ k: 'die', x: cx(e), y: cy(e), building: e.kind !== UNIT, owner: e.owner, type: e.type, dir: e.dir, w: Math.max(e.w, e.h) });
    if (e.kind === BUILDING) { block(w, e, 0); w.players[e.owner].stats.buildingsLost++; for (const q of e.queue) { /* lost with the building */ void q; } }
    else if (e.kind === UNIT) { if (e.owner) w.players[e.owner].stats.unitsLost++; }
    else if (e.kind === SPAN) { // the bridge goes into the river, and so does anyone on it; its piles stay, to build on again
      spawn(w, 0, RUIN, 'ruin', e.x, e.y, e.w, e.h, 1);
      for (let x = e.x; x < e.x + e.w; x++) for (let y = e.y; y < e.y + e.h; y++) { w.tiles[x * w.h + y] = WATER; w.blocked[x * w.h + y] = 1; }
      for (const u of w.ents) if (u.kind === UNIT && u.x >= e.x && u.x < e.x + e.w && u.y >= e.y && u.y < e.y + e.h) u.hp = 0;
    }
  }
  if (died) w.ents = w.ents.filter((e) => w.byId.has(e.id));
  // A side with no buildings left is out; the last team standing wins.
  if (w.tick % 20 === 0) {
    const standing = new Set<number>();
    for (const e of w.ents) if (e.kind === BUILDING && e.owner) standing.add(e.owner);
    for (const pl of w.players) if (pl.id && pl.alive && !standing.has(pl.id)) { pl.alive = false; for (const e of w.ents) if (e.owner === pl.id) e.hp = 0; }
    const teams = new Set(w.players.filter((p) => p.id && p.alive).map((p) => p.team));
    if (teams.size <= 1) w.winner = teams.size ? [...teams][0] : -1;
  }
  w.tick++;
}

/** A fingerprint of the whole battle, to check two machines are still seeing the same thing. */
export function hashWorld(w: World): string {
  let h = 2166136261 ^ w.tick;
  const mix = (v: number) => { h ^= v | 0; h = Math.imul(h, 16777619); };
  for (const e of w.ents) { mix(e.id); mix(Math.round(e.x * 1000)); mix(Math.round(e.y * 1000)); mix(Math.round(e.hp * 100)); mix(e.level); }
  for (const p of w.players) { mix(p.gold); mix(p.wood); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

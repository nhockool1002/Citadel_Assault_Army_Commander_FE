// The modern battle itself. The world only ever changes through step() and the commands given to it, with its own
// random numbers, so the same commands always give the same battle (needed later for saved games and online play).
import { DRILL_TICKS, PADS, RANK_DAMAGE, RANK_MEND, REPAIR_SHARE, repairBase, STARS, drillFee, rankOf, BUILDINGS, BUILD_REACH, HARVEST_LOAD, NUKE_CHARGE, NUKE_DAMAGE, NUKE_FLIGHT, NUKE_RADIUS, ORE_PER_TILE, TPS, VERSUS, edge, supportOf, unitsOf, type BotLevel, type BuildingDef, type BuildingId, type Support, type UnitDef, type Weapon } from './data';
import { G, O, grow, type Battlefield, type MapSpec } from './maps';

export type Order =
  | { k: 'idle' } | { k: 'move'; x: number; y: number; attack?: boolean } | { k: 'attack'; id: number } | { k: 'harvest'; back?: boolean } | { k: 'rearm' } | { k: 'board'; id: number } | { k: 'raze'; x: number; y: number; cx?: number; cy?: number; kind?: number } | { k: 'enrol'; id: number } | { k: 'drill'; until: number } | { k: 'crash'; id: number };
export interface Ent {
  /** Dazed until this tick: cannot move or shoot. */
  stun?: number;
  /** A building being repaired: mends while the money lasts. */
  fix?: boolean;
  id: number; owner: number; b: boolean; type: string; x: number; y: number; hp: number; max: number; dir: number;
  order: Order; path: number[] | null; repath: number; wait: number; target: number; cool: number; kills: number; cargo: number;
  /** Buildings: 0..1 while going up, then 1. */ built: number; queue: { type: string; left: number; total: number }[]; rally: { x: number; y: number } | null; charge: number; hitAt: number; fly: boolean;
  ammo: number; hidden: boolean; buff: boolean; inside: boolean; riders: Ent[]; home: number; shotAt: number; /** Aircraft: sitting on its pad, and which pad. */ landed: boolean; slot: number;
}
export interface Player {
  id: number; team: number; country: string; colour: string; credits: number; made: number; used: number; alive: boolean; bot: BotLevel | null;
  units: Record<string, UnitDef>; has: Partial<Record<BuildingId, number>>; stats: { built: number; trained: number; killed: number; lost: number; mined: number }; ai?: unknown; support: Support | null; supportAt: number; /** Test aids: extra power, and no cap on how many of anything. */ bonus: number; free: boolean;
}
export type Command =
  | { k: 'move'; ids: number[]; x: number; y: number; attack?: boolean } | { k: 'attack'; ids: number[]; target: number } | { k: 'stop'; ids: number[] }
  | { k: 'deploy'; id: number } | { k: 'build'; type: BuildingId; x: number; y: number } | { k: 'train'; at: number; type: string } | { k: 'cancel'; at: number }
  | { k: 'sell'; id: number } | { k: 'repair'; id: number } | { k: 'rally'; at: number; x: number; y: number } | { k: 'harvest'; ids: number[] } | { k: 'nuke'; at: number; x: number; y: number }
  | { k: 'enrol'; ids: number[]; at: number } | { k: 'raze'; ids: number[]; x: number; y: number } | { k: 'pack'; id: number } | { k: 'launch'; id: number; x: number; y: number } | { k: 'support'; x: number; y: number } | { k: 'drop'; ids: number[]; x: number; y: number }
  | { k: 'load'; ids: number[]; into: number } | { k: 'unload'; id: number } | { k: 'bridge'; id: number } | { k: 'cheat'; what: 'credits' | 'finish' | 'reveal' | 'power' | 'nolimit' };
export type Event =
  | { k: 'shot'; x: number; y: number; tx: number; ty: number; w: string; air: boolean; /** A missile seen in flight: how many ticks until it lands, whether it is a big one, whether it left from the air, whether it is a bomb. */ flight?: number; big?: boolean; high?: boolean; bomb?: boolean; /** The target is in the air; the height the shot leaves from, when it is a tower's. */ up?: boolean; h?: number } | { k: 'boom'; x: number; y: number; r: number } | { k: 'die'; x: number; y: number; b: boolean; owner: number; /** How many tiles across the thing was. */ s: number }
  | { k: 'built'; owner: number; type: string } | { k: 'ready'; owner: number; type: string } | { k: 'attacked'; owner: number; x: number; y: number } | { k: 'nuke'; x: number; y: number; owner: number } | { k: 'siren'; owner: number }
  | { k: 'promoted'; x: number; y: number; owner: number } | { k: 'razed'; x: number; y: number } | { k: 'intercept'; x: number; y: number } | { k: 'terrain' } | { k: 'incoming'; x: number; y: number; r: number; owner: number } | { k: 'drop'; x: number; y: number } | { k: 'crate'; owner: number };
export interface Setup { map: MapSpec; seed: number; nukes: boolean; credits: number; players: { country: string; colour: string; team: number; bot: BotLevel | null }[]; /** Which of the map's starting places each side takes; in order when left out. */ slots?: number[] }
export interface World {
  setup: Setup; field: Battlefield; w: number; h: number; tick: number; seed: number; ents: Ent[]; byId: Map<number, Ent>; next: number; players: Player[];
  /** 0 free, otherwise the id of the building standing on the tile. */ solid: Int32Array; ore: Uint16Array; oreTiles: number[];
  events: Event[]; strikes: Strike[]; /** Missiles on their way. */ shells: Shell[]; winner: number; paths: number; cells: Map<number, Ent[]>; reveal: boolean; /** Whether the map has enough water for ships. */ sea: boolean; /** Team + 1 of the gate on a tile. */ gate: Int8Array; /** Damage taken so far by the house, tree or rock on a tile. */ worn: Uint16Array;
}

export interface Shell { owner: number; by: number; target: number; x: number; y: number; at: number; wp: Weapon; amount: number; splash: number; catchable: number }
export interface Strike { owner: number; x: number; y: number; at: number; nuke: boolean; damage: number; radius: number; blasts: number; spread: number; troops?: boolean; open?: boolean }
export const rand = (w: World): number => { w.seed = (w.seed + 0x6d2b79f5) >>> 0; let t = w.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** A thing's rules are looked up by name once, when it is made, and kept on it where saving and copying do not see them: in a big battle the lookups by name alone were a quarter of the work. */
type Kept = { ud?: UnitDef; bd?: BuildingDef };
const keep = (e: Ent, ud: UnitDef | undefined, bd: BuildingDef | undefined): void => { Object.defineProperty(e, 'ud', { value: ud, writable: true, enumerable: false, configurable: true }); Object.defineProperty(e, 'bd', { value: bd, writable: true, enumerable: false, configurable: true }); };
export const defOf = (w: World, e: Ent): UnitDef => (e as Kept).ud ?? w.players[e.owner].units[e.type];
export const bdef = (e: Ent): BuildingDef => (e as Kept).bd ?? BUILDINGS[e.type as BuildingId];
export const lowPower = (p: Player): boolean => p.used > p.made;
export const enemies = (w: World, a: number, b: number): boolean => w.players[a].team !== w.players[b].team;

export function createWorld(setup: Setup): World {
  const field = grow(setup.map), { w, h } = setup.map, ore = new Uint16Array(w * h), oreTiles: number[] = [];
  for (let i = 0; i < w * h; i++) if (field.object[i] === O.ORE) { ore[i] = ORE_PER_TILE; oreTiles.push(i); }
  let wet = 0; for (let i = 0; i < w * h; i++) if (field.ground[i] === G.WATER) wet++;
  const sea = wet >= w * h * 0.05;
  const world: World = { setup, field, w, h, tick: 0, seed: setup.seed >>> 0, ents: [], byId: new Map(), next: 1, players: [], solid: new Int32Array(w * h), ore, oreTiles, events: [], strikes: [], shells: [], winner: -1, paths: 0, cells: new Map(), reveal: false, sea, gate: new Int8Array(w * h), worn: new Uint16Array(w * h) };
  setup.players.forEach((p, i) => {
    world.players.push({ id: i, team: p.team, country: p.country, colour: p.colour, credits: setup.credits, made: 0, used: 0, alive: true, bot: p.bot, units: Object.fromEntries(unitsOf(p.country, sea).map(u => [u.id, u])), has: {}, stats: { built: 0, trained: 0, killed: 0, lost: 0, mined: 0 }, support: supportOf(p.country, sea), supportAt: 60 * TPS, bonus: 0, free: false });
    const s = field.starts[setup.slots?.[i] ?? i]; addUnit(world, i, 'mcv', s.x + 0.5, s.y + 0.5);
    for (const [dx, dy] of [[-2, 2], [2, 2], [0, 3]]) addUnit(world, i, 'rifleman', s.x + dx + 0.5, s.y + dy + 0.5);
  });
  return world;
}
function blank(w: World, owner: number, type: string, x: number, y: number, hp: number): Ent {
  const e: Ent = { id: w.next++, owner, b: false, type, x, y, hp, max: hp, dir: 1, order: { k: 'idle' }, path: null, repath: 0, wait: 0, target: 0, cool: 0, kills: 0, cargo: 0, built: 1, queue: [], rally: null, charge: 0, hitAt: -99, fly: false, ammo: 0, hidden: false, buff: false, inside: false, riders: [], home: 0, shotAt: -99, landed: false, slot: 0 };
  w.ents.push(e); w.byId.set(e.id, e); return e;
}
export function addUnit(w: World, owner: number, type: string, x: number, y: number): Ent {
  const d = w.players[owner].units[type], e = blank(w, owner, type, x, y, d.hp); keep(e, d, undefined); e.fly = d.armour === 'air';
  if (d.role === 'harvester') e.order = { k: 'harvest' };
  e.ammo = d.ammo ?? 0; if (d.wing) e.charge = 30 * TPS; if (d.bridge || d.traits?.includes('paradrop')) e.charge = 60 * TPS;
  return e;
}
export function addBuilding(w: World, owner: number, type: BuildingId, x: number, y: number, done = false): Ent {
  const d = BUILDINGS[type], e = blank(w, owner, type, x, y, d.hp); keep(e, undefined, d); e.b = true; e.built = done || d.time === 0 ? 1 : 0; if (e.built < 1) e.hp = Math.max(1, Math.round(d.hp * 0.1));
  for (let ty = y; ty < y + d.h; ty++) for (let tx = x; tx < x + d.w; tx++) { w.solid[ty * w.w + tx] = e.id; if (type === 'gate') w.gate[ty * w.w + tx] = w.players[owner].team + 1; }
  return e;
}
export const centre = (e: Ent): { x: number; y: number } => e.b ? { x: e.x + bdef(e).w / 2, y: e.y + bdef(e).h / 2 } : { x: e.x, y: e.y };
/** How a unit gets about: 0 on land, 1 on water, 2 on both, 3 on land and through rocks. */
export const modeOf = (d: UnitDef): number => d.sea ? 1 : d.traits?.includes('swim') ? 2 : d.traits?.includes('mountain') ? 3 : 0;
export function walkable(w: World, x: number, y: number, mode = 0, team = -1): boolean {
  if (x < 0 || y < 0 || x >= w.w || y >= w.h) return false;
  const i = y * w.w + x, o = w.field.object[i], g = w.field.ground[i];
  if (w.solid[i] && !(w.gate[i] && w.gate[i] === team + 1)) return false;   // a building blocks everyone; a gate lets only its own side through
  if (mode === 1) return g === G.WATER;
  if (g === G.WATER) return mode === 2;
  return o === O.NONE || o === O.ORE || o === O.CRATE || (o === O.ROCK && mode === 3);
}
/** Seats a unit takes aboard: one for a soldier, two for a vehicle. */
export const seats = (d: UnitDef): number => d.armour === 'inf' ? 1 : 2;
export const loadOf = (w: World, e: Ent): number => e.riders.reduce((n, r) => n + seats(defOf(w, r)), 0);
/** How much battering the things standing on the land take before they are cleared away. Ore, oil and crates cannot be shot. */
export const TOUGH: Record<number, number> = { [O.HOUSE]: 260, [O.TREE]: 70, [O.ROCK]: 420 };
function batter(w: World, x: number, y: number, amount: number): void {
  if (x < 0 || y < 0 || x >= w.w || y >= w.h) return; const i = y * w.w + x, need = TOUGH[w.field.object[i]]; if (!need) return;
  if (w.worn[i] + amount >= need) { w.field.object[i] = O.NONE; w.worn[i] = 0; w.events.push({ k: 'razed', x: x + 0.5, y: y + 0.5 }); } else w.worn[i] += amount;
}
const batterRound = (w: World, x: number, y: number, r: number, amount: number): void => { for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) <= r) batter(w, tx, ty, amount); };
const besideTree = (w: World, e: Ent): boolean => { const i = Math.floor(e.y) * w.w + Math.floor(e.x), o = w.field.object; return o[i + 1] === O.TREE || o[i - 1] === O.TREE || o[i + w.w] === O.TREE || o[i - w.w] === O.TREE; };

// ---------------------------------------------------------------- building rules
export function countOf(w: World, owner: number, type: string): number { let n = 0; for (const e of w.ents) if (e.owner === owner && e.hp > 0) { if (e.type === type) n++; for (const q of e.queue) if (q.type === type) n++; } return n; }
/** Why this building may not be put here, or '' if it may. */
export function buildBlocker(w: World, owner: number, type: BuildingId, x: number, y: number, place = true): string {
  const d = BUILDINGS[type];
  const p = w.players[owner];
  if (type === 'hq') return 'Sở chỉ huy chỉ có bằng cách bung Xe nhà chính';
  if (type === 'silo' && !w.setup.nukes) return 'Trận này không bật vũ khí hạt nhân';
  if (type === 'silo' && !p.free && countOf(w, owner, 'silo')) return 'Mỗi nước chỉ có một bệ phóng';
  if (type === 'cloner' && !p.free && countOf(w, owner, 'cloner')) return 'Mỗi nước chỉ có một Nhà nhân đôi';
  if (!p.has.hq) return 'Cần Sở chỉ huy';
  for (const n of d.needs) if (!p.has[n]) return `Cần ${BUILDINGS[n].name}`;
  if (p.credits < d.cost) return 'Không đủ tiền';
  if (!place) return '';
  if (type === 'shipyard' && !w.sea) return 'Bản đồ này không có biển';
  for (let ty = y; ty < y + d.h; ty++) for (let tx = x; tx < x + d.w; tx++) { if (type === 'shipyard' ? !walkable(w, tx, ty, 1) : (!walkable(w, tx, ty) || w.field.object[ty * w.w + tx] === O.ORE)) return type === 'shipyard' ? 'Xưởng đóng tàu phải đặt trên mặt nước' : 'Chỗ này bị chắn'; }
  for (const e of w.ents) if (!e.b && !e.fly && e.x >= x && e.x < x + d.w && e.y >= y && e.y < y + d.h) return 'Có đơn vị đang đứng ở đây';
  for (const e of w.ents) {
    if (!e.b || e.owner !== owner || !bdef(e).extends) continue;
    const o = bdef(e), gapX = Math.max(e.x - (x + d.w), x - (e.x + o.w), 0), gapY = Math.max(e.y - (y + d.h), y - (e.y + o.h), 0);
    if (Math.max(gapX, gapY) <= (type === 'shipyard' ? 14 : BUILD_REACH)) return '';   // a shipyard may stand farther off, since the shore is rarely at the door
  }
  return 'Quá xa căn cứ: phải xây gần công trình của mình';
}
export function trainBlocker(w: World, owner: number, type: string): string {
  const p = w.players[owner], d = p.units[type];
  if (!d) return 'Không có đơn vị này';
  if (!p.has[d.from]) return `Cần ${BUILDINGS[d.from].name}`;
  if (d.needs && !p.has[d.needs]) return `Cần ${BUILDINGS[d.needs].name}`;
  if (d.limit && !p.free && countOf(w, owner, type) >= d.limit) return `Tối đa ${d.limit}`;
  if (d.from === 'airfield') { let n = 0; for (const e of w.ents) if (e.owner === owner && e.hp > 0) { if (!e.b && p.units[e.type]?.from === 'airfield' && !(e.home && !w.byId.get(e.home)?.b)) n++; for (const q of e.queue) if (p.units[q.type]?.from === 'airfield') n++; } if (n >= PADS * (p.has.airfield ?? 0)) return `Hết chỗ đỗ: mỗi sân bay chỉ chứa ${PADS} máy bay`; }
  if (p.credits < d.cost) return 'Không đủ tiền';
  return '';
}
function recount(w: World): void {
  for (const p of w.players) { p.made = p.bonus; p.used = 0; p.has = {}; }
  for (const e of w.ents) if (e.b && e.hp > 0 && e.built >= 1) {
    const p = w.players[e.owner], d = bdef(e); p.has[d.id] = (p.has[d.id] ?? 0) + 1;
    if (d.power > 0) p.made += Math.round(d.power * (0.5 + 0.5 * e.hp / e.max)); else p.used -= d.power;
  }
}

// ---------------------------------------------------------------- finding the way
// What the search knows of each tile is kept side by side, four numbers a tile, so that looking at a tile touches one place in memory and not five:
// [0] the search it was last touched by (times 16) with flags: 1 cost known, 2 finished, 4 asked whether it can be walked, 8 it can; [1] cost so far; [2] the tile it was reached from.
// Cost plus the guess of what is left is kept apart and small, since the heap reads it from all over.
let tiles = new Int32Array(0), reals = new Float32Array(0), score = new Float32Array(0), heap = new Int32Array(1024), mark = 0;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
/** How the last search went: tiles looked at, and whether it got within reach. */
export const lastPath = { seen: 0, reached: false };
/** A* over tiles to within `reach` of a rectangle. If the goal cannot be reached, the path leads to the nearest tile found. */
export function findPath(w: World, sx: number, sy: number, gx: number, gy: number, gw: number, gh: number, reach: number, mode = 0, team = -1): number[] {
  const W = w.w, H = w.h, n = W * H; if (tiles.length < n * 4 || mark >= 0x7ffffff) { const buf = new ArrayBuffer(Math.max(n * 16, tiles.length * 4)); tiles = new Int32Array(buf); reals = new Float32Array(buf); score = new Float32Array(buf.byteLength / 16); mark = 0; }
  mark++; let size = 0;
  const st = tiles, fl = reals, tag = mark << 4, solid = w.solid, gate = w.gate, object = w.field.object, ground = w.field.ground, side = team + 1;
  const gx1 = gx + gw - 1, gy1 = gy + gh - 1, gap = (x: number, y: number) => Math.max(gx - x, x - gx1, 0, gy - y, y - gy1);
  // The same answer as walkable(), asked once a tile in a search and remembered: each tile is asked about from every side
  const open = (i: number): number => { let v = st[i << 2]; if ((v & -16) !== tag) v = tag; if (!(v & 4)) { const g = ground[i], o = object[i]; v |= (solid[i] && !(gate[i] && gate[i] === side)) ? 4 : (mode === 1 ? g === G.WATER : g === G.WATER ? mode === 2 : (o === O.NONE || o === O.ORE || o === O.CRATE || (o === O.ROCK && mode === 3))) ? 12 : 4; st[i << 2] = v; } return v & 8; };
  const push = (i: number, k: number) => { if (size === heap.length) { const h = new Int32Array(size * 2); h.set(heap); heap = h; } score[i] = k; let c = size++; while (c > 0) { const p = (c - 1) >> 1; if (score[heap[p]] <= k) break; heap[c] = heap[p]; c = p; } heap[c] = i; };
  const pop = () => { const top = heap[0], last = heap[--size]; if (size) { let c = 0; const k = score[last]; for (;;) { let m = c * 2 + 1; if (m >= size) break; let km = score[heap[m]]; if (m + 1 < size) { const kn = score[heap[m + 1]]; if (kn < km) { m++; km = kn; } } if (km >= k) break; heap[c] = heap[m]; c = m; } heap[c] = last; } return top; };
  const start = sy * W + sx; st[start << 2] = (((st[start << 2] & -16) === tag) ? st[start << 2] : tag) | 1; fl[(start << 2) + 1] = 0; st[(start << 2) + 2] = -1; push(start, gap(sx, sy) * 1.01);
  let best = start, bestGap = gap(sx, sy), seen = 0; lastPath.reached = false;
  while (size && seen < 12000) {
    const i = pop(), i4 = i << 2; if (st[i4] & 2) continue; st[i4] |= 2; seen++;
    const x = i % W, y = (i - x) / W, d = gap(x, y);
    if (d < bestGap) { bestGap = d; best = i; }
    if (d <= reach) { best = i; lastPath.reached = true; break; }
    const ci = fl[i4 + 1];
    for (let k = 0; k < 8; k++) {
      const dx = DX[k], dy = DY[k], nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx, j4 = j << 2; let v = st[j4]; if ((v & -16) !== tag) v = tag; if (v & 2) continue;
      const c = ci + (k > 3 ? 1.414 : 1); if ((v & 1) && c >= fl[j4 + 1]) continue;
      if (!(v & 4)) { open(j); v = st[j4]; } if (!(v & 8)) continue;
      if (k > 3 && (!open(i + dx) || !open(i + dy * W))) continue;
      st[j4] = v | 1; fl[j4 + 1] = c; st[j4 + 2] = i; push(j, c + gap(nx, ny) * 1.01);
    }
  }
  lastPath.seen = seen;
  const out: number[] = []; for (let i = best; i !== start && i >= 0; i = st[(i << 2) + 2]) out.push(i);
  return out.reverse();
}
function nearFree(w: World, x: number, y: number, mode = 0, taken?: Set<number>): { x: number; y: number } {
  for (let r = 0; r < 16; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && walkable(w, x + dx, y + dy, mode) && !(taken && taken.has((y + dy) * w.w + x + dx))) return { x: x + dx, y: y + dy };
  return { x, y };
}

/** How far round the spot that was clicked a clearing order reaches, in tiles. */
export const CLEAR_REACH = 8;
/** The things of one kind standing round a spot, nearest first: one order clears the lot. */
function grove_(w: World, x: number, y: number, kind: number): number[] {
  const out: { i: number; d: number }[] = [];
  for (let yy = Math.max(0, y - CLEAR_REACH); yy <= Math.min(w.h - 1, y + CLEAR_REACH); yy++) for (let xx = Math.max(0, x - CLEAR_REACH); xx <= Math.min(w.w - 1, x + CLEAR_REACH); xx++) { const d = Math.hypot(xx - x, yy - y); if (d <= CLEAR_REACH && w.field.object[yy * w.w + xx] === kind) out.push({ i: yy * w.w + xx, d }); }
  out.sort((a, b) => a.d - b.d || a.i - b.i); return out.length ? out.map(o => o.i) : [y * w.w + x];
}
/** The next thing of that kind to clear: the one nearest the unit, within reach of the spot clicked. */
function nextOf(w: World, cx: number, cy: number, kind: number, ux: number, uy: number): number {
  let best = -1, bd = Infinity;
  for (let yy = Math.max(0, cy - CLEAR_REACH); yy <= Math.min(w.h - 1, cy + CLEAR_REACH); yy++) for (let xx = Math.max(0, cx - CLEAR_REACH); xx <= Math.min(w.w - 1, cx + CLEAR_REACH); xx++) { if (w.field.object[yy * w.w + xx] !== kind || Math.hypot(xx - cx, yy - cy) > CLEAR_REACH) continue; const d = Math.hypot(xx + 0.5 - ux, yy + 0.5 - uy); if (d < bd) { bd = d; best = yy * w.w + xx; } }
  return best;
}

// ---------------------------------------------------------------- commands
export function apply(w: World, owner: number, c: Command): void {
  const p = w.players[owner], mine = (id: number) => { const e = w.byId.get(id); return e && e.owner === owner && e.hp > 0 ? e : null; };
  switch (c.k) {
    case 'move': {
      const list = c.ids.map(mine).filter((e): e is Ent => !!e && !e.b), side = Math.ceil(Math.sqrt(list.length)), taken = new Set<number>();
      list.forEach((e, i) => { const ox = (i % side) - (side - 1) / 2, oy = Math.floor(i / side) - (side - 1) / 2, t = e.fly ? { x: Math.floor(c.x + ox * 1.5), y: Math.floor(c.y + oy * 1.5) } : nearFree(w, Math.floor(c.x + ox), Math.floor(c.y + oy), modeOf(defOf(w, e)), e.fly || defOf(w, e).armour === 'inf' ? undefined : taken); if (!e.fly && defOf(w, e).armour !== 'inf') taken.add(t.y * w.w + t.x); e.order = { k: 'move', x: t.x + 0.5, y: t.y + 0.5, attack: c.attack }; e.path = null; e.target = 0; });
      break;
    }
    case 'attack': { const t = w.byId.get(c.target); if (!t) break; for (const id of c.ids) { const e = mine(id); if (e && !e.b && canHit(w, e, t)) { e.order = { k: 'attack', id: t.id }; e.path = null; e.target = t.id; } } break; }
    case 'raze': { const x = Math.floor(c.x), y = Math.floor(c.y); if (x < 0 || y < 0 || x >= w.w || y >= w.h || !TOUGH[w.field.object[y * w.w + x]]) break; const kind = w.field.object[y * w.w + x], grove = grove_(w, x, y, kind); let n = 0; for (const id of c.ids) { const e = mine(id), wp = e && !e.b ? defOf(w, e).weapon : undefined; if (e && wp && VERSUS[wp].building > 0) { const g = grove[n++ % grove.length]; e.order = { k: 'raze', x: g % w.w, y: (g - g % w.w) / w.w, cx: x, cy: y, kind }; e.path = null; e.target = 0; } } break; }
    case 'enrol': { const at = mine(c.at); if (!at || at.type !== 'academy' || at.built < 1) break; for (const id of c.ids) { const e = mine(id); if (e && !e.b && !e.fly && !defOf(w, e).sea && !defOf(w, e).role && e.kills < STARS[1]) { e.order = { k: 'enrol', id: at.id }; e.path = null; e.target = 0; } } break; }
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
    case 'train': { const at = mine(c.at), d = p.units[c.type]; if (at && at.b && at.built >= 1 && d && at.type === d.from && at.queue.length < (p.free ? 99 : 9) && !trainBlocker(w, owner, c.type)) { p.credits -= d.cost; at.queue.push({ type: c.type, left: d.time * TPS, total: d.time * TPS }); } break; }
    case 'cancel': { const at = mine(c.at); const q = at?.queue.pop(); if (q) p.credits += p.units[q.type].cost; break; }
    case 'rally': { const at = mine(c.at); if (at?.b) at.rally = { x: c.x, y: c.y }; break; }
    case 'repair': { const e = mine(c.id); if (e?.b && e.built >= 1) e.fix = !e.fix && e.hp < e.max; break; }   // the wrench: click to start, click again to stop
    case 'sell': { const e = mine(c.id); if (e?.b && e.type !== 'hq') { p.credits += Math.round(bdef(e).cost * 0.5 * e.hp / e.max); e.hp = 0; } break; }
    case 'nuke': { const at = mine(c.at); if (at && at.type === 'silo' && at.built >= 1 && at.charge >= NUKE_CHARGE) { at.charge = 0; w.strikes.push({ owner, x: c.x, y: c.y, at: w.tick + NUKE_FLIGHT, nuke: true, damage: NUKE_DAMAGE, radius: NUKE_RADIUS, blasts: 1, spread: 0 }); w.events.push({ k: 'siren', owner }); } break; }
    case 'launch': {
      const e = mine(c.id), d = e && !e.b ? defOf(w, e) : null; if (!e || !d?.strike || e.charge < d.strike.reload * TPS) break; e.charge = 0; e.shotAt = w.tick;
      if (w.setup.nukes) { w.strikes.push({ owner, x: c.x, y: c.y, at: w.tick + NUKE_FLIGHT, nuke: true, damage: NUKE_DAMAGE, radius: NUKE_RADIUS, blasts: 1, spread: 0 }); w.events.push({ k: 'siren', owner }); }
      else { w.strikes.push({ owner, x: c.x, y: c.y, at: w.tick + NUKE_FLIGHT, nuke: false, damage: d.strike.damage, radius: d.strike.radius, blasts: 3, spread: 2.5 }); w.events.push({ k: 'incoming', x: c.x, y: c.y, r: 4, owner }); }
      break;
    }
    case 'support': {
      const s = p.support; if (!s || !p.has.tech || w.tick < p.supportAt || p.credits < s.cost) break; p.credits -= s.cost; p.supportAt = w.tick + s.reload * TPS;
      if (s.nuclear && w.setup.nukes) { w.strikes.push({ owner, x: c.x, y: c.y, at: w.tick + NUKE_FLIGHT, nuke: true, damage: NUKE_DAMAGE, radius: NUKE_RADIUS, blasts: 1, spread: 0 }); w.events.push({ k: 'siren', owner }); }
      else { w.strikes.push({ owner, x: c.x, y: c.y, at: w.tick + 3 * TPS, nuke: false, damage: s.damage, radius: s.radius, blasts: s.blasts, spread: s.spread, troops: s.troops, open: true }); w.events.push({ k: 'incoming', x: c.x, y: c.y, r: s.spread + s.radius, owner }); }
      break;
    }
    case 'pack': { const e = mine(c.id); if (!e || e.type !== 'hq') break; const part = e.hp / e.max, at = centre(e); e.hp = 0; remove(w, e, false); const m = addUnit(w, owner, 'mcv', Math.floor(at.x) + 0.5, Math.floor(at.y) + 0.5); m.hp = Math.max(1, Math.round(m.max * part)); recount(w); break; }
    case 'drop': for (const id of c.ids) { const e = mine(id); if (!e || e.b || !defOf(w, e).traits?.includes('paradrop') || e.charge < 60 * TPS) continue; const t = nearFree(w, Math.floor(c.x + rand(w) * 4 - 2), Math.floor(c.y + rand(w) * 4 - 2)); e.x = t.x + 0.5; e.y = t.y + 0.5; e.path = null; e.order = { k: 'idle' }; e.charge = 0; w.events.push({ k: 'drop', x: e.x, y: e.y }); } break;
    case 'load': { const into = mine(c.into); if (!into || into.b || !defOf(w, into).carry) break; const ship = !!defOf(w, into).sea; for (const id of c.ids) { const e = mine(id); if (e && e !== into && !e.b && !e.fly && !defOf(w, e).sea && (ship || defOf(w, e).armour === 'inf')) { e.order = { k: 'board', id: into.id }; e.path = null; e.target = 0; } } break; }
    case 'unload': { const e = mine(c.id); if (!e || !e.riders.length) break; const shore = nearFree(w, Math.floor(e.x), Math.floor(e.y)); if (defOf(w, e).sea && Math.max(Math.abs(shore.x - Math.floor(e.x)), Math.abs(shore.y - Math.floor(e.y))) > 4) break;   // a ship must be close inshore to land its load
      for (const r of e.riders) { const t = nearFree(w, Math.floor(shore.x + rand(w) * 3 - 1.5), Math.floor(shore.y + rand(w) * 3 - 1.5)); r.x = t.x + 0.5; r.y = t.y + 0.5; r.inside = false; r.order = { k: 'idle' }; r.path = null; w.ents.push(r); w.byId.set(r.id, r); if (e.fly) w.events.push({ k: 'drop', x: r.x, y: r.y }); } e.riders = []; w.ents.sort((a, b) => a.id - b.id); break; }
    case 'bridge': {
      const e = mine(c.id); if (!e || e.b || !defOf(w, e).bridge || e.charge < 60 * TPS) break;
      const dx = Math.round(Math.cos(e.dir * Math.PI / 4)), dy = Math.round(Math.sin(e.dir * Math.PI / 4)), run: number[] = []; let x = Math.floor(e.x) + dx, y = Math.floor(e.y) + dy;
      while (x >= 0 && y >= 0 && x < w.w && y < w.h && w.field.ground[y * w.w + x] === G.WATER && run.length < 14) { run.push(y * w.w + x); x += dx; y += dy; }
      if (!run.length || x < 0 || y < 0 || x >= w.w || y >= w.h || w.field.ground[y * w.w + x] === G.WATER) break;
      for (const i of run) if (!w.solid[i]) w.field.ground[i] = G.BRIDGE; e.charge = 0; w.events.push({ k: 'terrain' }); break;
    }
    case 'cheat': if (c.what === 'credits') p.credits += 10000000; else if (c.what === 'reveal') w.reveal = !w.reveal; else if (c.what === 'power') { p.bonus += 9999; recount(w); } else if (c.what === 'nolimit') p.free = !p.free; else { p.supportAt = 0; for (const e of w.ents) if (e.owner === owner) { if (e.b && e.built < 1) { e.built = 0.9999; e.hp = e.max; } for (const q of e.queue) q.left = 0; if (e.type === 'silo' || !e.b) e.charge = NUKE_CHARGE; } } break;
  }
}

// ---------------------------------------------------------------- fighting
const armourOf = (w: World, e: Ent) => e.b ? 'building' as const : e.landed ? 'light' as const : defOf(w, e).armour;
/** Where an aircraft's pad is: along the runway of its airfield, or on the ship that carries it. */
export const padOf = (home: Ent, slot: number): { x: number; y: number } => home.b ? { x: home.x + 1 + slot, y: home.y + 1.5 } : { x: home.x, y: home.y };
/** Finds an aircraft a free pad at one of its side's airfields, or a place aboard a carrier. False if there is none. */
function rehome(w: World, e: Ent): boolean {
  for (const h of w.ents) { if (h.owner !== e.owner || h.hp <= 0 || !(h.b ? h.type === 'airfield' && h.built >= 1 : !!defOf(w, h).wing)) continue; const cap = h.b ? PADS : defOf(w, h).wing!.n, used = new Set<number>(); for (const o of w.ents) if (o !== e && o.home === h.id && o.hp > 0) used.add(o.slot); if (used.size >= cap) continue; let slot = 0; while (used.has(slot)) slot++; e.home = h.id; e.slot = slot; return true; }
  return false;
}
export function canHit(w: World, a: Ent, t: Ent): boolean {
  const wp = a.b ? bdef(a).weapon : defOf(w, a).weapon;
  if (!wp || t.hp <= 0 || t.hidden || !enemies(w, a.owner, t.owner)) return false;
  if (VERSUS[wp][armourOf(w, t)] > 0) return true;
  return !a.b && !!defOf(w, a).traits?.includes('antitank') && armourOf(w, t) !== 'air';
}
const dist = (a: Ent, t: Ent): number => { if (!t.b) { const c = centre(a); return Math.hypot(c.x - t.x, c.y - t.y); } const d = bdef(t), c = centre(a); return Math.hypot(Math.max(t.x - c.x, 0, c.x - (t.x + d.w)), Math.max(t.y - c.y, 0, c.y - (t.y + d.h))); };
function hurt(w: World, by: Ent | null, t: Ent, amount: number): void {
  if (t.hp <= 0) return;
  // Infantry beside trees are harder to hit
  if (!t.b && defOf(w, t).armour === 'inf' && besideTree(w, t)) amount *= defOf(w, t).traits?.includes('forest') ? 0.6 : 0.75;
  t.hp -= amount; if (w.tick - t.hitAt > 100) w.events.push({ k: 'attacked', owner: t.owner, x: t.x, y: t.y }); t.hitAt = w.tick;
  if (t.hp <= 0 && by) { by.kills++; w.players[by.owner].stats.killed++; }
  if (t.hp > 0 && by && !t.b && t.order.k === 'idle' && !t.target && !t.landed && !defOf(w, t).ammo && canHit(w, t, by)) { t.target = by.id; t.order = { k: 'attack', id: by.id }; }
}
function fire(w: World, a: Ent, t: Ent, wp: Weapon, damage: number, splash: number | undefined): void {
  const from = centre(a), to = centre(t), rank = RANK_DAMAGE[rankOf(a.kills)], d = a.b ? null : defOf(w, a), ta = armourOf(w, t);
  if (d?.traits?.includes('antitank') && (ta === 'light' || ta === 'heavy')) { wp = 'missile'; damage = 45; }
  let amount = damage * rank * edge(w.players[a.owner].country, wp) * (a.buff ? 1.1 : 1);
  if (t.b && d?.traits?.includes('demolition')) { amount *= 8; w.events.push({ k: 'boom', x: to.x, y: to.y, r: 0.9 }); } if (t.b && bdef(t).weapon && d?.traits?.includes('storm')) amount *= 3;
  if (w.players[a.owner].country === 'vn' && d?.armour === 'inf' && besideTree(w, a)) amount *= 1.1;
  a.shotAt = w.tick; if (d?.ammo && --a.ammo <= 0) { a.order = { k: 'rearm' }; a.target = 0; }
  const catchable = splash && d && d.range >= 8 && !a.fly && d.intercept !== 'never' ? (d.intercept === 'half' ? 0.45 : 0.9) : 0;
  const bd = a.b ? bdef(a) : null, rocket = d ? d.rocket : bd!.rocket;
  if (rocket) {   // a missile takes time to arrive, and does its harm where and when it lands
    const flight = Math.max(d?.bomb ? 14 : 8, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / rocket * TPS));
    w.events.push({ k: 'shot', x: from.x, y: from.y, tx: to.x, ty: to.y, w: wp, air: t.fly && !t.landed, flight, big: d?.national === 'gear' && wp !== 'aa', high: a.fly, bomb: d?.bomb });
    w.shells.push({ owner: a.owner, by: a.id, target: t.id, x: to.x, y: to.y, at: w.tick + flight, wp, amount, splash: splash ?? 0, catchable }); return;
  }
  w.events.push({ k: 'shot', x: from.x, y: from.y, tx: to.x, ty: to.y, w: wp, air: a.fly, h: bd?.tall, up: t.fly && !t.landed });
  land(w, a.owner, a, t, to.x, to.y, wp, amount, splash ?? 0, catchable);
}
/** A shot arriving: shot down over a missile-defence battery, or bursting, or striking its one target. */
function land(w: World, owner: number, by: Ent | null, t: Ent | null, x: number, y: number, wp: Weapon, amount: number, splash: number, catchable: number): void {
  if (catchable && intercepted(w, owner, x, y, catchable)) return;
  if (splash && !(t && t.fly)) { if (wp !== 'sonic') w.events.push({ k: 'boom', x, y, r: splash }); batterRound(w, x, y, splash, amount * VERSUS[wp].building / 100 * 0.5); for (const o of around(w, x, y, splash + 2)) if (!o.fly && o.hp > 0 && enemies(w, owner, o.owner) && dist2(o, x, y) <= splash) hurt(w, by, o, amount * VERSUS[wp][armourOf(w, o)] / 100 * (o === t ? 1 : 0.6)); }
  else if (t && t.hp > 0) hurt(w, by, t, amount * VERSUS[wp][armourOf(w, t)] / 100);
  // Sound leaves men dazed where they stand
  const daze = by?.b ? bdef(by).stun : 0; if (daze) for (const o of around(w, x, y, splash + 2)) if (!o.b && o.hp > 0 && enemies(w, owner, o.owner) && armourOf(w, o) === 'inf' && dist2(o, x, y) <= splash) { o.stun = w.tick + daze; o.path = null; }
}
function intercepted(w: World, shooter: number, x: number, y: number, chance: number): boolean {
  for (const o of around(w, x, y, 12)) { if (o.hp <= 0 || !enemies(w, shooter, o.owner)) continue; if (o.b && (o.built < 1 || lowPower(w.players[o.owner]))) continue; const d = o.b ? bdef(o) : defOf(w, o), c = centre(o); if (!d.dome || w.tick < o.wait || Math.hypot(c.x - x, c.y - y) > d.range!) continue; o.wait = w.tick + 20; if (rand(w) < chance) { w.events.push({ k: 'intercept', x, y }); w.events.push({ k: 'shot', x: c.x, y: c.y, tx: x, ty: y, w: 'aa', air: false }); return true; } }
  return false;
}
const dist2 = (t: Ent, x: number, y: number): number => { if (!t.b) return Math.hypot(t.x - x, t.y - y); const d = bdef(t); return Math.hypot(Math.max(t.x - x, 0, x - (t.x + d.w)), Math.max(t.y - y, 0, y - (t.y + d.h))); };
const CELL = 8;
// Set afresh at the start of every step, for that step alone: which sides (a bit each) have something in each square of the grid, the buildings standing, the sides with a command vehicle, and each side's allies
let sides = new Int32Array(0), sidesW = 0, sidesH = 0, bosses = 0, allies: number[] = []; const builds: Ent[] = [];
/** True when a square of the grid holds nothing but this side and its allies, so there is nobody there to shoot at. A square off the map, or a battle of more sides than there are bits, is never passed over. */
const friendly = (cx: number, cy: number, mine: number): boolean => cx >= 0 && cy >= 0 && cx < sidesW && cy < sidesH && !(sides[cy * sidesW + cx] & ~mine);
function around(w: World, x: number, y: number, r: number): Ent[] {
  const out: Ent[] = [], x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { const list = w.cells.get(cy * 4096 + cx); if (list) for (const e of list) out.push(e); }
  return out;
}
/** The nearest thing worth shooting. Anti-aircraft weapons go for aircraft before anything on the ground. */
function seek(w: World, a: Ent, range: number): Ent | null {
  // Walks the grid itself, and asks of each thing the cheap questions first: it is asked of hundreds of things for every unit in a big battle. The answer is the one canHit and dist would give, taken in the same order.
  const c = centre(a), ad = a.b ? null : defOf(w, a), wp = a.b ? bdef(a).weapon : ad!.weapon; if (!wp) return null;
  const flak = wp === 'aa', row = VERSUS[wp], tank = !!ad && !!ad.traits?.includes('antitank'), players = w.players, team = players[a.owner].team, mine = allies[a.owner], ax = c.x, ay = c.y, r = range + 3;
  const x0 = Math.floor((ax - r) / CELL), x1 = Math.floor((ax + r) / CELL), y0 = Math.floor((ay - r) / CELL), y1 = Math.floor((ay + r) / CELL); let best: Ent | null = null, bd = Infinity;
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    if (friendly(cx, cy, mine)) continue; const list = w.cells.get(cy * 4096 + cx); if (!list) continue;
    for (let i = 0; i < list.length; i++) {
      const t = list[i]; if (t.hp <= 0 || t.hidden || players[t.owner].team === team) continue;
      const arm = armourOf(w, t); if (!(row[arm] > 0) && !(tank && arm !== 'air')) continue;
      let raw: number, d: number;
      if (t.b) { const o = bdef(t); raw = Math.hypot(Math.max(t.x - ax, 0, ax - (t.x + o.w)), Math.max(t.y - ay, 0, ay - (t.y + o.h))); if (raw > range) continue; d = raw + (o.weapon ? 0 : 3) - (flak && arm === 'air' ? 1000 : 0); }
      else {
        // The exact distance is costly, so it is worked out only for what could be both in range and nearer than the best so far (with a hair to spare, so the choice is the same)
        const off = flak && arm === 'air' ? 1000 : 0, lim = Math.min(range, bd + off) + 1e-6, dx = ax - t.x, dy = ay - t.y; if (lim < 0 || dx * dx + dy * dy > lim * lim) continue;
        raw = Math.hypot(dx, dy); if (raw > range) continue; d = raw + 0 - off;
      }
      if (d < bd) { bd = d; best = t; }
    }
  }
  return best;
}
function remove(w: World, e: Ent, loud = true): void {
  if (e.b) { const d = bdef(e); for (let ty = e.y; ty < e.y + d.h; ty++) for (let tx = e.x; tx < e.x + d.w; tx++) if (w.solid[ty * w.w + tx] === e.id) { w.solid[ty * w.w + tx] = 0; w.gate[ty * w.w + tx] = 0; } }
  if (loud) { const c = centre(e); w.events.push({ k: 'die', x: c.x, y: c.y, b: e.b, owner: e.owner, s: e.b ? Math.max(bdef(e).w, bdef(e).h) : defOf(w, e).armour === 'inf' ? 0.5 : 1 }); w.players[e.owner].stats.lost++; }
  w.byId.delete(e.id);
}

// ---------------------------------------------------------------- one tick
function walk(w: World, e: Ent, tx: number, ty: number, gw: number, gh: number, reach: number, speed: number): boolean {
  // Returns true once there is nothing more to walk
  if (e.fly) { const dx = tx + gw / 2 - e.x, dy = ty + gh / 2 - e.y, d = Math.hypot(dx, dy); if (d <= Math.max(reach, speed)) return true; e.x += dx / d * speed; e.y += dy / d * speed; face(e, dx, dy); return false; }
  if (!e.path) {
    if (w.paths <= 0 || e.wait > w.tick) return false;
    e.path = findPath(w, Math.floor(e.x), Math.floor(e.y), Math.floor(tx), Math.floor(ty), gw, gh, reach, modeOf(defOf(w, e)), w.players[e.owner].team); e.repath = w.tick + 40; w.paths -= lastPath.seen + 50;
    if (!e.path.length) { e.path = null; e.wait = w.tick + (lastPath.reached ? 20 : 100); return true; }   // a place that cannot be reached is not asked about again for a while: those are the costly searches
  }
  const foot = defOf(w, e).armour === 'inf', sub = foot ? SUB[e.id % 5] : SUB[0];   // foot soldiers keep to their own corner of a tile, as five fit in one
  const i = e.path[0], px = i % w.w + 0.5 + sub[0], py = (i - i % w.w) / w.w + 0.5 + sub[1];
  if (!walkable(w, Math.floor(px), Math.floor(py), modeOf(defOf(w, e)), w.players[e.owner].team)) { e.path = null; return false; }
  if (w.field.object[i] === O.CRATE) { w.field.object[i] = O.NONE; w.players[e.owner].credits += 1000; w.events.push({ k: 'crate', owner: e.owner }); }
  const dx = px - e.x, dy = py - e.y, d = Math.hypot(dx, dy);
  if (d > 0.001 && (w.tick + e.id) % 8 && queued(w, e, dx / d, dy / d, foot)) { face(e, dx, dy); return false; }   // someone going the same way is just ahead: fall in behind instead of walking through them
  if (d <= speed) { e.x = px; e.y = py; e.path.shift(); if (!e.path.length) { e.path = null; const gx = Math.floor(tx), gy = Math.floor(ty), far = Math.max(gx - px, px - (gx + gw), 0, gy - py, py - (gy + gh)); return far <= reach + 1.5; } } else { e.x += dx / d * speed; e.y += dy / d * speed; face(e, dx, dy); }
  return false;
}
const SUB: [number, number][] = [[0, 0], [-0.27, -0.27], [0.27, -0.27], [-0.27, 0.27], [0.27, 0.27]];
/** Whether a friend of the same kind, walking the same way and no slower, is within a body's length in front. */
function queued(w: World, e: Ent, ux: number, uy: number, foot: boolean): boolean {
  const r = foot ? 0.3 : defOf(w, e).sea ? 1.3 : 0.85, x0 = Math.floor((e.x - r) / CELL), x1 = Math.floor((e.x + r) / CELL), y0 = Math.floor((e.y - r) / CELL), y1 = Math.floor((e.y + r) / CELL), team = w.players[e.owner].team;
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { const l = w.cells.get(cy * 4096 + cx); if (!l) continue;
    for (const o of l) { if (o === e || o.b || o.fly || o.hp <= 0 || !o.path || o.inside || w.players[o.owner].team !== team) continue;
      const ox = o.x - e.x, oy = o.y - e.y; if (ox > r || ox < -r || oy > r || oy < -r) continue; const far = Math.hypot(ox, oy); if (far >= r) continue;
      const turn = Math.abs(o.dir - e.dir); if (turn > 1 && turn < 7) continue;
      const od = defOf(w, o); if ((od.armour === 'inf') !== foot || od.speed < defOf(w, e).speed * 0.9) continue;
      if (far < 0.03 ? o.id < e.id : ox * ux + oy * uy > 0.03) return true; } }
  return false;
}
const face = (e: Ent, dx: number, dy: number): void => { e.dir = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8; };

export function step(w: World): void {
  w.tick++; w.paths = 16000;   // tiles the path-finder may look at this tick; units past the budget wait for the next
  if (w.tick % 10 === 1) recount(w);
  // The grid of who is where: the lists are emptied and filled again rather than thrown away, and beside them goes a note of which sides stand in each square, the buildings, and which sides have a command vehicle
  for (const l of w.cells.values()) if (l.length) l.length = 0;
  const gw = Math.ceil(w.w / CELL), gh = Math.ceil(w.h / CELL); if (sides.length < gw * gh) sides = new Int32Array(gw * gh); else sides.fill(0, 0, gw * gh); sidesW = w.players.length <= 31 ? gw : 0; sidesH = gh; builds.length = 0; bosses = 0;
  for (const e of w.ents) {
    let x = e.x, y = e.y; if (e.b) { const d = bdef(e); x += d.w / 2; y += d.h / 2; builds.push(e); } else if (defOf(w, e).aura) bosses |= 1 << e.owner;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), k = cy * 4096 + cx; let l = w.cells.get(k); if (!l) w.cells.set(k, l = []); l.push(e);
    if (cx >= 0 && cy >= 0 && cx < gw && cy < gh) sides[cy * gw + cx] |= 1 << e.owner;
  }
  if (allies.length !== w.players.length) allies = w.players.map(() => 0); for (const p of w.players) { let m = 0; for (const q of w.players) if (q.team === p.team) m |= 1 << q.id; allies[p.id] = m; }

  for (const e of w.ents) {
    if (e.hp <= 0 || e.inside) continue;
    const p = w.players[e.owner], low = lowPower(p);
    if (e.cool > 0) e.cool--;
    // Veterans of two stars and more mend themselves, a little every second, even under fire
    if (!e.b && e.hp < e.max && e.kills >= STARS[1] && (w.tick + e.id) % TPS === 0) e.hp = Math.min(e.max, e.hp + Math.max(1, Math.round(e.max * RANK_MEND[rankOf(e.kills)])));
    if (e.b) {
      const d = bdef(e);
      if (e.built < 1) { e.built = Math.min(1, e.built + (low ? 0.5 : 1) / (d.time * TPS)); e.hp = Math.min(e.max, e.hp + e.max * 0.9 / (d.time * TPS) * (low ? 0.5 : 1)); if (e.built >= 1) { p.stats.built++; w.events.push({ k: 'built', owner: e.owner, type: e.type }); recount(w); if (e.type === 'refinery') { const t = nearFree(w, e.x + 1, e.y + d.h); addUnit(w, e.owner, 'harvester', t.x + 0.5, t.y + 0.5); } } continue; }
      // Repairs: 1% of full strength a step, five steps a second, each paid for; a whole building costs half its price to restore. No money, no work.
      if (e.fix) { if (e.hp >= e.max) e.fix = false; else if ((w.tick + e.id) % 4 === 0) { const fee = Math.max(1, Math.round(repairBase(e.type as BuildingId) * REPAIR_SHARE / 100)); if (p.credits >= fee) { p.credits -= fee; e.hp = Math.min(e.max, e.hp + Math.ceil(e.max / 100)); if (e.hp >= e.max) e.fix = false; } } }
      if (e.queue.length) {
        const q = e.queue[0]; q.left -= low ? 0.5 : 1;
        if (q.left <= 0) { e.queue.shift(); const t = nearFree(w, e.x + Math.floor(d.w / 2), e.y + d.h, modeOf(p.units[q.type])), u = addUnit(w, e.owner, q.type, t.x + 0.5, t.y + 0.5); p.stats.trained++; w.events.push({ k: 'ready', owner: e.owner, type: q.type });
          const made = p.units[q.type]; if (p.has.cloner && (e.type === 'barracks' || e.type === 'factory') && !made.role) { const t2 = nearFree(w, t.x + 1, t.y + 1, modeOf(made)), twin = addUnit(w, e.owner, q.type, t2.x + 0.5, t2.y + 0.5); p.stats.trained++; if (e.rally) twin.order = { k: 'move', x: e.rally.x + 1, y: e.rally.y }; } if (e.type === 'airfield') { u.home = e.id; const used = new Set<number>(); for (const o of w.ents) if (o !== u && o.home === e.id && o.hp > 0) used.add(o.slot); while (used.has(u.slot)) u.slot++; const pad = padOf(e, u.slot); u.x = pad.x; u.y = pad.y; u.landed = true; u.dir = 0; } else if (e.rally && !defOf(w, u).role) { u.order = { k: 'move', x: e.rally.x, y: e.rally.y }; } }
      }
      if (e.type === 'silo' && !low && e.charge < NUKE_CHARGE) e.charge++;
      if (e.type === 'depot' && w.tick % 10 === 0) for (const o of around(w, e.x + 1.5, e.y + 1, 5)) if (!o.b && o.owner === e.owner && o.hp > 0 && o.hp < o.max && defOf(w, o).armour !== 'inf' && dist2(e, o.x, o.y) < 3) o.hp = Math.min(o.max, o.hp + 8);
      if (d.weapon && !(low && d.power < 0)) {
        let t = e.target ? w.byId.get(e.target) : undefined; if (!t || t.hp <= 0 || dist(e, t) > d.range!) { t = undefined; e.target = 0; if ((w.tick + e.id) % 6 === 0) { const s = seek(w, e, d.range!); if (s) { t = s; e.target = s.id; } } }
        if (t && e.cool <= 0) { fire(w, e, t, d.weapon, d.damage!, d.splash); e.cool = d.cooldown!; }
      }
      continue;
    }
    if (e.stun) { if (w.tick < e.stun) continue; e.stun = 0; }
    const d = defOf(w, e), speed = d.speed / TPS * (d.traits?.includes('desert') && w.field.ground[Math.floor(e.y) * w.w + Math.floor(e.x)] === G.SAND ? 1.25 : 1);
    if (e.kills >= STARS[1] && e.hp < e.max && w.tick % 20 === 0) e.hp = Math.min(e.max, e.hp + 2);
    if (d.heals && w.tick % d.cooldown === 0) {
      for (const o of around(w, e.x, e.y, d.range + 3)) { if (o.owner !== e.owner || o.hp <= 0 || o.hp >= o.max || o === e) continue; const a = armourOf(w, o), fits = d.heals === 'building' ? o.b && o.built >= 1 : d.heals === 'inf' ? a === 'inf' : (a === 'light' || a === 'heavy'); if (fits && dist2(o, e.x, e.y) <= d.range) { o.hp = Math.min(o.max, o.hp + d.damage); break; } }
    }
    if (d.traits?.includes('heal') && e.hp < e.max && w.tick - e.hitAt > 100 && w.tick % 10 === 0) e.hp = Math.min(e.max, e.hp + 2);
    if ((d.strike || d.wing || d.bridge || d.traits?.includes('paradrop')) && e.charge < 600 * TPS) e.charge++;
    if ((w.tick + e.id) % 10 === 0) {
      const hides = d.stealth || (d.traits?.includes('stealth') && e.order.k === 'idle') || (d.traits?.includes('forest') && besideTree(w, e)); let near = false, boss = false;
      // Nothing to look for unless it hides or its side has a command vehicle somewhere; and then only in the squares where such a thing stands
      if (hides || bosses & (1 << e.owner) || !sidesW) { const x0 = Math.floor((e.x - 6) / CELL), x1 = Math.floor((e.x + 6) / CELL), y0 = Math.floor((e.y - 6) / CELL), y1 = Math.floor((e.y + 6) / CELL), mine = allies[e.owner], own = 1 << e.owner, lead = !!(bosses & own) || !sidesW;
        for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { if (!(lead && !(cx >= 0 && cy >= 0 && cx < sidesW && cy < sidesH && !(sides[cy * sidesW + cx] & own))) && !(hides && !friendly(cx, cy, mine))) continue; const list = w.cells.get(cy * 4096 + cx); if (!list) continue;
          for (let i = 0; i < list.length; i++) { const o = list[i]; if (o.hp <= 0) continue; if (o.owner === e.owner) { if (!o.b && defOf(w, o).aura && Math.hypot(o.x - e.x, o.y - e.y) <= 6) boss = true; } else if (hides && enemies(w, e.owner, o.owner) && dist2(o, e.x, e.y) <= (d.armour === 'inf' ? 2.5 : 4)) near = true; } } }
      e.hidden = !!hides && !near && w.tick - e.shotAt > 40; e.buff = boss;
      if (d.wing && e.charge >= 30 * TPS) { let n = 0; for (const o of w.ents) if (o.home === e.id && o.hp > 0) n++; if (n < d.wing.n) { const u = addUnit(w, e.owner, d.wing.type, e.x, e.y); u.home = e.id; const used = new Set<number>(); for (const o of w.ents) if (o !== u && o.home === e.id && o.hp > 0) used.add(o.slot); while (used.has(u.slot)) u.slot++; u.landed = true; e.charge = 0; } }
      // Ground troops standing on top of one another shuffle apart
      if (!e.fly && !e.path && e.order.k === 'idle') for (const o of around(w, e.x, e.y, 1)) { if (o === e || o.b || o.fly || o.id > e.id) continue; const dx = e.x - o.x, dy = e.y - o.y, far = Math.hypot(dx, dy); if (far < 0.45) { const a = far > 0.01 ? Math.atan2(dy, dx) : rand(w) * 6.283, nx = e.x + Math.cos(a) * 0.25, ny = e.y + Math.sin(a) * 0.25; if (walkable(w, Math.floor(nx), Math.floor(ny), modeOf(d), w.players[e.owner].team)) { e.x = nx; e.y = ny; } break; } }
    }
    if (e.fly) {
      // An aircraft belongs to a pad. If its airfield is gone it burns on the ground, or looks for another, or comes down on its own side's buildings
      let home = e.home ? w.byId.get(e.home) : undefined;
      if (e.home && (!home || home.hp <= 0)) { if (e.landed && e.order.k !== 'crash') { e.hp = 0; continue; } home = undefined; e.home = 0; }
      if (!home && (e.order.k === 'rearm' || (w.tick + e.id) % 20 === 0) && e.order.k !== 'crash' && p.units[e.type].from === 'airfield') {
        if (rehome(w, e)) home = w.byId.get(e.home);
        else if (e.order.k === 'rearm') { let near: Ent | null = null, bd = Infinity; for (const o of w.ents) if (o.b && o.owner === e.owner && o.hp > 0) { const far = dist2(o, e.x, e.y); if (far < bd) { bd = far; near = o; } } if (near) e.order = { k: 'crash', id: near.id }; else { e.hp = 0; continue; } }
      }
      if (e.order.k === 'crash') { const at = w.byId.get(e.order.id); if (!at || at.hp <= 0) { e.hp = 0; continue; } const c = centre(at); if (Math.hypot(c.x - e.x, c.y - e.y) <= 0.6) { w.events.push({ k: 'boom', x: c.x, y: c.y, r: 1.6 }); hurt(w, null, at, 220); e.hp = 0; } else walk(w, e, c.x - 0.5, c.y - 0.5, 1, 1, 0.4, speed * 1.2); continue; }
      if (e.order.k === 'rearm') {
        if (!home) { e.order = { k: 'idle' }; continue; }
        const pad = padOf(home, e.slot), far = Math.hypot(pad.x - e.x, pad.y - e.y);
        if (far > 0.25) { e.landed = false; const dx = pad.x - e.x, dy = pad.y - e.y, hop = Math.min(far, speed); e.x += dx / far * hop; e.y += dy / far * hop; face(e, dx, dy); e.wait = w.tick + 5 * TPS; }
        else { e.x = pad.x; e.y = pad.y; e.landed = true; e.target = 0; if (home.b) e.dir = 0; if (!d.ammo || e.ammo >= d.ammo) e.order = { k: 'idle' }; else if (w.tick >= e.wait) { e.ammo = d.ammo; e.order = { k: 'idle' }; } }
        continue;
      }
      if (e.landed) { if (e.order.k === 'idle') { if (home && !home.b) { e.x = home.x; e.y = home.y; if (d.weapon && (w.tick + e.id) % 20 === 0) { const foe = seek(w, e, 9); if (foe) { e.order = { k: 'attack', id: foe.id }; e.target = foe.id; e.landed = false; } } } continue; } e.landed = false; }   // a ship's aircraft scramble by themselves; an airfield's wait for orders
    }
    if (e.order.k === 'board') {
      const into = w.byId.get(e.order.id), cap = into && !into.b ? defOf(w, into).carry ?? 0 : 0, ship = !!into && !into.b && !!defOf(w, into).sea; if (!into || into.hp <= 0 || loadOf(w, into) + seats(d) > cap) { e.order = { k: 'idle' }; continue; }
      if (Math.hypot(into.x - e.x, into.y - e.y) <= (ship ? 4.2 : 1.6)) { e.inside = true; e.path = null; e.order = { k: 'idle' }; into.riders.push(e); w.byId.delete(e.id); continue; }
      if (e.path && w.tick > e.repath) e.path = null; if (walk(w, e, Math.floor(into.x), Math.floor(into.y), 1, 1, ship ? 3 : 1, speed) && Math.hypot(into.x - e.x, into.y - e.y) > (ship ? 4.2 : 1.6)) e.order = { k: 'idle' }; continue;
    }
    if (e.order.k === 'drill') { if (w.tick >= e.order.until) { e.kills = e.kills >= STARS[0] ? STARS[1] : STARS[0]; e.order = { k: 'idle' }; w.events.push({ k: 'promoted', x: e.x, y: e.y, owner: e.owner }); } continue; }
    if (e.order.k === 'enrol') {
      const at = w.byId.get(e.order.id); if (!at || at.hp <= 0 || at.built < 1 || e.kills >= STARS[1]) { e.order = { k: 'idle' }; continue; }
      if (dist2(at, e.x, e.y) <= 1.8) { const fee = drillFee(d.cost, e.kills); if (p.credits < fee) { e.order = { k: 'idle' }; continue; } p.credits -= fee; e.path = null; e.order = { k: 'drill', until: w.tick + DRILL_TICKS }; continue; }
      if (walk(w, e, at.x, at.y, bdef(at).w, bdef(at).h, 1, speed) && dist2(at, e.x, e.y) > 1.8) e.order = { k: 'idle' }; continue;
    }
    if (e.order.k === 'raze') {
      const tx = e.order.x, ty = e.order.y; if (!d.weapon || !TOUGH[w.field.object[ty * w.w + tx]]) { const o = e.order, next = d.weapon && o.cx !== undefined ? nextOf(w, o.cx, o.cy!, o.kind!, e.x, e.y) : -1; if (next < 0) e.order = { k: 'idle' }; else { e.order = { k: 'raze', x: next % w.w, y: (next - next % w.w) / w.w, cx: o.cx, cy: o.cy, kind: o.kind }; e.path = null; } continue; }
      if (Math.hypot(tx + 0.5 - e.x, ty + 0.5 - e.y) <= d.range) { e.path = null; face(e, tx + 0.5 - e.x, ty + 0.5 - e.y); if (e.cool <= 0) { e.cool = d.cooldown; e.shotAt = w.tick; w.events.push({ k: 'shot', x: e.x, y: e.y, tx: tx + 0.5, ty: ty + 0.5, w: d.weapon, air: e.fly }); const hit = d.damage * VERSUS[d.weapon].building / 100; if (d.splash) { w.events.push({ k: 'boom', x: tx + 0.5, y: ty + 0.5, r: d.splash }); batterRound(w, tx + 0.5, ty + 0.5, d.splash, hit); } else batter(w, tx, ty, hit); if (d.ammo && --e.ammo <= 0) e.order = { k: 'rearm' }; } }
      else walk(w, e, tx, ty, 1, 1, Math.max(1, Math.floor((d.range - 0.5) * 0.7)), speed);
      continue;
    }
    if (d.role === 'harvester' && e.order.k === 'harvest') { harvest(w, e, speed); continue; }
    // Who to shoot
    let t = e.target ? w.byId.get(e.target) : undefined;
    const plane = e.fly && !!d.ammo;   // strikes and returns: it does not loiter
    if ((t && (t.hp <= 0 || !canHit(w, e, t))) || (!t && (e.target || e.order.k === 'attack'))) { t = undefined; e.target = 0; if (e.order.k === 'attack') e.order = plane ? { k: 'rearm' } : { k: 'idle' }; }   // the target is dead, gone or out of sight: stand down
    if (plane && e.order.k === 'idle') { e.order = { k: 'rearm' }; continue; }
    if (d.weapon === 'aa' && t && e.order.k !== 'attack' && armourOf(w, t) !== 'air' && (w.tick + e.id) % 6 === 0) { const s = seek(w, e, d.range); if (s && armourOf(w, s) === 'air') { t = s; e.target = s.id; } }
    if (d.weapon && !t && e.order.k !== 'attack' && (e.order.k !== 'move' || e.order.attack) && (w.tick + e.id) % 6 === 0) { const s = seek(w, e, e.order.k === 'idle' ? d.range : d.sight); if (s) { t = s; e.target = s.id; } }
    if (d.weapon && t) {
      const far = dist(e, t), chase = e.order.k === 'attack' || (e.order.k === 'move' && e.order.attack);
      if (far <= d.range) { const c = centre(t); face(e, c.x - e.x, c.y - e.y); if (e.cool <= 0) { fire(w, e, t, d.weapon, d.damage, d.splash); e.cool = d.cooldown; } e.path = chase ? null : e.path; if (chase || e.order.k === 'idle') continue; }
      else if (chase) { if (e.path && w.tick > e.repath && !t.b) e.path = null; const bd = t.b ? bdef(t) : null; walk(w, e, t.b ? t.x : Math.floor(t.x), t.b ? t.y : Math.floor(t.y), bd ? bd.w : 1, bd ? bd.h : 1, Math.max(1, Math.floor((d.range - 0.5) * 0.7)), speed); continue; }
      else if (e.order.k === 'idle') { e.target = 0; }
    }
    if (e.order.k === 'move') { if (walk(w, e, Math.floor(e.order.x), Math.floor(e.order.y), 1, 1, 0, speed)) e.order = plane ? { k: 'rearm' } : { k: 'idle' }; }
  }

  // Ore slowly comes back where it was mined, so a long war never runs dry
  if (w.tick % (30 * TPS) === 0) for (const t of w.oreTiles) if (w.ore[t] < ORE_PER_TILE && !w.solid[t]) { w.ore[t] = Math.min(ORE_PER_TILE, w.ore[t] + 90); w.field.object[t] = O.ORE; }

  for (const m of w.shells) if (m.at === w.tick) { const t = w.byId.get(m.target) ?? null; if (!m.splash && !t) w.events.push({ k: 'boom', x: m.x, y: m.y, r: 0.6 }); land(w, m.owner, w.byId.get(m.by) ?? null, t, m.x, m.y, m.wp, m.amount, m.splash, m.catchable); }
  w.shells = w.shells.filter(m => m.at > w.tick);
  // Strikes landing: nuclear, conventional, or troops set down
  for (const n of w.strikes) if (n.at === w.tick) {
    if (n.nuke) { w.events.push({ k: 'nuke', x: n.x, y: n.y, owner: n.owner }); batterRound(w, n.x, n.y, n.radius * 0.8, 9999); for (const e of w.ents) { if (e.hp <= 0) continue; const far = dist2(e, n.x, n.y); if (far <= n.radius) hurt(w, null, e, n.damage * (1 - far / n.radius * 0.6)); } continue; }
    if (n.troops) { for (const type of ['rifleman', 'rifleman', 'rifleman', 'rifleman', 'antitank', 'antitank']) { const t = nearFree(w, Math.floor(n.x + rand(w) * 4 - 2), Math.floor(n.y + rand(w) * 4 - 2)); addUnit(w, n.owner, type, t.x + 0.5, t.y + 0.5); w.events.push({ k: 'drop', x: t.x + 0.5, y: t.y + 0.5 }); } continue; }
    for (let b = 0; b < n.blasts; b++) {
      const x = n.x + (rand(w) * 2 - 1) * n.spread, y = n.y + (rand(w) * 2 - 1) * n.spread; if (n.open && intercepted(w, n.owner, x, y, 0.9)) continue;
      w.events.push({ k: 'boom', x, y, r: n.radius }); batterRound(w, x, y, n.radius, n.damage * 0.6); for (const e of around(w, x, y, n.radius + 3)) if (e.hp > 0 && !e.fly && enemies(w, n.owner, e.owner) && dist2(e, x, y) <= n.radius) hurt(w, null, e, n.damage * (e.b ? 1.2 : 1));
    }
  }
  w.strikes = w.strikes.filter(n => n.at > w.tick);

  // The fallen, and who is still in the fight
  let any = false; for (const e of w.ents) if (e.hp <= 0) { if (w.byId.has(e.id)) remove(w, e); any = true; }
  if (any) { w.ents = w.ents.filter(e => e.hp > 0 && !e.inside); recount(w); } else if (w.ents.some(e => e.inside)) w.ents = w.ents.filter(e => !e.inside);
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
    if (!e.path) { if ((w.tick + e.id) % 10) return; let best = -1, bd = Infinity; for (const t of w.oreTiles) { if (!w.ore[t]) continue; const dx = t % w.w + 0.5 - e.x, dy = Math.floor(t / w.w) + 0.5 - e.y, lim = bd + 1e-6; if (dx * dx + dy * dy > lim * lim) continue; /* the exact distance only for a tile that could be the nearest */ const d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = t; } } if (best < 0) { if (e.cargo > 0) o.back = true; return; } e.charge = best; }
    const t = e.charge; if (!e.path && w.ore[t] === 0) return;
    walk(w, e, t % w.w, Math.floor(t / w.w), 1, 1, 0, speed); return;
  }
  o.back = true; let home: Ent | null = null, bd = Infinity;
  for (const r of builds) if (r.owner === e.owner && r.type === 'refinery' && r.built >= 1 && r.hp > 0) { const d = dist2(r, e.x, e.y); if (d < bd) { bd = d; home = r; } }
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

// ---------------------------------------------------------------- saving
const pack = (a: ArrayLike<number>): string => { const out: string[] = []; for (let i = 0; i < a.length;) { let n = 1; while (i + n < a.length && a[i + n] === a[i]) n++; out.push(n > 1 ? `${a[i]}*${n}` : `${a[i]}`); i += n; } return out.join(','); };
const unpack = (s: string, into: { length: number; [i: number]: number }): void => { let i = 0; for (const part of s.split(',')) { const [v, n] = part.split('*'); for (let k = +(n ?? 1); k > 0 && i < into.length; k--) into[i++] = +v; } };
export { pack, unpack };
export interface Snapshot { tick: number; seed: number; next: number; winner: number; ground: string; object: string; ore: string; ents: unknown[]; players: unknown[]; strikes: Strike[]; shells?: Shell[] }
/** The whole battle as plain data. It holds the state itself, not the orders that led to it, so it still opens after the rules change. */
export function snapshot(w: World): Snapshot {
  const ent = (e: Ent): unknown => ({ ...e, riders: e.riders.map(ent) });
  return { tick: w.tick, seed: w.seed, next: w.next, winner: w.winner, ground: pack(w.field.ground), object: pack(w.field.object), ore: pack(w.ore), ents: w.ents.map(ent), strikes: w.strikes, shells: w.shells,
    players: w.players.map(p => ({ credits: p.credits, alive: p.alive, stats: p.stats, ai: p.ai, supportAt: p.supportAt, bonus: p.bonus, free: p.free })) };
}
export function restore(setup: Setup, snap: Snapshot): World {
  const w = createWorld(setup); w.ents = []; w.byId.clear(); w.solid.fill(0); w.gate.fill(0);
  unpack(snap.ground, w.field.ground); unpack(snap.object, w.field.object); unpack(snap.ore, w.ore);
  const fresh = (raw: Partial<Ent>): Ent | null => {
    const owner = raw.owner ?? -1, p = w.players[owner]; if (!p || !raw.type || !(raw.b ? raw.type in BUILDINGS : raw.type in p.units)) return null;   // something this version no longer has: leave it out
    const e: Ent = { id: 0, owner, b: false, type: raw.type, x: 0, y: 0, hp: 1, max: 1, dir: 1, order: { k: 'idle' }, repath: 0, wait: 0, target: 0, cool: 0, kills: 0, cargo: 0, built: 1, queue: [], rally: null, charge: 0, hitAt: -99, fly: false, ammo: 0, hidden: false, buff: false, inside: false, home: 0, shotAt: -99, landed: false, slot: 0, path: null, ...raw, riders: [] }; if (!Array.isArray(e.path)) e.path = null; keep(e, e.b ? undefined : p.units[e.type], e.b ? BUILDINGS[e.type as BuildingId] : undefined);
    e.queue = e.queue.filter(q => q.type in p.units); e.riders = (raw.riders ?? []).map(r => fresh(r)).filter((r): r is Ent => !!r); return e;
  };
  for (const raw of snap.ents as Partial<Ent>[]) {
    const e = fresh(raw); if (!e) continue; w.ents.push(e); w.byId.set(e.id, e);
    if (e.b) { const d = bdef(e); for (let ty = e.y; ty < e.y + d.h; ty++) for (let tx = e.x; tx < e.x + d.w; tx++) { w.solid[ty * w.w + tx] = e.id; if (e.type === 'gate') w.gate[ty * w.w + tx] = w.players[e.owner].team + 1; } }
  }
  (snap.players as Partial<Player>[]).forEach((s, i) => { if (w.players[i]) Object.assign(w.players[i], s); });
  w.tick = snap.tick; w.seed = snap.seed; w.next = snap.next; w.winner = snap.winner; w.strikes = snap.strikes ?? []; w.shells = snap.shells ?? []; recount(w); return w;
}

// The computer commanders. They follow the same rules as a player and act only through commands.
import { BOTS, BUILDINGS, type BuildingId } from './data';
import { G, O, grow } from './maps';
import { apply, bdef, buildBlocker, canHit, centre, defOf, enemies, lowPower, modeOf, rand, trainBlocker, type Ent, type World } from './sim';

/** What a commander remembers: when to think next, how big the next wave must be and when it may leave, the building it is after (and since when, where it stands, whether it can be walked to, whether swimming there is much the shorter way, and one to pass over), the units out on campaign, how many must gather before the walls are stormed, whether they are storming now and since when they have been gathering, and the building its ships are after. */
interface Mind { next: number; wave: number; attackAt: number; goal?: number; since?: number; gx?: number; gy?: number; skip?: number; land?: boolean; wet?: boolean; out?: number[]; need?: number; storm?: boolean; musterAt?: number; sea?: number; seaAt?: number }
const ORDER: BuildingId[] = ['power', 'refinery', 'barracks', 'factory', 'refinery', 'power', 'radar', 'bunker', 'airfield', 'power', 'tech', 'aa', 'refinery', 'depot', 'power', 'bunker', 'aa', 'turret', 'power', 'tesla', 'samsite', 'turret', 'power', 'laser', 'ciws'];

// ---------------------------------------------------------------- knowing the way
// The path-finder looks only so far, so an army told to march across a large map stops in the first pocket of woods or on
// the first shore. The commanders therefore read the map as a whole: how far by road every tile is from the building they
// are after (and whether it can be reached at all). Armies are then sent a stretch at a time down that slope.
// All of it is worked out from the land as the map was first drawn (felled trees only ever open more ways), so it is the
// same on every machine and at any moment of the battle.
interface Nav { w: number; h: number; open: Uint8Array[]; fields: Map<string, Uint16Array>; queue: Int32Array; scratch: Uint16Array }
const NAVS = new Map<string, Nav>(), SEEN = new WeakMap<World, Nav>();
function navOf(w: World): Nav {
  let n = SEEN.get(w); if (n) return n;
  const key = JSON.stringify(w.setup.map); n = NAVS.get(key); if (n) { SEEN.set(w, n); return n; }
  const f = grow(w.setup.map), size = w.w * w.h, open = [0, 1, 2, 3].map(() => new Uint8Array(size));
  for (let i = 0; i < size; i++) { const wet = f.ground[i] === G.WATER, o = f.object[i], clear = o === O.NONE || o === O.ORE || o === O.CRATE; open[0][i] = +(!wet && clear); open[1][i] = +wet; open[2][i] = +(wet || clear); open[3][i] = +(!wet && (clear || o === O.ROCK)); }
  if (NAVS.size >= 2) NAVS.clear();
  NAVS.set(key, n = { w: w.w, h: w.h, open, fields: new Map(), queue: new Int32Array(size), scratch: new Uint16Array(size) }); SEEN.set(w, n); return n;
}
interface Box { x0: number; y0: number; x1: number; y1: number }
/** The tiles a thing stands on and those within `margin` of it. */
const boxOf = (e: Ent, margin: number): Box => e.b ? { x0: e.x - margin, y0: e.y - margin, x1: e.x + bdef(e).w - 1 + margin, y1: e.y + bdef(e).h - 1 + margin } : { x0: Math.floor(e.x) - margin, y0: Math.floor(e.y) - margin, x1: Math.floor(e.x) + margin, y1: Math.floor(e.y) + margin };
/** Writes into `f` how many steps every tile is from a box, for one way of moving: 1 inside the box, 0 where it cannot be reached. */
function spread(n: Nav, mode: number, b: Box, f: Uint16Array): Uint16Array {
  const open = n.open[mode], q = n.queue, W = n.w, size = W * n.h; let tail = 0;
  for (let y = Math.max(0, b.y0); y <= Math.min(n.h - 1, b.y1); y++) for (let x = Math.max(0, b.x0); x <= Math.min(W - 1, b.x1); x++) { const i = y * W + x; if (open[i]) { f[i] = 1; q[tail++] = i; } }
  for (let head = 0; head < tail; head++) { const i = q[head], x = i % W, v = f[i] + 1; if (v > 65000) continue;
    if (x + 1 < W && open[i + 1] && !f[i + 1]) { f[i + 1] = v; q[tail++] = i + 1; } if (x > 0 && open[i - 1] && !f[i - 1]) { f[i - 1] = v; q[tail++] = i - 1; }
    if (i + W < size && open[i + W] && !f[i + W]) { f[i + W] = v; q[tail++] = i + W; } if (i >= W && open[i - W] && !f[i - W]) { f[i - W] = v; q[tail++] = i - W; } }
  return f;
}
/** The first tile at or beside a place for which `at` holds something, or -1. */
function seat(n: Nav, at: ArrayLike<number>, x: number, y: number): number {
  const fx = Math.floor(x), fy = Math.floor(y);
  for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const tx = fx + dx, ty = fy + dy; if (tx >= 0 && ty >= 0 && tx < n.w && ty < n.h && at[ty * n.w + tx]) return ty * n.w + tx; }
  return -1;
}
/** The field of a goal (see `spread`), kept for the goals in use. */
function fieldTo(n: Nav, mode: number, b: Box): Uint16Array {
  const key = `${mode}:${b.x0},${b.y0},${b.x1},${b.y1}`; let f = n.fields.get(key);
  if (f) { n.fields.delete(key); n.fields.set(key, f); return f; }
  const size = n.w * n.h, room = Math.max(8, Math.floor(24e6 / size));
  if (n.fields.size >= room) { const old = n.fields.keys().next().value as string; f = n.fields.get(old)!; n.fields.delete(old); f.fill(0); } else f = new Uint16Array(size);
  n.fields.set(key, spread(n, mode, b, f)); return f;
}
/** A place `steps` tiles nearer the goal of a field, but no nearer than `floor` steps from it; and whether that is the goal itself. Null when the goal cannot be reached from here. */
function hop(n: Nav, f: Uint16Array, x: number, y: number, steps: number, floor: number): { x: number; y: number; end: boolean } | null {
  let i = seat(n, f, x, y); if (i < 0) return null;
  for (let s = 0; s < steps && f[i] > floor; s++) { const v = f[i] - 1, cx = i % n.w; if (cx + 1 < n.w && f[i + 1] === v) i++; else if (cx > 0 && f[i - 1] === v) i--; else if (f[i + n.w] === v) i += n.w; else if (i >= n.w && f[i - n.w] === v) i -= n.w; else break; }
  return { x: i % n.w, y: Math.floor(i / n.w), end: f[i] === 1 };
}
/** How far from a building each kind of mover must get to be of use: ships shell it from the water. */
const marginOf = (mode: number): number => mode === 1 ? 5 : 2;
/** How many tiles of road an army is sent at a time (short enough for the path-finder to see the whole of it), how far short of the goal it gathers before storming it, and how near that line counts as having arrived. */
const STRETCH = 56, MUSTER = 28, SLACK = 8;
/** The enemy building with the shortest road to it from `from` for this way of moving (mode -1: by air, so the nearest of all). `skip` is taken only if there is no other. */
function pick(w: World, owner: number, n: Nav, from: { x: number; y: number }, mode: number, skip = 0): Ent | null {
  const fx = Math.floor(from.x), fy = Math.floor(from.y), f = mode < 0 ? null : spread(n, mode, { x0: fx - 1, y0: fy - 1, x1: fx + 1, y1: fy + 1 }, n.scratch.fill(0));
  let best: Ent | null = null, spare: Ent | null = null, bd = Infinity;
  for (const e of w.ents) { if (!e.b || e.hp <= 0 || !enemies(w, owner, e.owner)) continue; let d = Infinity;
    if (!f) d = Math.hypot(e.x - from.x, e.y - from.y); else { const b = boxOf(e, marginOf(mode)); for (let y = Math.max(0, b.y0); y <= Math.min(n.h - 1, b.y1); y++) for (let x = Math.max(0, b.x0); x <= Math.min(n.w - 1, b.x1); x++) { const v = f[y * n.w + x]; if (v && v < d) d = v; } }
    if (d === Infinity) continue; if (e.id === skip) { spare = e; continue; } if (d < bd) { bd = d; best = e; } }
  return best ?? spare;
}
/** Which field a unit follows. When the goal can be walked to, everyone on foot keeps to the one road (so the army arrives together, and one field serves them all), except that swimmers take to the water when that is much the shorter way. 4: by air. */
const routeOf = (w: World, e: Ent, byLand: boolean, wet: boolean): number => { const own = e.fly ? 4 : modeOf(defOf(w, e)); return byLand && (own === 3 || (own === 2 && !wet)) ? 0 : own; };
/** Sends units a stretch nearer a goal: aircraft straight there, the rest down the slope of the goal's field. Those that cannot get there are left alone. With `hold`, those on the ground stop at the gathering line and wait there. */
function advance(w: World, owner: number, n: Nav, units: Ent[], goal: Ent, byLand: boolean, hold: boolean, wet = false): void {
  const groups = new Map<number, Ent[]>(), c = centre(goal);
  for (const e of units) { const mode = routeOf(w, e, byLand, wet), k = mode * 1e6 + Math.floor(e.y / 6) * 1000 + Math.floor(e.x / 6); let g = groups.get(k); if (!g) groups.set(k, g = []); g.push(e); }
  for (const [k, list] of groups) { const mode = Math.floor(k / 1e6); let to = c;
    if (mode < 4) { const f = fieldTo(n, mode, boxOf(goal, marginOf(mode))), wait = hold && mode !== 1, at = seat(n, f, list[0].x, list[0].y); if (at < 0 || (wait && f[at] <= MUSTER + SLACK)) continue;
      const h = hop(n, f, list[0].x, list[0].y, STRETCH, wait ? MUSTER : 1)!; if (!h.end || mode === 1) to = { x: h.x + 0.5, y: h.y + 0.5 }; }
    apply(w, owner, { k: 'move', ids: list.map(e => e.id), x: to.x, y: to.y, attack: true }); }
}

function spot(w: World, owner: number, type: BuildingId, hq: Ent): { x: number; y: number } | null {
  const d = BUILDINGS[type], cx = hq.x + 1, cy = hq.y + 1, turn = Math.floor(rand(w) * 8);
  for (let r = 3; r < (type === 'shipyard' ? 22 : 16); r++) for (let k = 0; k < 8 * r; k++) {
    const a = (k / (8 * r) + turn / 8) * Math.PI * 2, x = Math.round(cx + Math.cos(a) * r - d.w / 2), y = Math.round(cy + Math.sin(a) * r - d.h / 2);
    if (buildBlocker(w, owner, type, x, y)) continue;
    // Leave a lane round every building so nothing gets walled in
    let tight = false; for (const e of w.ents) { if (!e.b || tight) continue; const o = bdef(e); if (x < e.x + o.w + 1 && x + d.w + 1 > e.x && y < e.y + o.h + 1 && y + d.h + 1 > e.y) tight = true; }
    if (!tight) return { x, y };
  }
  return null;
}

export function botThink(w: World, owner: number): void {
  const p = w.players[owner]; if (!p.alive || !p.bot) return;
  const level = BOTS[p.bot], mind = (p.ai ??= { next: 0, wave: level.wave, attackAt: level.first * 20 }) as Mind;
  if (w.tick < mind.next) return; mind.next = w.tick + level.think;
  if (w.tick % 20 === 0 && level.income > 1) p.credits += Math.round((level.income - 1) * 12);
  const mine = w.ents.filter(e => e.owner === owner && e.hp > 0), mcv = mine.find(e => !e.b && defOf(w, e).role === 'mcv'), hq = mine.find(e => e.type === 'hq');
  if (mcv && !hq) { apply(w, owner, { k: 'deploy', id: mcv.id }); if (w.byId.has(mcv.id)) apply(w, owner, { k: 'move', ids: [mcv.id], x: mcv.x + rand(w) * 6 - 3, y: mcv.y + rand(w) * 6 - 3 }); }
  // A country that has lost its headquarters fights on from whatever it has left, and raises a new one when it can
  const seatOf = hq ?? mine.find(e => e.b); if (!seatOf) return;
  // Mend what has been knocked about, when there is money to spare
  if (p.credits > 800) for (const e of mine) if (e.b && e.built >= 1 && !e.fix && e.hp < e.max * 0.6) apply(w, owner, { k: 'repair', id: e.id });

  // Build: fix a power shortage first, otherwise the next thing on the list that is missing
  const count = (t: string) => mine.filter(e => e.type === t).length, rising = mine.some(e => e.b && e.built < 1);
  let saving = 0;
  if (hq && !rising) {
    const wanted: Partial<Record<BuildingId, number>> = {}; let pick: BuildingId | null = lowPower(p) || p.made - p.used < 20 ? 'power' : null;
    if (!pick) for (const t of ORDER) { wanted[t] = (wanted[t] ?? 0) + 1; if (count(t) < wanted[t]!) { pick = t; break; } }
    if (!pick && w.setup.nukes && !count('silo') && p.credits > 7000) pick = 'silo';
    if (!pick && count('tech') && !count('cloner') && p.credits > 5000) pick = 'cloner';
    if (!pick && w.sea && !count('shipyard') && count('tech') && p.credits > 2500) pick = 'shipyard';
    if (pick) { const why = buildBlocker(w, owner, pick, 0, 0, false); if (!why) { const at = spot(w, owner, pick, hq); if (at) apply(w, owner, { k: 'build', type: pick, x: at.x, y: at.y }); } else if (why === 'Không đủ tiền') saving = BUILDINGS[pick].cost; }
  }
  // Harvesters: two for each refinery
  const factory = mine.find(e => e.type === 'factory' && e.built >= 1), barracks = mine.find(e => e.type === 'barracks' && e.built >= 1), airfield = mine.find(e => e.type === 'airfield' && e.built >= 1);
  if (factory && !factory.queue.length && count('harvester') < Math.min(6, count('refinery') * 2)) apply(w, owner, { k: 'train', at: factory.id, type: 'harvester' });
  if (!hq && !mcv && factory && p.units.mcv && p.has[p.units.mcv.needs!] && !factory.queue.some(q => q.type === 'mcv')) { if (trainBlocker(w, owner, 'mcv')) saving = p.units.mcv.cost; else apply(w, owner, { k: 'train', at: factory.id, type: 'mcv' }); }
  // Troops: whatever it can afford (a poor country still raises what it can pay for, rather than nothing) from a mix that leans on armour, with the country's own units when they are open
  const fighters = mine.filter(e => !e.b && defOf(w, e).weapon).length, dry = mind.land !== false, navy = mine.filter(e => !e.b && defOf(w, e).sea).length;
  const want = (at: Ent | undefined, list: string[]) => { if (!at || at.queue.length >= 2 || (saving && fighters >= 8 && w.tick % 3)) return; const open = list.filter(t => p.units[t] && p.units[t].cost <= p.credits && !trainBlocker(w, owner, t)); if (open.length) apply(w, owner, { k: 'train', at: at.id, type: open[Math.floor(rand(w) * open.length)] }); };
  const own = Object.values(p.units).filter(u => u.national).map(u => u.id), foot = ['rifleman', 'rifleman', 'mg', 'antitank', 'antitank', 'manpads', 'mortar', 'medic', 'commando', ...own.filter(t => p.units[t].from === 'barracks')];
  // With no enemy left that can be walked to, only troops that swim are any use abroad, and the rest are raised just to hold the base. Where the road is far longer than the swim, the barracks turns to swimmers too.
  const swimmers = foot.filter(t => p.units[t] && modeOf(p.units[t]) === 2);
  want(barracks, (dry && !mind.wet) || !swimmers.length || fighters < 12 ? foot : swimmers);
  if (dry || fighters < 12) want(factory, ['light_tank', 'mbt', 'mbt', 'mbt', 'ifv', 'spaag', 'tank_destroyer', 'spg', 'mlrs', 'heavy_tank', 'heavy_tank', 'sam', ...own.filter(t => p.units[t].from === 'factory')]);
  if (p.credits > (dry ? 3000 : 1200) && navy < (mind.sea ? 12 : 2)) want(mine.find(e => e.type === 'shipyard' && e.built >= 1), ['gunboat', ...own.filter(t => p.units[t].from === 'shipyard')]);
  if (p.credits > (dry ? 2500 : 1200)) want(airfield, ['heli_attack', 'fighter', 'attacker', 'uav_armed', 'bomber', ...own.filter(t => p.units[t].from === 'airfield')]);

  // Fight. Idle troops at home gather into a wave; a quarter of them (eight at most) stay to hold the base when it leaves.
  // Those out on campaign are sent on, a stretch at a time, whenever they come to a halt, so no army is left standing on the road.
  // They gather short of the enemy's walls and storm them together, instead of arriving in ones and twos to be shot down.
  const nav = navOf(w), base = centre(seatOf), out = new Set(mind.out ?? []), keep: number[] = [], home: Ent[] = [], away: Ent[] = [], ships: Ent[] = [], walkers: Ent[] = [];
  for (const e of mine) { if (e.b) continue; const d = defOf(w, e); if (!d.weapon || d.wing) continue; if (out.has(e.id)) { keep.push(e.id); if (!e.fly) walkers.push(e); } if (e.order.k !== 'idle') continue; if (d.sea) ships.push(e); else if (out.has(e.id)) away.push(e); else home.push(e); }
  mind.out = keep;
  // An attack on the base is answered at once by those at home
  const raider = w.ents.find(e => !e.b && !e.fly && !e.hidden && e.hp > 0 && enemies(w, owner, e.owner) && !defOf(w, e).sea && Math.hypot(e.x - base.x, e.y - base.y) < 16);
  if (raider) { const guard = home.filter(e => canHit(w, e, raider)); if (guard.length) { apply(w, owner, { k: 'move', ids: guard.map(e => e.id), x: raider.x, y: raider.y, attack: true }); home.length = 0; } }
  // The goal: the enemy building with the shortest road to it (from the head of the army when one is out, so that a base under attack is finished off); failing that the nearest of all, for aircraft and swimmers
  let goal = mind.goal ? w.byId.get(mind.goal) ?? null : null; if (goal && goal.hp <= 0) goal = null;
  const leaving = w.tick >= mind.attackAt && (home.length >= mind.wave || (home.length >= 6 && w.tick >= mind.attackAt + 90 * 20));
  if (goal && mind.storm && w.tick - (mind.since ?? 0) > 5 * 60 * 20) { mind.skip = goal.id; goal = null; }   // five minutes storming one building without bringing it down: try another
  if (!goal && (leaving || away.length)) {
    let head: { x: number; y: number } = base, hd = Infinity; if (mind.gx !== undefined) for (const e of walkers) { const d = Math.hypot(e.x - mind.gx, e.y - mind.gy!); if (d < hd) { hd = d; head = e; } }
    goal = pick(w, owner, nav, head, 0, mind.skip); mind.land = !!goal; mind.wet = false;
    if (goal && w.sea) { const at = boxOf(goal, marginOf(0)), i = seat(nav, nav.open[0], base.x, base.y), road = i < 0 ? 0 : fieldTo(nav, 0, at)[i], swim = i < 0 ? 0 : fieldTo(nav, 2, at)[i]; mind.wet = swim > 0 && road > swim * 1.6 && road - swim > 60; }
    if (!goal) goal = pick(w, owner, nav, base, -1);
    if (!goal) { for (const e of w.ents) if (e.hp > 0 && enemies(w, owner, e.owner)) { goal = e; break; } mind.land = true; }   // nothing left standing: hunt whatever remains
    mind.goal = goal?.id ?? 0; mind.since = w.tick; if (goal) { const c = centre(goal); mind.gx = Math.floor(c.x); mind.gy = Math.floor(c.y); }
  }
  if (goal) {
    const byLand = mind.land !== false, wet = !!mind.wet, fit = (e: Ent) => byLand || e.fly || modeOf(defOf(w, e)) === 2, need = mind.need ?? 6;
    // Storm once enough have gathered, or after four minutes of waiting; fall back to gathering, and ask for more next time, when the storm is spent
    if (byLand && goal.b) {
      const at = boxOf(goal, marginOf(0)), road = fieldTo(nav, 0, at), water = wet ? fieldTo(nav, 2, at) : road; let here = 0;
      for (const e of walkers) { const f = routeOf(w, e, byLand, wet) === 2 ? water : road, i = seat(nav, f, e.x, e.y); if (i >= 0 && f[i] <= MUSTER + SLACK) here++; }
      if (mind.storm) { if (here < 3) { mind.storm = false; mind.need = Math.min(60, need + 8); mind.musterAt = 0; } }
      else if (here >= need || (here >= 3 && mind.musterAt && w.tick - mind.musterAt > 4 * 60 * 20)) { mind.storm = true; mind.since = w.tick; mind.musterAt = 0; }
      else if (here && !mind.musterAt) mind.musterAt = w.tick;
    } else mind.storm = true;
    if (away.length) advance(w, owner, nav, away.filter(fit), goal, byLand, !mind.storm, wet);
    if (leaving) {
      const near = home.filter(e => Math.hypot(e.x - base.x, e.y - base.y) < 18).sort((a, b) => a.id - b.id), guard = new Set(near.slice(0, Math.min(8, Math.ceil(home.length / 4))).map(e => e.id)), going = home.filter(e => !guard.has(e.id) && fit(e));
      if (going.length) { advance(w, owner, nav, going, goal, byLand, !mind.storm, wet); for (const e of going) if (!defOf(w, e).ammo) mind.out.push(e.id); mind.wave = Math.min(40, mind.wave + 3); mind.attackAt = w.tick + 40 * 20; }
    }
  }
  // Ships go for the nearest enemy building they can shell from the water
  if (ships.length) {
    let port = mind.sea ? w.byId.get(mind.sea) ?? null : null; if (port && port.hp <= 0) port = null;
    if (!port && w.tick >= (mind.seaAt ?? 0)) { port = pick(w, owner, nav, ships[0], 1); mind.sea = port?.id ?? 0; mind.seaAt = w.tick + 30 * 20; }
    if (port) advance(w, owner, nav, ships, port, false, false);
  }
  // Strikes from afar: on a random enemy building
  const foes = w.ents.filter(e => e.b && e.hp > 0 && enemies(w, owner, e.owner)), aim = foes.length ? centre(foes[Math.floor(rand(w) * foes.length)]) : null;
  if (aim && p.support && p.has.tech && w.tick >= p.supportAt && p.credits >= p.support.cost + 1000) apply(w, owner, { k: 'support', x: aim.x, y: aim.y });
  if (aim) for (const e of mine) if (!e.b) { const d = defOf(w, e); if (d.strike && e.charge >= d.strike.reload * 20) apply(w, owner, { k: 'launch', id: e.id, x: aim.x, y: aim.y }); }
  // The bomb, once it is ready: on the enemy building with the most others near it
  const silo = mine.find(e => e.type === 'silo' && e.charge >= 600 * 20);
  if (silo) { const foes = w.ents.filter(e => e.b && enemies(w, owner, e.owner)); if (foes.length) { const t = foes[Math.floor(rand(w) * foes.length)], c = centre(t); apply(w, owner, { k: 'nuke', at: silo.id, x: c.x, y: c.y }); } }
}

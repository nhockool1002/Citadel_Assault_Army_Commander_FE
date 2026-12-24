import { BOTS, BUILDINGS, UNITS, type BuildingType, type UnitType } from './data';
import { BUILDING, MINE, UNIT, buildBlocker, canAfford, cx, cy, gap, has, hostile, nearestMine, nearestWood, rand, trainBlocker, trainer, type Command, type Ent, type Player, type World } from './sim';

/** What a bot remembers between decisions. */
export interface BotState { think: number; income: number; wave: number; attackAt: number; rallied: boolean; /** Where it means to found a second base. */ outpost: { x: number; y: number } | null }
export const newBot = (): BotState => ({ think: 40, income: 1, wave: 0, attackAt: 0, rallied: false, outpost: null });

/**
 * A computer opponent. It plays by the same commands a person gives: builds a base, keeps carts
 * working, trains an army, and sends it out in growing waves. It does see the whole map.
 */
export function botThink(w: World, pl: Player): Command[] {
  const def = BOTS[pl.bot!], ai = pl.ai!, out: Command[] = [], p = pl.id;
  if (!ai.wave) { ai.wave = def.wave; ai.think = def.think; ai.income = def.income; ai.attackAt = def.peace; }
  const mine: Ent[] = [], carts: Ent[] = [], army: Ent[] = [], count: Record<string, number> = {};
  let hall: Ent | null = null, threat: Ent | null = null;
  let allyThreat: Ent | null = null;
  const force: Record<number, number> = {};
  for (const e of w.ents) {
    if (e.owner !== p) { if (e.kind === BUILDING && e.owner && w.players[e.owner].team === pl.team && w.tick - e.hitAt < 60) allyThreat = e; if (e.kind === UNIT && e.owner) force[e.owner] = (force[e.owner] ?? 0) + 1; continue; }
    mine.push(e); count[e.type] = (count[e.type] ?? 0) + 1;
    if (e.kind === BUILDING) { if (e.type === 'hall' && !e.build && !hall) hall = e; if (w.tick - e.hitAt < 60) threat = e; }
    else if (e.type === 'cart') carts.push(e); else army.push(e);
  }
  const queued = (type: UnitType) => mine.reduce((n, e) => n + e.queue.filter((q) => q.type === type).length, 0);
  const queuedPop = mine.reduce((n, e) => n + e.queue.reduce((m, q) => m + UNITS[q.type].pop, 0), 0);
  const base = hall ?? mine.find((e) => e.kind === BUILDING) ?? null;
  if (!base) return out;
  const bx = cx(base), by = cy(base);

  // Carts: keep the number up, two in three on gold, and put any idle one back to work.
  if (hall && carts.length + queued('cart') < def.carts && !trainBlocker(w, p, 'cart') && hall.queue.length < 2) out.push({ p, k: 'train', id: hall.id, type: 'cart' });
  carts.forEach((c, i) => {
    if (c.order.k !== 'idle') return;
    if (i % 3 === 2) { const t = nearestWood(w, c.x, c.y, 22); if (t >= 0) { out.push({ p, k: 'gather', ids: [c.id], res: 'wood', at: t }); return; } }
    const m = nearestMine(w, bx, by); if (m) out.push({ p, k: 'gather', ids: [c.id], res: 'gold', at: m.id });
  });
  // Wood runs short before gold does: move a cart over when it does.
  if (pl.wood < 80 && pl.gold > 300 && w.tick % (def.think * 4) < def.think) { const c = carts.find((k) => k.order.k === 'gather' && k.order.res === 'gold'); const t = c ? nearestWood(w, c.x, c.y, 22) : -1; if (c && t >= 0) out.push({ p, k: 'gather', ids: [c.id], res: 'wood', at: t }); }

  // Building: the first thing on the list that is missing and can be paid for.
  const building = mine.some((e) => e.kind === BUILDING && e.build > 0);
  const want: BuildingType[] = [];
  if (!count.hall) want.push('hall');
  const housing = pl.popCap + mine.reduce((n, e) => n + (e.kind === BUILDING && e.build > 0 ? BUILDINGS[e.type as BuildingType].pop ?? 0 : 0), 0);
  if (pl.pop + queuedPop + 5 > housing && housing < 120) want.push('house');
  if (!count.barracks) want.push('barracks');
  if (!count.storehouse && w.tick > 1500) want.push('storehouse');
  if (!count.stable && w.tick > 2400) want.push('stable');
  if ((count.tower ?? 0) < def.towers && count.barracks) want.push('tower');
  if (def.siege && !count.workshop && count.stable) want.push('workshop');
  if (def.expands && (count.barracks ?? 0) < 2 && count.stable) want.push('barracks');
  const next = want[0];
  if (next && (!building || (next === 'house' && def.expands && mine.filter((e) => e.build > 0).length < 2)) && canAfford(pl, BUILDINGS[next].cost) && !(BUILDINGS[next].needs && !has(w, p, BUILDINGS[next].needs!))) {
    const [sw, sh] = BUILDINGS[next].size, turn = rand(w) * 6.283;
    search: for (let r = 5; r <= 28; r += 1.5) for (let k = 0; k < 14; k++) {
      const a = turn + (k / 14) * 6.283, x = Math.round(bx + Math.cos(a) * r - sw / 2), y = Math.round(by + Math.sin(a) * r - sh / 2);
      // Leave a lane round every building so nothing gets walled in.
      let tight = false;
      for (const e of w.ents) if (e.kind !== UNIT && e.x < x + sw + 1 && e.x + e.w > x - 1 && e.y < y + sh + 1 && e.y + e.h > y - 1) { tight = true; break; }
      if (!tight && !buildBlocker(w, p, next, x, y)) { out.push({ p, k: 'build', type: next, x, y }); break search; }
    }
  }

  // Stronger bots put spare gold into upgrades: barracks first, then the hall.
  if (def.expands && pl.gold > 900 && w.tick % (def.think * 8) < def.think) { const b = mine.find((e) => e.kind === BUILDING && (e.type === 'barracks' || e.type === 'hall' || e.type === 'stable') && e.level < 3 && !e.upgrade && !e.build); if (b) out.push({ p, k: 'upgrade', id: b.id }); }
  // A second base by another mine, once the first is paying: soldiers go ahead to hold the ground, then the hall goes up.
  if (def.expands && (count.hall ?? 0) < 2 && w.tick > 3000 && pl.gold > 800 && pl.wood > 400 && !building) {
    if (!ai.outpost) {
      let best: Ent | null = null, bestD = 1e9;
      for (const m of w.ents) { if (m.kind !== MINE || m.amount <= 0) continue; const d = gap(m, bx, by); if (d < 20 || d > 70 || d >= bestD) continue; if (w.ents.some((e) => e.kind === BUILDING && gap(e, m.x, m.y) < 12)) continue; bestD = d; best = m; }
      if (best) { const len = Math.hypot(bx - best.x, by - best.y) || 1; ai.outpost = { x: Math.round(best.x + ((bx - best.x) / len) * 7), y: Math.round(best.y + ((by - best.y) / len) * 7) }; }
    }
    const at = ai.outpost;
    if (at) {
      if (army.some((e) => Math.hypot(e.x - at.x, e.y - at.y) < 5)) {
        place: for (let r = 0; r <= 5; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (!buildBlocker(w, p, 'hall', at.x + dx - 2, at.y + dy - 2)) { out.push({ p, k: 'build', type: 'hall', x: at.x + dx - 2, y: at.y + dy - 2 }); ai.outpost = null; break place; }
      } else if (w.tick % (def.think * 6) < def.think) { const scouts = army.filter((e) => e.order.k === 'idle').slice(0, 4); if (scouts.length) out.push({ p, k: 'move', ids: scouts.map((e) => e.id), x: at.x, y: at.y }); }
    }
  }
  // Army: a mix that shifts to heavier troops as the base grows.
  const mix: UnitType[] = ['spearman', 'archer', 'militia', 'archer', 'spearman'];
  if (count.stable) mix.push('cavalry', 'shield', 'cavalry');
  if (count.workshop) mix.push('cannon', 'ram');
  // Its own power's troops, twice as often as any other kind.
  for (const u of Object.keys(UNITS) as UnitType[]) if (UNITS[u].faction === pl.faction && count[UNITS[u].from] && !(UNITS[u].needs && !count[UNITS[u].needs!])) mix.push(u, u);
  const pick = mix[Math.floor(rand(w) * mix.length)], reserve = next ? BUILDINGS[next].cost.gold * 0.6 : 0;
  if (pl.gold - UNITS[pick].cost.gold >= reserve && !trainBlocker(w, p, pick) && pl.pop + UNITS[pick].pop <= pl.popCap) { const b = trainer(w, p, pick); if (b && b.queue.length < 2) out.push({ p, k: 'train', id: b.id, type: pick }); }

  // Fighting: defend the base first; otherwise march when the wave is big enough.
  const free = army.filter((e) => e.order.k === 'idle' || e.order.k === 'move');
  if (threat) {
    const home = army.filter((e) => gap(threat!, e.x, e.y) < 40 && e.order.k !== 'attack');
    if (home.length) out.push({ p, k: 'amove', ids: home.map((e) => e.id), x: cx(threat) + 1, y: cy(threat) + threat.h / 2 + 1.5 });
  } else if (allyThreat && free.length >= 4 && w.tick % (def.think * 4) < def.think) { // an ally is under attack: go and help
    out.push({ p, k: 'amove', ids: free.map((e) => e.id), x: cx(allyThreat) + 1, y: cy(allyThreat) + allyThreat.h / 2 + 1.5 });
  } else if (w.tick >= ai.attackAt && free.length >= ai.wave) {
    let target: Ent | null = null, bestD = 1e9;
    // Nearest enemy first; the stronger bots also weigh how big an army stands behind it, and go for the weak.
    for (const e of w.ents) if (e.kind === BUILDING && e.owner && hostile(w, p, e.owner)) { const d = gap(e, bx, by) + (e.type === 'hall' ? 0 : 6) + (def.expands ? (force[e.owner] ?? 0) * 0.9 : 0); if (d < bestD) { bestD = d; target = e; } }
    if (target) { out.push({ p, k: 'amove', ids: free.map((e) => e.id), x: cx(target), y: cy(target) + target.h / 2 + 1 }); ai.wave += def.waveGrowth; ai.attackAt = w.tick + 600; }
  } else if (free.length && !ai.rallied) ai.rallied = true;
  // Men who finished a march and found nothing go on to the next enemy building.
  if (!threat && w.tick > ai.attackAt - 600 && w.tick % (def.think * 6) < def.think) {
    const far = army.filter((e) => e.order.k === 'idle' && Math.hypot(e.x - bx, e.y - by) > 30);
    if (far.length >= 3) { let target: Ent | null = null, bestD = 1e9; for (const e of w.ents) if (e.kind === BUILDING && e.owner && hostile(w, p, e.owner)) { const d = gap(e, far[0].x, far[0].y); if (d < bestD) { bestD = d; target = e; } } if (target) out.push({ p, k: 'amove', ids: far.map((e) => e.id), x: cx(target), y: cy(target) + target.h / 2 + 1 }); }
  }
  return out;
}

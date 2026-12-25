// Shared staging for the balance measurements (duels, defences, league). Bundle with esbuild; see balance_duels.ts.
import { BUILDINGS, COLOURS, UNITS, type BuildingId, type UnitDef } from '../../src/modern/data';
import { MODERN_MAPS, G, O } from '../../src/modern/maps';
import { ROLES, type Role } from '../../src/modern/troops';
import { addBuilding, addUnit, apply, createWorld, step, type Ent, type World } from '../../src/modern/sim';

export const ROLE_IDS = Object.keys(ROLES) as Role[];
/** A role as a unit, untrimmed by any country's elite. */
export const roleDef = (r: Role): UnitDef => { const k = ROLES[r]; return { id: `r_${r}`, sprite: `r_${r}`, name: k.label, from: 'barracks', armour: 'inf', cost: k.cost, time: k.time, hp: k.hp, weapon: k.weapon, damage: k.damage, range: k.range, cooldown: k.cooldown, speed: k.speed, sight: k.sight, traits: k.traits, splash: k.splash, rocket: k.rocket, national: 'troop' } as UnitDef; };

/** Bare grass, nothing on it, no starting units; each side keeps one far-off wall so it is not counted out. Both sides are Singapore (its +10% is on anti-air, its −5% on high explosive: neither matters on foot). */
export function arena(seed = 1, country = 'sg'): World {
  const map = MODERN_MAPS.filter(m => m.players === 2)[0];
  const w = createWorld({ map, seed, nukes: false, credits: 0, players: [0, 1].map(i => ({ country, colour: COLOURS[i], team: i, bot: null })) });
  w.field.ground.fill(G.GRASS); w.field.object.fill(O.NONE); w.ents = []; w.byId.clear(); w.solid.fill(0); w.ore.fill(0); w.oreTiles.length = 0;
  for (const p of w.players) { for (const r of ROLE_IDS) p.units[`r_${r}`] = roleDef(r); p.bonus = 99999; }
  addBuilding(w, 0, 'wall', 1, 1, true); addBuilding(w, 1, 'wall', w.w - 2, w.h - 2, true);
  return w;
}
export function squad(w: World, owner: number, type: string, n: number, cx: number, cy: number): Ent[] {
  const side = Math.ceil(Math.sqrt(n)), out: Ent[] = [];
  for (let i = 0; i < n; i++) { const e = addUnit(w, owner, type, Math.floor(cx + (i % side) - (side - 1) / 2) + 0.5, Math.floor(cy + Math.floor(i / side) - (side - 1) / 2) + 0.5); e.landed = false; out.push(e); }
  return out;
}
export const costOf = (w: World, type: string): number => w.players[0].units[type].cost;
export const worth = (w: World, es: Ent[]): number => es.reduce((s, e) => s + (e.hp > 0 && w.byId.has(e.id) ? costOf(w, e.type) * e.hp / e.max : 0), 0);
export const alive = (w: World, es: Ent[]): number => es.filter(e => e.hp > 0 && w.byId.has(e.id)).length;
export const tick = (w: World, n = 1): void => { for (let i = 0; i < n; i++) { step(w); w.events = []; } };

/** Numbers of each side that spend nearly the same money, near the budget. */
export function evenMoney(ca: number, cb: number, budget: number): [number, number] {
  let best: [number, number] = [1, 1], score = Infinity;
  for (let a = 1; a * ca <= budget * 1.25; a++) for (let b = 1; b * cb <= budget * 1.25; b++) { const A = a * ca, B = b * cb; if (A < budget * 0.75 || B < budget * 0.75) continue; const s = Math.abs(A - B) / Math.max(A, B) * 6 + Math.abs((A + B) / 2 - budget) / budget; if (s < score) { score = s; best = [a, b]; } }
  return best;
}
export interface Duel { a: string; b: string; na: number; nb: number; left: [number, number]; secs: number }
/** Equal money, open ground, both told to attack-move onto the other. Returns the share of its money each side still has. */
export function duel(a: string, b: string, budget = 3000, gap = 16, flip = false, maxSecs = 240): Duel {
  const w = arena(flip ? 2 : 1), [na, nb] = evenMoney(costOf(w, a), costOf(w, b), budget), cx = w.w / 2, cy = w.h / 2;
  const xa = flip ? cx + gap / 2 : cx - gap / 2, xb = flip ? cx - gap / 2 : cx + gap / 2;
  // the side added first has the lower ids and so acts first in a tick: flip swaps that too
  let A: Ent[], B: Ent[]; if (flip) { B = squad(w, 1, b, nb, xb, cy); A = squad(w, 0, a, na, xa, cy); } else { A = squad(w, 0, a, na, xa, cy); B = squad(w, 1, b, nb, xb, cy); }
  const ma = na * costOf(w, a), mb = nb * costOf(w, b);
  apply(w, 0, { k: 'move', ids: A.map(e => e.id), x: xb, y: cy, attack: true }); apply(w, 1, { k: 'move', ids: B.map(e => e.id), x: xa, y: cy, attack: true });
  let t = 0, quiet = 0, last = -1; for (; t < maxSecs * 20; t++) { tick(w); if (!alive(w, A) || !alive(w, B)) break;
    if (t % 100 === 99) { const now = worth(w, A) + worth(w, B); if (now === last) { if (++quiet >= 4) break; apply(w, 0, { k: 'move', ids: A.map(e => e.id), x: xb, y: cy, attack: true }); apply(w, 1, { k: 'move', ids: B.map(e => e.id), x: xa, y: cy, attack: true }); } else quiet = 0; last = now; } }
  return { a, b, na, nb, left: [worth(w, A) / ma, worth(w, B) / mb], secs: t / 20 };
}
export { BUILDINGS, UNITS, ROLES, addBuilding, addUnit, apply, step };
export type { BuildingId, Ent, World, Role };

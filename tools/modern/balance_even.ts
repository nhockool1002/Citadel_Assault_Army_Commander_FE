// How much money of each troop it takes to tie $3000 of common riflemen (and of common machine-gunners) on open ground.
// 1.00 = as good per dollar as the rifleman; 2.00 = needs twice the money. Common units and the two kinds of elite are listed for comparison.
import { ROLE_IDS, ROLES, alive, apply, arena, costOf, squad, tick, worth } from './balance_lib';
import type { UnitDef } from '../../src/modern/data';
const ELITE: Record<string, Partial<UnitDef>> = { x_elite: { cost: 600, hp: 230, damage: 28, range: 6, cooldown: 8, speed: 1.7, sight: 10 }, x_swarm: { cost: 420, hp: 170, damage: 22, range: 6, cooldown: 8, speed: 1.7, sight: 10 } };
function fight(a: string, na: number, b: string, nb: number, flip: boolean, gap: number): number {
  const w = arena(flip ? 2 : 1); for (const p of w.players) for (const [id, d] of Object.entries(ELITE)) p.units[id] = { id, sprite: id, name: id, from: 'barracks', armour: 'inf', time: 12, weapon: 'small', ...d } as UnitDef;
  const cx = w.w / 2, cy = w.h / 2, xa = flip ? cx + gap / 2 : cx - gap / 2, xb = flip ? cx - gap / 2 : cx + gap / 2;
  let A, B; if (flip) { B = squad(w, 1, b, nb, xb, cy); A = squad(w, 0, a, na, xa, cy); } else { A = squad(w, 0, a, na, xa, cy); B = squad(w, 1, b, nb, xb, cy); }
  const go = () => { apply(w, 0, { k: 'move', ids: A.map(e => e.id), x: xb, y: cy, attack: true }); apply(w, 1, { k: 'move', ids: B.map(e => e.id), x: xa, y: cy, attack: true }); }; go();
  for (let t = 0; t < 240 * 20; t++) { tick(w); if (!alive(w, A) || !alive(w, B)) break; if (t % 200 === 199) go(); }
  return worth(w, A) / (na * costOf(w, a)) - worth(w, B) / (nb * costOf(w, b));
}
const mean = (a: string, na: number, b: string, nb: number) => { let s = 0; for (const f of [false, true]) for (const g of [14, 20]) s += fight(a, na, b, nb, f, g); return s / 4; };
/** Money of `a` that ties `nb` of `b`, as a multiple of b's money. */
function even(a: string, b: string, nb: number, ca: number, cb: number): number {
  let lo = 0, mlo = -1; for (let n = Math.max(1, Math.floor(nb * cb / ca * 0.4)); n * ca <= nb * cb * 6; n++) { const m = mean(a, n, b, nb); if (m >= 0) { const f = lo ? lo + (n - lo) * (-mlo) / (m - mlo) : n; return f * ca / (nb * cb); } lo = n; mlo = m; }
  return Infinity;
}
const w0 = arena(), list = [...ROLE_IDS.map(r => `r_${r}`), 'mg', 'scout', 'para', 'flamer', 'antitank', 'manpads', 'sniper', 'commando', 'x_swarm', 'x_elite'], c = (id: string) => ELITE[id]?.cost ?? costOf(w0, id);
console.log('unit        cost  vs rifleman  vs common mg   (money needed to tie, as a multiple; lower is better)');
for (const id of list) { const r = even(id, 'rifleman', 30, c(id), 100), m = id === 'mg' ? 1 : even(id, 'mg', 17, c(id), 180); console.log(id.replace('r_', id.startsWith('r_') ? '' : '').replace(/^r_/, '').padEnd(11) + (id.startsWith('r_') ? '' : '*').padEnd(1) + `${c(id)}`.padStart(4) + r.toFixed(2).padStart(10) + m.toFixed(2).padStart(13)); }
console.log('* = common unit or elite, for comparison');
void ROLES;

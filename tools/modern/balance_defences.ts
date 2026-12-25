// What it costs to knock down one defence building standing alone (with power), and what the sonic tower does to an infantry push.
import { BUILDINGS, VERSUS, type BuildingId } from '../../src/modern/data';
import { addBuilding, alive, apply, arena, costOf, squad, tick, worth, type Ent, type World } from './balance_lib';
const DEFS: BuildingId[] = ['bunker', 'aa', 'turret', 'flamer', 'sniper', 'atgm', 'tesla', 'sonic', 'coastal', 'samsite', 'laser', 'ciws'];
const ATT = process.argv[2] === 'roles' ? ['rifleman', 'r_sapper', 'r_frogman', 'r_ct', 'r_flame', 'flamer', 'r_line', 'mbt'] : ['rifleman', 'mbt', 'heli_attack'];
function assault(def: BuildingId, type: string, n: number, flip = false): { dead: boolean; left: number; secs: number } {
  const w = arena(flip ? 2 : 1), cx = Math.floor(w.w / 2), cy = Math.floor(w.h / 2), d = addBuilding(w, 0, def, cx, cy, true);
  const A = squad(w, 1, type, n, flip ? cx - 20 : cx + 22, cy + 1); apply(w, 1, { k: 'attack', ids: A.map(e => e.id), target: d.id });
  let t = 0; for (; t < 300 * 20 && d.hp > 0 && alive(w, A); t++) tick(w);
  return { dead: d.hp <= 0, left: worth(w, A) / (n * costOf(w, type)), secs: t / 20 };
}
const armour = (type: string) => type === 'heli_attack' ? 'air' : type === 'mbt' ? 'heavy' : 'inf';
console.log('Cheapest attack that destroys one defence (both approach sides tried; the dearer is shown). "x price" = attack money / defence price; "lost" = share of that attack destroyed.');
console.log('defence   price   hp  ' + ATT.map(a => a.replace('r_', '').padEnd(27)).join(''));
for (const def of DEFS) { const b = BUILDINGS[def]; let line = def.padEnd(9) + `${b.cost}`.padStart(5) + `${b.hp}`.padStart(6) + '  ';
  for (const type of ATT) { const w0 = arena(), c = costOf(w0, type);
    if (!VERSUS[b.weapon!][armour(type)]) { const r = assault(def, type, 1); line += `cannot be shot (${r.secs.toFixed(0)}s)`.padEnd(27); continue; }
    let n = 1, r = assault(def, type, 1), r2 = assault(def, type, 1, true); while (!(r.dead && r2.dead) && n * c < 60000) { n += n >= 40 ? 4 : n >= 16 ? 2 : 1; r = assault(def, type, n); r2 = assault(def, type, n, true); }
    line += (r.dead && r2.dead ? `${n} = $${n * c} x${(n * c / b.cost).toFixed(1)} lost ${((1 - (r.left + r2.left) / 2) * 100).toFixed(0)}%` : `>$${n * c}`).padEnd(27); }
  console.log(line); }

if (process.argv[2] !== 'roles') {
  // The sonic tower: a power plant (700 health) 4 tiles behind the towers; 30 riflemen ($3000) attack-move onto it. Time until the plant falls.
  console.log('\nSonic tower against a $3000 push of 30 riflemen on a power plant just behind it (attack-move, so they fight the towers first; the bunker, where there is one, stands in their path):');
  const push = (towers: number, type = 'rifleman', n = 30, extra: BuildingId | null = null): string => {
    const out: string[] = []; for (const flip of [false, true]) { const w: World = arena(flip ? 2 : 1), cx = Math.floor(w.w / 2), cy = Math.floor(w.h / 2), plant = addBuilding(w, 0, 'power', cx, cy, true), dir = flip ? -1 : 1;
      const T: Ent[] = []; if (towers >= 1) T.push(addBuilding(w, 0, 'sonic', cx + (flip ? -4 : 5), cy - 2, true)); if (towers >= 2) T.push(addBuilding(w, 0, 'sonic', cx + (flip ? -4 : 5), cy + 3, true)); if (extra) T.push(addBuilding(w, 0, extra, cx + (flip ? -7 : 8), cy, true));
      const A = squad(w, 1, type, n, cx + dir * 24, cy + 1), go = () => apply(w, 1, { k: 'move', ids: A.filter(e => e.hp > 0 && e.order.k === 'idle').map(e => e.id), x: cx + 1.5, y: cy + 1.5, attack: true }); go();
      let t = 0, stunned = 0, seen = 0, longest = 0; const run: Record<number, number> = {};
      for (; t < 600 * 20 && plant.hp > 0 && alive(w, A); t++) { tick(w); if (t % 40 === 0) go(); for (const e of A) if (e.hp > 0) { seen++; if ((e.stun ?? 0) > w.tick) { stunned++; run[e.id] = (run[e.id] ?? 0) + 1; longest = Math.max(longest, run[e.id]); } else run[e.id] = 0; } }
      out.push(`${plant.hp <= 0 ? `plant down at ${(t / 20).toFixed(0)}s` : `push dead at ${(t / 20).toFixed(0)}s, plant ${Math.round(plant.hp)}/700`}, towers left ${T.filter(e => e.hp > 0).length}/${T.length}, men left ${alive(w, A)}/${n}, dazed ${(stunned / Math.max(1, seen) * 100).toFixed(0)}% of man-time, longest unbroken daze ${(longest / 20).toFixed(0)}s`); }
    return out.join('\n      ');
  };
  for (const k of [0, 1, 2]) console.log(`  ${k} sonic: ` + push(k));
  console.log('  1 sonic + 1 bunker: ' + push(1, 'rifleman', 30, 'bunker')); console.log('  0 sonic + 1 bunker: ' + push(0, 'rifleman', 30, 'bunker'));
  console.log('  2 sonic + 1 bunker: ' + push(2, 'rifleman', 30, 'bunker'));
}

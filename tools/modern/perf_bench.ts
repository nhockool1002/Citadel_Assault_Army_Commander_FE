// Repeatable speed tests of the battle rules at scale. Bundle and run with node:
//   npx esbuild tools/modern/perf_bench.ts --bundle --platform=node --format=esm --outfile=/tmp/perf_bench.mjs --log-level=error --loader:.json=json
//   node /tmp/perf_bench.mjs bots [minutes=20] [countries=12]     a bot battle on a large map; a line every two minutes of game time
//   node /tmp/perf_bench.mjs clash [units=2000] [seconds=60]      two mixed armies set down face to face and told to attack-move
// Every line carries the world's fingerprint, so two versions of the rules can be checked to give the same battle.
import { botThink } from '../../src/modern/ai';
import { COLOURS, COUNTRIES, TPS } from '../../src/modern/data';
import { MODERN_MAPS } from '../../src/modern/maps';
import { addUnit, apply, createWorld, hashWorld, modeOf, step, walkable, type World } from '../../src/modern/sim';

const [mode = 'bots', a1, a2] = process.argv.slice(2), now = () => performance.now(); let cpu0 = process.cpuUsage();
/** Processor time used so far, which a busy machine disturbs less than the clock on the wall. */
const cpu = (): string => { const c = process.cpuUsage(cpu0); return `cpu ${((c.user + c.system) / 1e6).toFixed(1)} s`; };
const MIX = ['rifleman', 'rifleman', 'mg', 'antitank', 'mortar', 'light_tank', 'mbt', 'mbt', 'ifv', 'spaag', 'tank_destroyer', 'spg', 'mlrs', 'heavy_tank', 'heli_attack'];

function bots(minutes: number, sides: number): void {
  const map = MODERN_MAPS.filter(m => m.players === sides).sort((a, b) => b.w * b.h - a.w * a.h)[0];
  const w = createWorld({ map, seed: 11, nukes: false, credits: 10000, players: COUNTRIES.slice(0, sides).map((c, i) => ({ country: c.code, colour: COLOURS[i], team: i, bot: 'hard' as const })) });
  console.log(`bots: ${sides} countries on ${map.id} ${map.name} ${map.w}x${map.h}`);
  let sum = 0, worst = 0, n = 0, think = 0, all = 0; cpu0 = process.cpuUsage(); const every = 2 * 60 * TPS;
  for (let t = 1; t <= minutes * 60 * TPS && w.winner < 0; t++) {
    const t0 = now(); for (const p of w.players) botThink(w, p.id); const t1 = now(); step(w); const t2 = now(); w.events = [];
    sum += t2 - t0; think += t1 - t0; worst = Math.max(worst, t2 - t0); n++; all += t2 - t0;
    if (t % every === 0) { let units = 0; for (const e of w.ents) if (!e.b) units++; console.log(`min ${String(t / 60 / TPS).padStart(2)}  avg ${(sum / n).toFixed(3)} ms/tick (bots ${(think / n).toFixed(3)})  worst ${worst.toFixed(1)}  units ${units}  buildings ${w.ents.length - units}  alive ${w.players.filter(p => p.alive).length}  hash ${hashWorld(w)}`); sum = worst = n = think = 0; }
  }
  console.log(`total ${(all / 1000).toFixed(1)} s for ${w.tick} ticks, ${(all / w.tick).toFixed(3)} ms/tick  ${cpu()}  hash ${hashWorld(w)}`);
}

function clash(units: number, seconds: number): void {
  const map = MODERN_MAPS.filter(m => m.players === 12 && m.biome === 'plains')[0] ?? MODERN_MAPS.filter(m => m.players === 12)[0];
  const w: World = createWorld({ map, seed: 5, nukes: false, credits: 10000, players: ['vn', 'us'].map((c, i) => ({ country: c, colour: COLOURS[i], team: i, bot: null })) });
  // The widest stretch of open ground near the middle, found by trying a few places
  const half = units / 2, side = Math.ceil(Math.sqrt(half * 1.15)); let cx = map.w >> 1, cy = map.h >> 1, bestFree = -1;
  for (let ty = side + 4; ty < map.h - side - 4; ty += 8) for (let tx = side * 2 + 8; tx < map.w - side * 2 - 8; tx += 8) { let free = 0; for (let y = ty - (side >> 1); y < ty + (side >> 1); y += 2) for (let x = tx - side - 3; x < tx + side + 3; x += 2) if (walkable(w, x, y)) free++; const far = Math.min(...w.field.starts.slice(0, 2).map(s => Math.hypot(s.x - tx, s.y - ty))); if (far > side * 2 + 30 && free > bestFree) { bestFree = free; cx = tx; cy = ty; } }
  const ids: number[][] = [[], []];
  for (const o of [0, 1]) { let placed = 0; for (let r = 0; placed < half && r < 200; r++) for (let dy = -(side >> 1); dy < side - (side >> 1) && placed < half; dy++) { const x = o ? cx + 3 + r : cx - 3 - r, y = cy + dy, type = MIX[(placed * 7 + o * 3) % MIX.length], d = w.players[o].units[type]; if (!walkable(w, x, y, modeOf(d))) continue; const e = addUnit(w, o, type, x + 0.5, y + 0.5); if (e.fly) e.landed = false; ids[o].push(e.id); placed++; } }
  apply(w, 0, { k: 'move', ids: ids[0], x: cx + 3 + side / 2, y: cy, attack: true }); apply(w, 1, { k: 'move', ids: ids[1], x: cx - 3 - side / 2, y: cy, attack: true });
  console.log(`clash: ${ids[0].length} against ${ids[1].length} on ${map.id} ${map.w}x${map.h} at ${cx},${cy}`);
  let sum = 0, worst = 0, n = 0, all = 0; cpu0 = process.cpuUsage(); const every = 10 * TPS;
  for (let t = 1; t <= seconds * TPS; t++) {
    const t0 = now(); step(w); const dt = now() - t0; w.events = []; sum += dt; all += dt; worst = Math.max(worst, dt); n++;
    if (t % every === 0) { let units = 0; for (const e of w.ents) if (!e.b) units++; console.log(`sec ${String(t / TPS).padStart(3)}  avg ${(sum / n).toFixed(3)} ms/tick  worst ${worst.toFixed(1)}  units ${units}  hash ${hashWorld(w)}`); sum = worst = n = 0; }
  }
  console.log(`total ${(all / 1000).toFixed(1)} s, ${(all / w.tick).toFixed(3)} ms/tick  ${cpu()}  hash ${hashWorld(w)}`);
}
if (mode === 'bots') bots(+(a1 ?? 20), +(a2 ?? 12)); else clash(+(a1 ?? 2000), +(a2 ?? 60));

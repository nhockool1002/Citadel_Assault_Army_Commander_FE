// League results with the starting-place advantage taken out: node tools/modern/balance_adjust.mjs files...
// For each map the share of games won from the first starting place is measured; a country's score is then 50% plus its average (result − what its seat on that map would give anyone).
import { readFileSync } from 'node:fs';
const seen = new Map(); for (const f of process.argv.slice(2)) for (const l of readFileSync(f, 'utf8').trim().split('\n')) { const g = JSON.parse(l); seen.set(`${f.includes('before') ? 'b' : 'a'}|${g.r}|${g.a}|${g.b}`, g); }
const games = [...seen.values()].filter(g => g.r <= 13), first = {};
for (const g of games) { const m = first[g.map] ??= { s: 0, n: 0 }; m.n++; m.s += g.win < 0 ? 0.5 : g.win === 0 ? 1 : 0; }
const s = {}; for (const g of games) { const p = first[g.map].s / first[g.map].n, ra = g.win < 0 ? 0.5 : g.win === 0 ? 1 : 0; for (const [c, got, exp] of [[g.a, ra, p], [g.b, 1 - ra, 1 - p]]) { const v = s[c] ??= { n: 0, raw: 0, res: 0, varr: 0 }; v.n++; v.raw += got; v.res += got - exp; v.varr += exp * (1 - exp); } }
console.log(`${games.length} games. Share won from the first starting place, by map: ` + Object.entries(first).map(([m, v]) => `${m} ${(v.s / v.n * 100).toFixed(0)}%`).join(', '));
console.log('country  raw   adjusted  (± one standard error)');
for (const [c, v] of Object.entries(s).sort((x, y) => y[1].res / y[1].n - x[1].res / x[1].n)) console.log(`${c}      ${(v.raw / v.n * 100).toFixed(0).padStart(3)}%   ${(50 + v.res / v.n * 100).toFixed(0).padStart(3)}%     ±${(Math.sqrt(v.varr) / v.n * 100).toFixed(0)}   (${v.n} games)`);

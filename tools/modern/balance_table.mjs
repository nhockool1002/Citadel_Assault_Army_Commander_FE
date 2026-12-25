// Sums up league result files: node tools/modern/balance_table.mjs file.jsonl [more.jsonl]
import { readFileSync } from 'node:fs';
// A round is counted only when all 30 of its games are there; a game listed twice is counted once.
const seen = new Map(); for (const f of process.argv.slice(2)) for (const l of readFileSync(f, 'utf8').trim().split('\n')) { const g = JSON.parse(l); seen.set(`${g.r}|${g.a}|${g.b}`, g); }
const perRound = {}; for (const g of seen.values()) perRound[g.r] = (perRound[g.r] ?? 0) + 1;
const games = [...seen.values()].filter(g => perRound[g.r] === 30), s = {};
console.log('rounds counted: ' + Object.keys(perRound).filter(r => perRound[r] === 30).join(' '));
let draws = 0, first = 0, mins = 0;
for (const g of games) { for (const c of [g.a, g.b]) s[c] ??= { n: 0, w: 0, d: 0 }; s[g.a].n++; s[g.b].n++; mins += g.min; if (g.win < 0) { draws++; s[g.a].d++; s[g.b].d++; } else { s[g.win ? g.b : g.a].w++; if (g.win === 0) first++; } }
const rows = Object.entries(s).map(([c, v]) => ({ c, ...v, rate: (v.w + v.d / 2) / v.n })).sort((x, y) => y.rate - x.rate);
console.log(`${games.length} games, ${draws} draws (30 min), mean length ${(mins / games.length).toFixed(1)} min, first-listed side won ${first} of ${games.length - draws} decided`);
const se = Math.sqrt(0.25 / rows[0].n); console.log(`one standard error of a win rate at ${rows[0].n} games is about ${(se * 100).toFixed(0)} points`);
console.log(rows.map(r => `${r.c} ${(r.rate * 100).toFixed(0)}% (${r.w}-${r.n - r.w - r.d}-${r.d})`).join('\n'));

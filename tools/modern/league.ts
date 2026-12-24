// How often each country wins when bots of equal skill fight one another: npx vite-node tools/modern/league.ts [games per country]
import { botThink } from '../../src/modern/ai';
import { COLOURS, COUNTRIES } from '../../src/modern/data';
import { MODERN_MAPS } from '../../src/modern/maps';
import { createWorld, step } from '../../src/modern/sim';
const rounds = +(process.argv[2] ?? 6), codes = COUNTRIES.map(c => c.code), maps = MODERN_MAPS.filter(m => m.players === 2), score: Record<string, { w: number; n: number }> = Object.fromEntries(codes.map(c => [c, { w: 0, n: 0 }]));
let draws = 0, games = 0;
for (let r = 0; r < rounds; r++) for (let i = 0; i < codes.length; i++) {
  const a = codes[i], b = codes[(i + 1 + r * 7) % codes.length]; if (a === b) continue; const map = maps[(i + r * 3) % maps.length], flip = (i + r) % 2 === 1, pair = flip ? [b, a] : [a, b];
  const w = createWorld({ map, seed: 1000 + r * 97 + i, nukes: false, credits: 10000, players: pair.map((c, k) => ({ country: c, colour: COLOURS[k], team: k, bot: 'hard' as const })) });
  for (let t = 0; t < 36000 && w.winner < 0; t++) { for (const p of w.players) botThink(w, p.id); step(w); w.events = []; }
  games++; score[a].n++; score[b].n++; if (w.winner >= 0) score[pair[w.winner]].w++; else draws++;
}
const rows = codes.map(c => ({ c, name: COUNTRIES.find(k => k.code === c)!.name, rate: score[c].w / score[c].n, n: score[c].n })).sort((x, y) => y.rate - x.rate);
console.log(`${games} trận, ${draws} trận hoà (quá 30 phút)`); for (const r of rows) console.log(`${(r.rate * 100).toFixed(0).padStart(3)}%  ${r.name} (${r.n})`);

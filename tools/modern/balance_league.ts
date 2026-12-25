// Bot league on the small two-player maps: node /tmp/balance_league.mjs <firstRound> <rounds> <outfile.jsonl>
// Each round every country plays two games (once from each starting place, against two different opponents). 30 minutes of game time, then a draw.
import { appendFileSync } from 'node:fs';
import { botThink } from '../../src/modern/ai';
import { COLOURS, COUNTRIES } from '../../src/modern/data';
import { MODERN_MAPS } from '../../src/modern/maps';
import { createWorld, step } from '../../src/modern/sim';
const first = +(process.argv[2] ?? 0), rounds = +(process.argv[3] ?? 1), out = process.argv[4] ?? '/tmp/balance/league.jsonl';
const codes = COUNTRIES.map(c => c.code), maps = MODERN_MAPS.filter(m => m.players === 2).slice(0, 8), SHIFT = [1, 7, 11, 13, 17, 19, 23, 29, 3, 9, 21, 27, 5, 25, 15, 2, 4, 8, 14, 16];
const t0 = Date.now();
for (let r = first; r < first + rounds; r++) for (let i = 0; i < codes.length; i++) {
  const a = codes[i], b = codes[(i + SHIFT[r % SHIFT.length]) % codes.length], map = maps[(i + r * 3) % maps.length];
  const w = createWorld({ map, seed: 5000 + r * 131 + i, nukes: false, credits: 10000, players: [a, b].map((c, k) => ({ country: c, colour: COLOURS[k], team: k, bot: 'normal' as const })) });
  for (let t = 0; t < 36000 && w.winner < 0; t++) { for (const p of w.players) botThink(w, p.id); step(w); w.events = []; }
  const tr = (k: number) => w.players[k].stats;
  appendFileSync(out, JSON.stringify({ r, a, b, map: map.id || map.name, win: w.winner, min: +(w.tick / 1200).toFixed(1), trained: [tr(0).trained, tr(1).trained], killed: [tr(0).killed, tr(1).killed] }) + '\n');
  console.log(`r${r} ${a}-${b} ${map.name} -> ${w.winner < 0 ? 'draw' : [a, b][w.winner]} ${(w.tick / 1200).toFixed(1)}min  [${((Date.now() - t0) / 1000).toFixed(0)}s]`);
}

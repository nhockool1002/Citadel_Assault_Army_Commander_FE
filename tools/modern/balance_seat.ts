// Why does the first-listed side win so often? The same country on both sides, with the starting places as listed and swapped.
import { botThink } from '../../src/modern/ai';
import { COLOURS } from '../../src/modern/data';
import { MODERN_MAPS } from '../../src/modern/maps';
import { createWorld, step } from '../../src/modern/sim';
const maps = MODERN_MAPS.filter(m => m.players === 2).slice(0, 8), n = +(process.argv[2] ?? 24), res: Record<string, number[]> = { asListed: [0, 0, 0], swapped: [0, 0, 0] };
for (let g = 0; g < n; g++) for (const swap of [false, true]) {
  const w = createWorld({ map: maps[g % maps.length], seed: 9000 + g, nukes: false, credits: 10000, slots: swap ? [1, 0] : [0, 1], players: [0, 1].map(k => ({ country: 'sg', colour: COLOURS[k], team: k, bot: 'normal' as const })) });
  for (let t = 0; t < 36000 && w.winner < 0; t++) { for (const p of w.players) botThink(w, p.id); step(w); w.events = []; }
  res[swap ? 'swapped' : 'asListed'][w.winner < 0 ? 2 : w.winner]++;
}
for (const [k, v] of Object.entries(res)) console.log(`${k}: player 0 won ${v[0]}, player 1 won ${v[1]}, draws ${v[2]}`);

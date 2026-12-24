/**
 * Plays the powers against each other, bot against bot, and prints who wins how often.
 * Run: npx vite-node tools/league.ts            (3 maps x both seats for each pairing)
 */
import { COLOURS, FACTION_IDS, FACTIONS, type Faction } from '../src/rts/data';
import { MAPS, makeMap } from '../src/rts/map';
import { createWorld, step } from '../src/rts/sim';

const wins: Record<string, number> = {}, games: Record<string, number> = {};
let drawn = 0;
for (const a of FACTION_IDS) for (const b of FACTION_IDS) {
  if (a >= b) continue;
  for (const map of [0, 1]) for (const seed of [3, 11, 29]) for (const swap of [false, true]) {
    const sides: Faction[] = swap ? [b, a] : [a, b];
    const w = createWorld({ map: makeMap(MAPS[map]), seed, startGold: 1000, startWood: 600, slots: sides.map((faction, i) => ({ name: faction, team: i + 1, colour: COLOURS[i].hex, bot: 'hard' as const, faction })) });
    while (!w.winner && w.tick < 30000) step(w, []);
    for (const f of sides) games[f] = (games[f] ?? 0) + 1;
    if (w.winner > 0) wins[sides[w.winner - 1]] = (wins[sides[w.winner - 1]] ?? 0) + 1; else drawn++;
  }
}
for (const f of FACTION_IDS) console.log(`${FACTIONS[f].name.padEnd(12)} thắng ${wins[f] ?? 0}/${games[f]} (${Math.round(((wins[f] ?? 0) / games[f]) * 100)}%)`);
console.log(`Hoà hoặc quá 25 phút: ${drawn}`);

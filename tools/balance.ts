/**
 * Balance check for bot battles. Run: npx vite-node tools/balance.ts
 * For each raid level and each camp it measures how often a reference player force wins over many
 * seeds, shows how the rate moves when the player is 25% weaker or stronger, and suggests the bot
 * army (same mix, scaled) that puts the reference force nearest the target win rate.
 * With --write the suggested armies are saved into raids.json and the mock camps.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import campsJson from '../src/api/mock/camps.json';
import { RAIDS, UNIT_IDS, WALLS, type UnitId } from '../src/game/data';
import type { CampDef } from '../src/game/expedition';
import { simulate, type BattleInput, type Squad } from '../src/sim/battle';

type Army = Partial<Record<UnitId, number>>;
const TARGET = 0.7, SEEDS = 400;
const squads = (army: Army, level = 1): Squad[] => UNIT_IDS.filter((u) => (army[u] ?? 0) > 0).map((u) => ({ unit: u, level, count: army[u]! }));
const scale = (army: Army, k: number): Army => Object.fromEntries(UNIT_IDS.filter((u) => army[u]).map((u) => [u, Math.max(1, Math.round(army[u]! * k))]));
const rate = (input: Omit<BattleInput, 'seed'>, winner: 'defender' | 'attacker', seeds = SEEDS): number => {
  let wins = 0;
  for (let seed = 1; seed <= seeds; seed++) if (simulate({ ...input, seed: seed * 7919 }).winner === winner) wins++;
  return wins / seeds;
};
const pct = (n: number) => `${Math.round(n * 100)}%`;
const show = (army: Army) => JSON.stringify(army);

/** What a player at each city level is expected to field. */
const GARRISON: Army[] = [{ militia: 4 }, { militia: 6, spearman: 6, archer: 4 }, { militia: 6, spearman: 10, archer: 8, shield: 6, cavalry: 2 }];
const STRIKE: Army[] = [{ militia: 7 }, { militia: 8, spearman: 8, archer: 5 }, { spearman: 12, archer: 10, shield: 8, cavalry: 4, siege_tower: 1 }];

function tune(label: string, bot: Army, play: (bot: Army, k: number, seeds?: number) => number): Army {
  let best = bot, bestGap = 9;
  for (let k = 0.3; k <= 2.51; k += 0.1) { const candidate = scale(bot, k), gap = Math.abs(play(candidate, 1, 120) - TARGET); if (gap < bestGap - 1e-9) { bestGap = gap; best = candidate; } }
  // Then nudge one unit type at a time: whole-army scaling moves in steps that are too coarse for small armies.
  for (let round = 0; round < 8 && bestGap > 0.03; round++) {
    let improved = false;
    for (const u of UNIT_IDS) for (const delta of [-1, 1]) {
      if (!best[u] || best[u]! + delta < 1) continue;
      const candidate = { ...best, [u]: best[u]! + delta }, gap = Math.abs(play(candidate, 1, 200) - TARGET);
      if (gap < bestGap - 0.01) { bestGap = gap; best = candidate; improved = true; }
    }
    if (!improved) break;
  }
  console.log(`${label}\n  now ${show(bot)}: ${pct(play(bot, 1))} (player -25%: ${pct(play(bot, 0.75))}, +25%: ${pct(play(bot, 1.25))})\n  suggest ${show(best)}: ${pct(play(best, 1))} (-25%: ${pct(play(best, 0.75))}, +25%: ${pct(play(best, 1.25))})`);
  return best;
}

const raidArmies = RAIDS.levels.map((level, i) => tune(`Raid ${i + 1} ${level.name}`, level.army, (bot, k, seeds) =>
  rate({ defenders: squads(scale(GARRISON[i], k)), attackers: squads(bot), gateHp: WALLS[i].gateHp, cover: WALLS[i].cover, ram: level.ram, ladders: level.ladders, exposedCivilians: 0 }, 'defender', seeds)));
// The second camp of each level is the harder one: it is tuned against a force 30% larger.
const campArmies = (campsJson as unknown as CampDef[]).map((camp, index) => tune(`Camp ${camp.name} (L${camp.level})`, camp.army, (bot, k, seeds) => {
  const force = scale(STRIKE[camp.level - 1], k * (index % 2 ? 1.3 : 1)), infantry = (force.militia ?? 0) + (force.spearman ?? 0) + (force.shield ?? 0);
  return rate({ defenders: squads(bot), attackers: squads(force), gateHp: camp.gateHp, cover: camp.cover, ram: camp.level >= 2, ladders: Math.max(1, Math.min(3, Math.floor(infantry / 6))), exposedCivilians: 0 }, 'attacker', seeds);
}));

if (process.argv.includes('--write')) {
  const save = (path: string, edit: (data: any) => void) => { const data = JSON.parse(readFileSync(path, 'utf8')); edit(data); writeFileSync(path, `${JSON.stringify(data, null, 1)}\n`); };
  save('src/data/raids.json', (data) => data.levels.forEach((level: { army: Army }, i: number) => { level.army = raidArmies[i]; }));
  save('src/api/mock/camps.json', (data) => data.forEach((camp: { army: Army }, i: number) => { camp.army = campArmies[i]; }));
  console.log('Saved.');
}

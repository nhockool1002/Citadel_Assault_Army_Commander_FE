import { describe, expect, it } from 'vitest';
import { COLOURS, DIFFICULTIES } from '../src/rts/data';
import { MAPS, makeMap, WATER, FOREST } from '../src/rts/map';
import { BUILDING, UNIT, createWorld, findPath, hashWorld, step, type Setup, type World } from '../src/rts/sim';

const setup = (mapIndex: number, bots: Array<[number, (typeof DIFFICULTIES)[number]]>, seed = 7): Setup => ({
  map: makeMap(MAPS[mapIndex]), seed, startGold: 1000, startWood: 600,
  slots: bots.map(([team, bot], i) => ({ name: `Bot ${i + 1}`, team, colour: COLOURS[i].hex, bot })),
});
const run = (w: World, ticks: number) => { for (let i = 0; i < ticks && !w.winner; i++) step(w, []); return w; };

describe('battlefields', () => {
  it('builds all fifteen, each with its starts joined to the middle by land or bridge', () => {
    expect(MAPS).toHaveLength(15);
    for (const spec of MAPS) {
      const map = makeMap(spec), w = createWorld({ map, seed: 1, startGold: 0, startWood: 0, slots: [] });
      expect(map.starts).toHaveLength(spec.players);
      const water = map.tiles.filter((t) => t === WATER).length / map.tiles.length, forest = map.tiles.filter((t) => t === FOREST).length / map.tiles.length;
      expect(water, spec.id).toBeLessThan(0.35); expect(forest, spec.id).toBeGreaterThan(0.03); expect(forest, spec.id).toBeLessThan(0.5);
      const c = Math.floor(map.w / 2);
      for (const s of map.starts) {
        const path = findPath(w, s.x + 0.5, s.y + 5.5, c, c, 3, 3, 60000), end = path.slice(-2);
        expect(Math.hypot(end[0] - c, end[1] - c), `${spec.id} start ${s.x},${s.y}`).toBeLessThan(6);
      }
      expect(map.mines.length).toBeGreaterThanOrEqual(spec.players * 2);
    }
  });
});

describe('the battle', () => {
  it('plays the same way twice from the same seed', () => {
    const a = run(createWorld(setup(0, [[1, 'hard'], [2, 'normal']])), 3000), b = run(createWorld(setup(0, [[1, 'hard'], [2, 'normal']])), 3000);
    expect(hashWorld(a)).toBe(hashWorld(b));
    expect(hashWorld(run(createWorld(setup(0, [[1, 'hard'], [2, 'normal']], 8)), 3000))).not.toBe(hashWorld(a));
  });
  it('bots build a base, gather, raise an army and one of them wins', () => {
    const w = createWorld(setup(0, [[1, 'brutal'], [2, 'easy']]));
    run(w, 4000);
    const p1 = w.players[1];
    expect(p1.stats.goldGathered).toBeGreaterThan(1500); expect(p1.stats.woodGathered).toBeGreaterThan(100);
    expect(w.ents.filter((e) => e.owner === 1 && e.kind === BUILDING).length).toBeGreaterThanOrEqual(4);
    expect(w.ents.filter((e) => e.owner === 1 && e.kind === UNIT).length).toBeGreaterThan(12);
    run(w, 40000);
    expect(w.winner, `tick ${w.tick}`).toBe(1);
  }, 120000);
  it('carries thirteen sides at once', () => {
    const w = createWorld(setup(14, Array.from({ length: 13 }, (_, i) => [i + 1, DIFFICULTIES[i % 4]] as [number, (typeof DIFFICULTIES)[number]])));
    const t0 = Date.now(); run(w, 4000); const ms = (Date.now() - t0) / 4000;
    console.log('13 sides:', w.ents.length, 'things,', ms.toFixed(2), 'ms per tick; alive', w.players.filter((p) => p.id && p.alive).length);
    expect(w.players.filter((p) => p.id && p.alive).length).toBeGreaterThan(6);
    expect(ms).toBeLessThan(25);
  }, 120000);
});

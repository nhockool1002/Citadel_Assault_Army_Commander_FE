import { describe, expect, it } from 'vitest';
import { COLOURS, DIFFICULTIES } from '../src/rts/data';
import { MAPS, makeMap, WATER, FOREST } from '../src/rts/map';
import { BUILDING, REBUILD_TICKS, RUIN, SPAN, UNIT, addUnit, buildBlocker, createWorld, findPath, hashWorld, step, type Setup, type World } from '../src/rts/sim';
import { fromSaved } from '../src/rts/map';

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

describe('upgrades', () => {
  it('a higher-level barracks trains faster and is sturdier', () => {
    const time = (level: number) => {
      const w = createWorld(setup(0, [[1, 'easy'], [2, 'easy']])); w.players[1].ai = null; w.players[2].ai = null; w.players[1].gold = 99999; w.players[1].wood = 99999;
      const spot = (type: 'house' | 'barracks') => { const s0 = w.map.starts[0]; for (let r = 4; r < 14; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (!buildBlocker(w, 1, type, s0.x + dx, s0.y + dy)) return { x: s0.x + dx, y: s0.y + dy }; throw new Error('no room'); };
      step(w, [{ p: 1, k: 'build', type: 'house', ...spot('house') }]); step(w, [{ p: 1, k: 'build', type: 'barracks', ...spot('barracks') }]);
      step(w, [{ p: 1, k: 'cheat', what: 'finish' }]); step(w, []);
      const b = w.ents.find((e) => e.owner === 1 && e.type === 'barracks')!;
      expect(b, 'barracks placed').toBeTruthy();
      for (let l = 1; l < level; l++) { step(w, [{ p: 1, k: 'upgrade', id: b.id }]); while (b.upgrade) step(w, []); }
      expect(b.level).toBe(level);
      const before = w.ents.filter((e) => e.type === 'spearman').length, t0 = w.tick;
      step(w, [{ p: 1, k: 'train', id: b.id, type: 'spearman' }]);
      while (w.ents.filter((e) => e.type === 'spearman').length === before && w.tick - t0 < 1000) step(w, []);
      return { ticks: w.tick - t0, hp: b.maxHp };
    };
    const one = time(1), three = time(3);
    expect(three.ticks).toBeLessThan(one.ticks * 0.75); expect(three.hp).toBeGreaterThan(one.hp);
  });
});

describe('walls and gates', () => {
  it('a gate lets its own team through and nobody else', () => {
    const w = createWorld(setup(0, [[1, 'easy'], [2, 'easy']])); w.players[1].ai = null; w.players[2].ai = null; w.players[1].gold = w.players[1].wood = 99999;
    const s0 = w.map.starts[0], y = s0.y + 9;
    // A wall right across the map in front of the first base, with one gate in it
    for (let x = 0; x < w.w; x++) { if (w.blocked[x * w.h + y]) continue; w.blocked[x * w.h + y] = x === s0.x ? 2 + w.players[1].team : 1; }
    const inside = [s0.x + 0.5, y - 2.5], outside = [s0.x, y + 3];
    const mine = findPath(w, inside[0], inside[1], outside[0], outside[1], 1, 1, 60000, w.players[1].team).slice(-2), theirs = findPath(w, inside[0], inside[1], outside[0], outside[1], 1, 1, 60000, w.players[2].team).slice(-2);
    expect(Math.hypot(mine[0] - outside[0], mine[1] - outside[1])).toBeLessThan(1.5);
    expect(theirs.length === 0 || theirs[1] < y).toBe(true);
  });
});

describe('bridges, stances and drawn maps', () => {
  it('a fallen bridge leaves piles that carts can build on again', () => {
    const w = createWorld(setup(1, [[1, 'easy'], [2, 'easy']])); w.players[1].ai = null; w.players[2].ai = null; w.players[1].wood = 9999;
    const bridge = w.ents.find((e) => e.kind === SPAN)!; expect(bridge).toBeTruthy();
    const tile = bridge.x * w.h + bridge.y; bridge.hp = 0; step(w, []);
    const ruin = w.ents.find((e) => e.kind === RUIN)!; expect(ruin).toBeTruthy(); expect(w.blocked[tile]).toBe(1);
    // a cart on the nearest bank
    let spot: [number, number] | null = null;
    for (let r = 1; r < 6 && !spot; r++) for (let x = ruin.x - r; x < ruin.x + ruin.w + r && !spot; x++) for (let y = ruin.y - r; y < ruin.y + ruin.h + r; y++) if (x > 0 && y > 0 && x < w.w && y < w.h && !w.blocked[x * w.h + y]) { spot = [x + 0.5, y + 0.5]; break; }
    const cart = addUnit(w, 1, 'cart', spot![0], spot![1]);
    step(w, [{ p: 1, k: 'repair', ids: [cart.id], target: ruin.id }]);
    for (let i = 0; i < REBUILD_TICKS + 400 && w.blocked[tile]; i++) step(w, []);
    expect(w.blocked[tile]).toBe(0); expect(w.ents.some((e) => e.kind === SPAN && e.x === bridge.x && e.y === bridge.y)).toBe(true); expect(w.ents.some((e) => e.kind === RUIN)).toBe(false);
  });
  it('troops told to hold do not give chase', () => {
    const w = createWorld(setup(0, [[1, 'easy'], [2, 'easy']])); w.players[1].ai = null; w.players[2].ai = null;
    const s0 = w.map.starts[0], guard = addUnit(w, 1, 'spearman', s0.x + 0.5, s0.y + 9.5), bait = addUnit(w, 2, 'archer', s0.x + 0.5, s0.y + 13.5);
    step(w, [{ p: 1, k: 'hold', ids: [guard.id] }, { p: 2, k: 'hold', ids: [bait.id] }]);
    for (let i = 0; i < 200; i++) step(w, []);
    expect(Math.hypot(guard.x - (s0.x + 0.5), guard.y - (s0.y + 9.5))).toBeLessThan(0.6);
  });
  it('a drawn map becomes a battlefield with its bridges found', () => {
    const n = 48, tiles = new Array(n * n).fill(0); for (let x = 0; x < n; x++) for (let y = 22; y < 26; y++) tiles[x * n + y] = x >= 20 && x < 23 ? 4 : 1;
    const map = fromSaved({ id: 'my_test', name: 'Thử', size: n, tiles: tiles.join(''), starts: [{ x: 24, y: 8 }, { x: 24, y: 40 }], mines: [{ x: 10, y: 8 }, { x: 10, y: 40 }], strays: [] });
    expect(map.bridges).toEqual([{ x: 20, y: 22, w: 3, h: 4, axis: 'y' }]);
    const w = createWorld({ map, seed: 1, startGold: 500, startWood: 500, slots: [{ name: 'A', team: 1, colour: '#fff', bot: 'normal' }, { name: 'B', team: 2, colour: '#000', bot: 'normal' }] });
    const path = findPath(w, 24.5, 14.5, 24, 34, 1, 1, 60000, 1).slice(-2); expect(Math.hypot(path[0] - 24.5, path[1] - 34.5)).toBeLessThan(1.5);
    for (let i = 0; i < 1500; i++) step(w, []);
    expect(w.players[1].stats.goldGathered).toBeGreaterThan(300);
  });
});

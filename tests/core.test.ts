import { describe, expect, it } from 'vitest';
import { armySize, train, trainBlocker, unitStats, upgradeUnit } from '../src/game/army';
import { buildBlocker, speedUp, startBuild, startUpgrade, upgradeBlocker } from '../src/game/buildings';
import { BUILDINGS, RAIDS, UNITS } from '../src/game/data';
import { battleInput, beginRaid, finishRaid, raidDue } from '../src/game/raid';
import { assignJob, createInitialState, housingCapacity, population, tick, yieldPerMinute, type GameState } from '../src/game/state';
import { simulate, type BattleInput } from '../src/sim/battle';

const T0 = new Date(2026, 11, 24, 10, 0, 0).getTime();
const SEC = 1000, MIN = 60000;
const rich = (): GameState => { const s = createInitialState(T0); s.treasury = 50000; s.resources = { food: 5000, wood: 5000, stone: 5000 }; return s; };

describe('buildings', () => {
  it('charges the cost, takes time to build, and only then adds housing', () => {
    const s = rich(), before = housingCapacity(s);
    const house = startBuild(s, 'house', 2, 2, T0)!;
    expect(s.treasury).toBe(50000 - BUILDINGS.house.levels[0].cost.gold!);
    expect(housingCapacity(s)).toBe(before);
    tick(s, T0 + BUILDINGS.house.levels[0].buildSec * SEC);
    expect(house.fresh).toBe(false);
    expect(housingCapacity(s)).toBe(before + 5);
  });

  it('keeps other buildings at or below the leader hall level', () => {
    const s = rich(), house = s.buildings.find((b) => b.type === 'house')!, hall = s.buildings.find((b) => b.type === 'leader_hall')!;
    expect(upgradeBlocker(s, house, T0)).toBe('Cần nâng cấp nhà lãnh đạo trước');
    expect(startUpgrade(s, hall.id, T0)).toBe(true);
    tick(s, T0 + BUILDINGS.leader_hall.levels[1].buildSec * SEC);
    expect(hall.level).toBe(2);
    expect(upgradeBlocker(s, house, T0 + 11 * MIN)).toBeNull();
  });

  it('refuses a build the player cannot afford or has too many of', () => {
    const s = createInitialState(T0);
    s.treasury = 0;
    expect(buildBlocker(s, 'house')).toBe('Không đủ vàng');
    const r = rich();
    startBuild(r, 'barracks', 0, 0, T0);
    expect(buildBlocker(r, 'barracks')).toBe('Đã đạt số lượng tối đa');
  });

  it('lets a speed-up item cut five minutes off a build', () => {
    const s = rich();
    const b = startBuild(s, 'barracks', 0, 0, T0)!; // 120 s
    expect(speedUp(s, b.id, T0 + SEC)).toBe(true);
    expect(b.fresh).toBe(false);
    expect(s.inventory.speedup_5m).toBe(1);
  });
});

describe('citizens', () => {
  it('moves people between jobs and changes what the city produces', () => {
    const s = createInitialState(T0), wood = yieldPerMinute(s, 'wood');
    expect(assignJob(s, 'lumberjack', 1)).toBe(false); // nobody idle
    expect(assignJob(s, 'fisher', -1)).toBe(true);
    expect(assignJob(s, 'lumberjack', 1)).toBe(true);
    expect(yieldPerMinute(s, 'wood')).toBeGreaterThan(wood);
    expect(population(s)).toBe(8);
  });

  it('grows the population until the houses are full', () => {
    const s = createInitialState(T0);
    tick(s, T0 + 60 * MIN);
    expect(population(s)).toBe(housingCapacity(s));
    expect(s.idle).toBe(housingCapacity(s) - 8);
  });
});

describe('army', () => {
  it('needs a barracks, trains in sequence and unlocks units by barracks level', () => {
    const s = rich();
    expect(trainBlocker(s, 'militia')).toBe('Cần xây nhà luyện binh');
    startBuild(s, 'barracks', 0, 0, T0);
    tick(s, T0 + 2 * MIN);
    expect(trainBlocker(s, 'archer')).toBe('Cần nhà luyện binh cấp 2');
    const size = armySize(s), t = T0 + 2 * MIN, gold = s.treasury;
    s.idle = 3;
    expect(trainBlocker(s, 'spearman')).toBe('Cần 5 dân chưa có việc');
    s.idle = 7;
    const people = population(s);
    expect(train(s, 'spearman', t)).toBe(true); // one order: five soldiers, five citizens, five times the price
    expect(s.idle).toBe(2);
    expect(population(s)).toBe(people - 5);
    expect(s.treasury).toBe(gold - 5 * UNITS.spearman.cost.gold!);
    expect(trainBlocker(s, 'spearman')).toBe('Hàng đợi luyện binh đã đầy'); // a level 1 barracks holds five
    tick(s, t + UNITS.spearman.trainSec * SEC);
    expect(armySize(s)).toBe(size + 1);
    tick(s, t + 5 * UNITS.spearman.trainSec * SEC);
    expect(armySize(s)).toBe(size + 5);
  });

  it('makes upgraded units stronger', () => {
    const s = rich();
    startBuild(s, 'barracks', 0, 0, T0); tick(s, T0 + 2 * MIN);
    expect(upgradeUnit(s, 'militia')).toBe(false); // barracks level 1 cannot train past level 1
    expect(unitStats('militia', 2).hp).toBeGreaterThan(unitStats('militia', 1).hp);
  });
});

describe('battle simulation', () => {
  const input: BattleInput = { seed: 12345, defenders: [{ unit: 'militia', level: 1, count: 6 }, { unit: 'archer', level: 1, count: 3 }], attackers: [{ unit: 'militia', level: 1, count: 8 }, { unit: 'archer', level: 1, count: 3 }], gateHp: 300, cover: 0.5, ram: true, ladders: 1, exposedCivilians: 2 };

  it('is deterministic: the same input gives the same battle, event for event', () => {
    expect(JSON.stringify(simulate(input))).toBe(JSON.stringify(simulate(input)));
  });

  it('changes with the seed and always names a winner', () => {
    const a = simulate(input), b = simulate({ ...input, seed: 54321 });
    expect(JSON.stringify(a.events)).not.toBe(JSON.stringify(b.events));
    expect(a.events[a.events.length - 1].kind).toBe('end');
    expect(['defender', 'attacker']).toContain(a.winner);
  });

  it('gives the starting garrison roughly a 70% chance against the first bandits', () => {
    const s = createInitialState(T0), base = battleInput(s);
    let wins = 0;
    for (let seed = 1; seed <= 400; seed++) if (simulate({ ...base, seed }).winner === 'defender') wins++;
    expect(wins / 400).toBeGreaterThan(0.5);
    expect(wins / 400).toBeLessThan(0.8);
  });
});

describe('raids', () => {
  it('falls due on schedule and applies the outcome exactly once', () => {
    const s = createInitialState(T0);
    expect(raidDue(s, T0)).toBe(false);
    const at = s.shieldUntil + RAIDS.firstAfterMin * MIN; // bots wait out the newcomer's shield
    expect(raidDue(s, at)).toBe(true);
    const battle = beginRaid(s, at)!, treasury = s.treasury, army = armySize(s);
    const report = finishRaid(s, at + MIN)!;
    expect(report.won).toBe(battle.winner === 'defender');
    expect(armySize(s)).toBe(army - Object.values(report.lost).reduce((a, b) => a + b, 0));
    if (report.won) expect(s.treasury).toBe(treasury + report.loot.gold); else expect(s.treasury).toBe(treasury - report.penalty.gold);
    expect(finishRaid(s, at + 2 * MIN)).toBeNull();
    expect(s.raid.nextAt).toBeGreaterThan(at + MIN);
  });
});

import { saying, sayingCount } from '../src/game/sayings';
import { plant, plantBlocker, PLANTS } from '../src/game/decor';
import { createInitialState as freshState } from '../src/game/state';

describe('sayings and plants', () => {
  it('has thousands of different remarks for every kind of speaker', () => {
    for (const who of ['soldier', 'idle', 'fisher', 'farmer', 'hunter', 'lumberjack', 'mason'] as const) {
      expect(sayingCount(who)).toBeGreaterThanOrEqual(5000);
      expect(new Set(Array.from({ length: 300 }, () => saying(who))).size).toBeGreaterThan(200);
    }
  });
  it('sells a tree for gold and plants it where asked', () => {
    const s = freshState(0); s.treasury = PLANTS.tree_blossom.price;
    expect(plant(s, 'tree_blossom', 30, 31)).toMatchObject({ kind: 'tree_blossom', x: 30, y: 31 });
    expect(s.treasury).toBe(0); expect(s.decor).toHaveLength(1);
    expect(plantBlocker(s, 'bush')).toMatch(/Thiếu/);
  });
});

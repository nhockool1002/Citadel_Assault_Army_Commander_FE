import { describe, expect, it } from 'vitest';
import { createMockApi } from '../src/api/mock';
import { startBuild } from '../src/game/buildings';
import { PVP } from '../src/game/data';
import { DEV_ACTIONS } from '../src/game/dev';
import { applyAttack, attackBlocker, cityPower, pvpInput, pvpLoot, resolvePvp, trophyChange, type Rival } from '../src/game/pvp';
import { createInitialState, housingCapacity, population } from '../src/game/state';

const T0 = new Date(2026, 11, 24, 10, 0, 0).getTime();
const memory = () => { const data = new Map<string, string>(); return { get: async (k: string) => data.get(k) ?? null, set: async (k: string, v: string) => { data.set(k, v); } }; };
const rival = (over: Partial<Rival> = {}): Rival => ({ id: 'r', name: 'Lý', cityName: 'Thành', level: 1, power: 10, trophies: 100, colours: { flag: 'azure', uniform: 'jade', emblem: 'sun' }, shieldUntil: 0, ...over });

describe('player against player', () => {
  it('cannot hit a shielded city, the same city twice in a row, or with troops not at home', () => {
    const s = createInitialState(T0);
    expect(attackBlocker(s, { militia: 2 }, rival({ shieldUntil: T0 + 1000 }), 0, T0)).toBe('Thành này đang có khiên');
    expect(attackBlocker(s, { militia: 2 }, rival(), T0 - 60000, T0)).toBe('Vừa đánh thành này, chờ thêm');
    expect(attackBlocker(s, { militia: 99 }, rival(), 0, T0)).toBe('Không đủ quân');
    expect(attackBlocker(s, { militia: 2 }, rival(), 0, T0)).toBeNull();
  });

  it('takes a fifth of the stores, but only what the survivors can carry', () => {
    expect(pvpLoot({ gold: 1000, food: 500, wood: 0, stone: 0 }, 100)).toEqual({ gold: 200, food: 100, wood: 0, stone: 0 });
    const few = pvpLoot({ gold: 1000, food: 1000, wood: 1000, stone: 1000 }, 2);
    expect(few.gold + few.food + few.wood + few.stone).toBeLessThanOrEqual(2 * PVP.carryPerSoldier);
  });

  it('pays more trophies for beating a higher-ranked city, within fixed bounds', () => {
    expect(trophyChange(100, 500).win).toBeGreaterThan(trophyChange(500, 100).win);
    expect(trophyChange(0, 99999).win).toBe(PVP.trophies.winMax);
    expect(trophyChange(99999, 0).win).toBe(PVP.trophies.winMin);
  });

  it('settles an attack on the attacker: losses, loot, trophies, and the end of the shield', () => {
    const s = createInitialState(T0); s.army.units.spearman = 30;
    const defence = { wallLevel: 1, gateHp: 200, army: [{ unit: 'militia' as const, level: 1, count: 2 }], stores: { gold: 500, food: 100, wood: 100, stone: 100 }, exposedCivilians: 0 };
    const outcome = resolvePvp(pvpInput([{ unit: 'spearman', level: 1, count: 30 }], 0, defence, 99), defence.stores, 0, 100);
    expect(outcome.won).toBe(true);
    const gold = s.treasury;
    applyAttack(s, outcome, T0 + 1000);
    expect(s.treasury).toBe(gold + outcome.loot.gold);
    expect(s.trophies).toBe(outcome.trophies.win);
    expect(s.shieldUntil).toBeLessThanOrEqual(T0 + 1000);
    expect(s.army.units.spearman).toBe(30 - (outcome.attackerLost.spearman ?? 0));
  });

  it('mock world: scout, attack, see the rival weakened and shielded, and climb the ranking', async () => {
    const api = createMockApi(memory()), session = await api.register({ username: 'kang', email: 'k@e.co', password: 'secret1' });
    const s = createInitialState(Date.now()); s.army.units.spearman = 40; s.army.units.archer = 10; s.identityLocked = true;
    await api.saveCity(session, s);
    const rivals = await api.listRivals(session);
    expect(rivals.length).toBeGreaterThan(3);
    const weakest = [...rivals].sort((a, b) => a.power - b.power)[0], scout = await api.scoutPlayer(session, weakest.id);
    expect(scout.army.length).toBeGreaterThan(0);
    const attack = await api.attackPlayer(session, weakest.id, { spearman: 40, archer: 10 });
    expect(attack.winner).toBe('attacker');
    expect(attack.state.treasury).toBe(s.treasury + attack.loot.gold);
    expect(attack.state.trophies).toBe(attack.trophies);
    expect((await api.loadCity(session))!.trophies).toBe(attack.trophies); // the server's copy changed, not just the reply
    const after = (await api.listRivals(session)).find((r) => r.id === weakest.id)!;
    expect(after.shieldUntil).toBeGreaterThan(Date.now());
    await expect(api.attackPlayer(session, weakest.id, { spearman: 1 })).rejects.toMatchObject({ code: 'CITADEL_PVP_NOT_ALLOWED' });
    const ranking = await api.ranking(session);
    expect(ranking.me.trophies).toBe(attack.trophies);
    expect(ranking.reports[0]).toMatchObject({ role: 'attack', won: true, rivalName: weakest.name });
    expect(ranking.top.map((e) => e.trophies)).toEqual([...ranking.top.map((e) => e.trophies)].sort((a, b) => b - a));
  });
});

describe('development shortcuts', () => {
  const run = (id: string, s = createInitialState(T0), at = T0) => ({ s, message: DEV_ACTIONS.find((a) => a.id === id)!.run(s, at) });

  it('each does what its label says, and every one explains itself', () => {
    expect(DEV_ACTIONS.map((a) => a.id)).toEqual(['gold', 'wood', 'stone', 'army', 'people', 'finish']);
    const stocked = run('wood').s; run('stone', stocked);
    expect([stocked.resources.wood, stocked.resources.stone]).toEqual([80 + 9999, 30 + 9999]);
    expect(DEV_ACTIONS.every((a) => a.tip.length > 20)).toBe(true);
    expect(run('gold').s.treasury).toBe(createInitialState(T0).treasury + 9999);
    const before = cityPower(createInitialState(T0)), army = run('army').s;
    expect(Object.values(army.army.units).reduce((a, b) => a + b, 0)).toBe(104);
    expect(cityPower(army)).toBeGreaterThan(before);
    const crowd = run('people').s;
    expect(population(crowd)).toBe(108);
  });

  it('finishes everything under construction at once', () => {
    const s = createInitialState(T0); s.treasury = 9999; s.resources = { food: 999, wood: 999, stone: 999 };
    const beds = housingCapacity(s), house = startBuild(s, 'house', 2, 2, T0)!;
    expect(run('finish', s, T0 + 1000).message).toContain('1 công trình');
    expect(house.fresh).toBe(false);
    expect(housingCapacity(s)).toBe(beds + 5);
    expect(run('finish', s, T0 + 2000).message).toBe('Không có gì đang xây hay đang luyện');
  });
});

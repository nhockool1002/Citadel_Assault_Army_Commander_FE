import { describe, expect, it } from 'vitest';
import campsJson from '../src/api/mock/camps.json';
import { armySize, train, trainBlocker } from '../src/game/army';
import { startBuild } from '../src/game/buildings';
import { applyGrants, buyPremium, chooseIdentity, expandBlocker, expandLand, identityBlocker, landTiles } from '../src/game/city';
import { BUILDINGS, LANDS, RAIDS, UNITS } from '../src/game/data';
import { assaultDue, beginAssault, expeditionBlocker, finishAssault, forecastAssault, sendExpedition, type CampDef } from '../src/game/expedition';
import { beginRaid, finishRaid, forecastRaid, raidDue } from '../src/game/raid';
import { claimTutorial, tutorialProgress, tutorialReady, tutorialStep } from '../src/game/tutorial';
import { createMockApi } from '../src/api/mock';
import { validateLogin, validateRegister } from '../src/api/validate';
import { collectTax } from '../src/game/state';
import { createInitialState, tick, type GameState } from '../src/game/state';
import { simulate, type BattleInput } from '../src/sim/battle';

const T0 = new Date(2026, 11, 24, 10, 0, 0).getTime();
const SEC = 1000, MIN = 60000, HOUR = 60 * MIN;
const camps = campsJson as unknown as CampDef[];
const rich = (): GameState => { const s = createInitialState(T0); s.treasury = 50000; s.resources = { food: 5000, wood: 5000, stone: 5000 }; return s; };

describe('bot raids and the shield', () => {
  it('never come during the first 24 hours, then come on their own', () => {
    const s = createInitialState(T0);
    expect(raidDue(s, T0 + 23 * HOUR + 59 * MIN)).toBe(false);
    expect(raidDue(s, T0 + 24 * HOUR + RAIDS.firstAfterMin * MIN)).toBe(true);
  });

  it('keeps the next raid outside the shield even when the player calls one in early', () => {
    const s = createInitialState(T0);
    beginRaid(s, T0 + MIN); finishRaid(s, T0 + 2 * MIN);
    expect(s.raid.nextAt).toBeGreaterThan(s.shieldUntil);
  });
});

describe('expeditions', () => {
  it('take the troops out of the city, fight on arrival, and bring survivors and loot home', () => {
    const s = rich(), camp = camps[0];
    s.army.units.militia = 12;
    expect(expeditionBlocker(s, camp, {}, T0)).toBe('Chọn ít nhất một lính');
    expect(sendExpedition(s, camp, { militia: 10 }, T0)).toBe(true);
    expect(armySize(s)).toBe(2);
    expect(assaultDue(s, T0 + SEC)).toBe(false);
    const arrive = T0 + camp.marchSec * SEC;
    expect(assaultDue(s, arrive)).toBe(true);
    const battle = beginAssault(s)!, report = finishAssault(s, arrive)!;
    expect(report.won).toBe(battle.winner === 'attacker');
    expect(finishAssault(s, arrive)).toBeNull();
    const lost = Object.values(report.lost).reduce((a, b) => a + b, 0), treasury = s.treasury;
    tick(s, arrive + camp.marchSec * SEC - SEC);
    expect(armySize(s)).toBe(2); // still on the road
    tick(s, arrive + camp.marchSec * SEC);
    expect(s.expedition).toBeNull();
    expect(armySize(s)).toBe(12 - lost);
    expect(s.treasury).toBe(treasury + report.loot.gold);
    if (report.won) expect(expeditionBlocker(s, camp, { militia: 1 }, arrive + camp.marchSec * SEC)).toBe('Trại vừa bị hạ, chưa dựng lại');
  });

  it('refuses a second expedition while one is out, and more troops than are home', () => {
    const s = rich();
    expect(expeditionBlocker(s, camps[0], { militia: 99 }, T0)).toBe('Không đủ quân');
    sendExpedition(s, camps[0], { militia: 2 }, T0);
    expect(expeditionBlocker(s, camps[1], { militia: 1 }, T0)).toBe('Quân đang xuất chinh');
  });

  it('gives the reference strike force a fair but not certain win at every camp', () => {
    const forces = [{ militia: 7 }, { militia: 8, spearman: 8, archer: 5 }, { spearman: 12, archer: 10, shield: 8, cavalry: 4, siege_tower: 1 }];
    camps.forEach((camp, index) => {
      const k = index % 2 ? 1.3 : 1, force = Object.entries(forces[camp.level - 1]).map(([unit, n]) => ({ unit: unit as keyof typeof UNITS, level: 1, count: Math.max(1, Math.round(n * k)) }));
      const infantry = force.reduce((n, q) => n + (UNITS[q.unit].kind === 'infantry' ? q.count : 0), 0);
      const input: Omit<BattleInput, 'seed'> = { defenders: Object.entries(camp.army).map(([unit, n]) => ({ unit: unit as keyof typeof UNITS, level: 1, count: n! })), attackers: force, gateHp: camp.gateHp, cover: camp.cover, ram: camp.level >= 2, ladders: Math.max(1, Math.min(3, Math.floor(infantry / 6))), exposedCivilians: 0 };
      let wins = 0;
      for (let seed = 1; seed <= 150; seed++) if (simulate({ ...input, seed: seed * 104729 }).winner === 'attacker') wins++;
      expect(wins / 150, camp.name).toBeGreaterThan(0.5);
      expect(wins / 150, camp.name).toBeLessThan(0.92);
    });
  });
});

describe('new units', () => {
  it('need their own building: a stable for cavalry, a workshop for engines', () => {
    const s = rich();
    startBuild(s, 'barracks', 0, 0, T0); tick(s, T0 + BUILDINGS.barracks.levels[0].buildSec * SEC);
    expect(trainBlocker(s, 'cavalry')).toBe('Cần chuồng ngựa cấp 1');
    expect(trainBlocker(s, 'cannon')).toBe('Cần xưởng khí cụ cấp 2');
    const t1 = T0 + 10 * MIN;
    startBuild(s, 'stable', 9, 0, t1); tick(s, t1 + BUILDINGS.stable.levels[0].buildSec * SEC);
    expect(train(s, 'cavalry', t1 + 10 * MIN)).toBe(true);
  });

  it('cannons break a gate that bare hands cannot, and a siege tower helps storm the wall', () => {
    const wins = (attackers: BattleInput['attackers']) => {
      let n = 0;
      for (let seed = 1; seed <= 120; seed++) if (simulate({ seed: seed * 31337, defenders: [{ unit: 'spearman', level: 1, count: 6 }, { unit: 'archer', level: 1, count: 3 }], attackers, gateHp: 900, cover: 0.4, ram: false, ladders: 1, exposedCivilians: 0 }).winner === 'attacker') n++;
      return n;
    };
    const plain = wins([{ unit: 'spearman', level: 1, count: 12 }]);
    expect(wins([{ unit: 'spearman', level: 1, count: 12 }, { unit: 'cannon', level: 1, count: 2 }])).toBeGreaterThan(plain);
    expect(wins([{ unit: 'spearman', level: 1, count: 12 }, { unit: 'siege_tower', level: 1, count: 1 }])).toBeGreaterThan(plain);
  });
});

describe('land and colours', () => {
  it('expands in steps of 4, 8, 12, 16 tiles once hall, barracks and treasury allow', () => {
    expect(LANDS.map((l) => l.tiles)).toEqual([4, 8, 12, 16]);
    const s = rich();
    expect(expandBlocker(s)).toBe('Cần nhà luyện binh cấp 1');
    startBuild(s, 'barracks', 0, 0, T0); tick(s, T0 + BUILDINGS.barracks.levels[0].buildSec * SEC);
    const before = s.treasury;
    expect(expandLand(s)).toBe(true);
    expect(landTiles(s)).toBe(4);
    expect(s.treasury).toBe(before - LANDS[0].cost.gold!);
    expect(expandBlocker(s)).toBe('Cần nhà lãnh đạo cấp 2');
    s.treasury = 100;
    const poor = createInitialState(T0);
    startBuild(Object.assign(poor, { treasury: 700, resources: { food: 500, wood: 500, stone: 500 } }), 'barracks', 0, 0, T0); tick(poor, T0 + 5 * MIN);
    expect(expandBlocker(poor)).toBe(`Ngân khố cần có ${LANDS[0].treasury} vàng`);
  });

  it('makes the first banner choice free and final; a change needs a token bought with Kim ngân', () => {
    const s = createInitialState(T0);
    expect(s.identityLocked).toBe(false);
    expect(identityBlocker(s, { flag: 'jade', uniform: '', emblem: 'sun' })).toBe('Chọn đủ hình trên cờ, màu cờ và màu quân phục');
    expect(chooseIdentity(s, { flag: 'jade', uniform: 'azure', emblem: 'sun' })).toBe(true);
    expect(s.identityLocked).toBe(true);
    expect(chooseIdentity(s, { flag: 'rose', uniform: 'azure', emblem: 'moon' })).toBe(false);
    expect(s.colours).toEqual({ flag: 'jade', uniform: 'azure', emblem: 'sun' });
    expect(buyPremium(s, 'identity_token')).toBe(false); // no Kim ngân yet
    expect(applyGrants(s, [{ id: 'gift-1', kimNgan: 80, reason: 'Quà admin' }]).length).toBe(1);
    expect(applyGrants(s, [{ id: 'gift-1', kimNgan: 80, reason: 'Quà admin' }]).length).toBe(0); // counted once
    expect(buyPremium(s, 'identity_token')).toBe(true);
    expect(s.kimNgan).toBe(30);
    expect(chooseIdentity(s, { flag: 'rose', uniform: 'azure', emblem: 'moon' })).toBe(true);
    expect(s.inventory.identity_token).toBe(0);
    expect(s.colours.emblem).toBe('moon');
  });
});

describe('newcomer guide and forecasts', () => {
  it('walks one step at a time and pays out only when the goal is met', () => {
    const s = createInitialState(T0);
    expect(tutorialStep(s)!.id).toBe('tax');
    expect(claimTutorial(s)).toBeNull();
    tick(s, T0 + 5 * MIN); collectTax(s);
    expect(tutorialReady(s)).toBe(true);
    const gold = s.treasury;
    expect(claimTutorial(s)!.id).toBe('tax');
    expect(s.treasury).toBe(gold + 50);
    expect(tutorialStep(s)!.id).toBe('house');
    expect(tutorialProgress(s, tutorialStep(s)!)).toBe(3); // three houses to start with, the fourth is the goal
  });

  it('estimates a battle without changing anything, and more troops never look worse', () => {
    const s = rich(), before = JSON.stringify(s);
    const few = forecastAssault(s, camps[0], { militia: 3 }), many = forecastAssault(s, camps[0], { militia: 12 });
    expect(many).toBeGreaterThan(few);
    expect(forecastRaid(s)).toBeGreaterThan(0);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('mock backend', () => {
  const memory = () => { const data = new Map<string, string>(); return { get: async (k: string) => data.get(k) ?? null, set: async (k: string, v: string) => { data.set(k, v); } }; };

  it('registers once, refuses duplicates and wrong passwords, and keeps one city per account', async () => {
    const store = memory(), api = createMockApi(store);
    expect(await api.resume()).toBeNull();
    const first = await api.register({ username: 'kang', email: 'Kang@Example.com', password: 'secret1' });
    expect(first.firstLogin).toBe(true);
    expect(first.account.displayName).toBe('kang');
    expect(await api.loadCity(first)).toBeNull();
    const s = createInitialState(T0); s.treasury = 4321; s.identityLocked = true;
    await api.saveCity(first, s);
    await expect(api.register({ username: 'KANG', email: 'other@example.com', password: 'secret1' })).rejects.toMatchObject({ code: 'CITADEL_AUTH_USERNAME_TAKEN', status: 409 });
    await expect(api.register({ username: 'kang2', email: 'kang@example.com', password: 'secret1' })).rejects.toMatchObject({ code: 'CITADEL_AUTH_EMAIL_TAKEN' });
    await expect(api.login({ login: 'kang', password: 'wrong-one' })).rejects.toMatchObject({ code: 'CITADEL_AUTH_BAD_CREDENTIALS', status: 401 });
    expect(JSON.stringify([...(await store.get('citadel-assault.accounts') ?? '')].join(''))).not.toContain('secret1'); // never stored as typed
    const again = await api.login({ login: 'kang@example.com', password: 'secret1' });
    expect(again.firstLogin).toBe(false); // the banner is already chosen
    expect((await api.loadCity(again))!.treasury).toBe(4321);
    expect((await api.resume())!.playerId).toBe(first.playerId);
    const other = await api.register({ username: 'linh', email: 'linh@example.com', password: 'secret2' });
    expect(await api.loadCity(other)).toBeNull(); // a second account starts with its own empty city
    // Development reset: the account stays, everything it owned is gone.
    await api.resetPlayer(again);
    expect(await api.loadCity(again)).toBeNull();
    expect((await api.login({ login: 'kang', password: 'secret1' })).firstLogin).toBe(true);
    await api.logout(other);
    expect(await api.resume()).toBeNull();
    const input: BattleInput = { seed: 7, defenders: [{ unit: 'militia', level: 1, count: 4 }], attackers: [{ unit: 'militia', level: 1, count: 5 }], gateHp: 300, cover: 0.5, ram: false, ladders: 1, exposedCivilians: 0 };
    const real = simulate(input);
    expect((await api.submitBattle(again, { kind: 'raid', input, winner: real.winner, ticks: real.ticks })).accepted).toBe(true);
    expect((await api.submitBattle(again, { kind: 'raid', input, winner: real.winner === 'defender' ? 'attacker' : 'defender', ticks: real.ticks })).accepted).toBe(false);
  });

  it('checks sign-up fields on the device with the same limits as the backend', () => {
    expect(validateRegister({ username: 'kang_01', email: 'kang@example.com', password: 'secret1' })).toEqual({});
    const bad = validateRegister({ username: 'k!', email: 'not-an-email', password: '123', displayName: 'x'.repeat(25) });
    expect(Object.keys(bad).sort()).toEqual(['displayName', 'email', 'password', 'username']);
    expect(Object.keys(validateLogin({ login: '', password: '' })).sort()).toEqual(['login', 'password']);
  });
});

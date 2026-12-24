import { describe, expect, it } from 'vitest';
import { DAILY_QUESTS, NEWBIE_SHIELD_MS, OFFLINE_CAP_MS, TAX_STORE_CAP } from '../src/game/data';
import { claimQuest, collectTax, createInitialState, housingCapacity, population, questState, shieldRemaining, taxPerMinute, tick } from '../src/game/state';

const T0 = new Date(2026, 11, 24, 10, 0, 0).getTime();
const MIN = 60000;

describe('game state', () => {
  it('starts with a small population under a 24-hour shield', () => {
    const s = createInitialState(T0);
    expect(population(s)).toBe(8);
    expect(housingCapacity(s)).toBe(15);
    expect(shieldRemaining(s, T0)).toBe(NEWBIE_SHIELD_MS);
    expect(shieldRemaining(s, T0 + NEWBIE_SHIELD_MS + 1)).toBe(0);
  });

  it('accrues tax by elapsed time and gives the same result in one step or many', () => {
    const a = createInitialState(T0), b = createInitialState(T0);
    tick(a, T0 + 10 * MIN);
    for (let i = 1; i <= 10; i++) tick(b, T0 + i * MIN);
    expect(a.pendingTax).toBeCloseTo(taxPerMinute(a) * 10, 6);
    expect(b.pendingTax).toBeCloseTo(a.pendingTax, 6);
  });

  it('caps waiting tax and offline time', () => {
    const s = createInitialState(T0);
    tick(s, T0 + 30 * 24 * 60 * MIN);
    expect(s.pendingTax).toBe(TAX_STORE_CAP);
    expect(s.resources.food).toBeLessThanOrEqual(500);
    expect(OFFLINE_CAP_MS).toBeLessThan(24 * 60 * MIN);
  });

  it('collects whole gold into the treasury and counts towards quests', () => {
    const s = createInitialState(T0);
    tick(s, T0 + 10 * MIN);
    const got = collectTax(s);
    expect(got).toBe(Math.floor(taxPerMinute(s) * 10));
    expect(s.treasury).toBe(150 + got);
    expect(s.daily.counters.collectTax).toBe(1);
    expect(collectTax(s)).toBe(0);
  });

  it('lets a finished quest be claimed once and resets quests on a new day', () => {
    const s = createInitialState(T0), quest = DAILY_QUESTS.find((q) => q.id === 'collect_tax_3')!;
    for (let i = 1; i <= 3; i++) { tick(s, T0 + i * 5 * MIN); collectTax(s); }
    expect(questState(s, quest)).toBe('ready');
    const before = s.treasury;
    expect(claimQuest(s, quest.id)).toBe(true);
    expect(s.treasury).toBe(before + 60);
    expect(claimQuest(s, quest.id)).toBe(false);
    tick(s, T0 + 24 * 60 * MIN);
    expect(questState(s, quest)).toBe('open');
  });
});

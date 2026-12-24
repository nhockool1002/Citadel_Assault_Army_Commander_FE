import { describe, expect, it } from 'vitest';
import { BASELINE, COUNTRIES, WHOLE_MAP, eliteStats, gearStats } from '../src/modern/specials';

describe('each country\'s elite troop and signature equipment', () => {
  it('covers thirty countries, each with its own of both', () => {
    expect(COUNTRIES.length).toBe(30);
    expect(new Set(COUNTRIES.map(c => c.code)).size).toBe(30);
    expect(new Set(COUNTRIES.map(c => c.elite.name)).size).toBe(30);
    expect(new Set(COUNTRIES.map(c => c.gear.name)).size).toBe(30);
  });
  it('makes every elite troop stronger than ordinary infantry', () => {
    for (const c of COUNTRIES) { const s = eliteStats(c.elite); expect(s.hp, c.name).toBeGreaterThan(BASELINE.infantry.hp * 1.5); expect(s.damage, c.name).toBeGreaterThan(BASELINE.infantry.damage * 1.5); expect(s.range).toBeGreaterThan(BASELINE.infantry.range); }
  });
  it('makes every signature equipment beat the ordinary unit of its kind, within bounds', () => {
    for (const c of COUNTRIES) {
      const s = gearStats(c.gear), k = c.gear.kind;
      expect(s.cost, c.name).toBeGreaterThanOrEqual(1300); expect(s.cost, c.name).toBeLessThanOrEqual(5200); expect(s.limit, c.name).toBeGreaterThanOrEqual(1);
      if (k === 'tank') { expect(s.hp).toBeGreaterThan(BASELINE.tank.hp); expect(s.damage).toBeGreaterThan(BASELINE.tank.damage); }
      if (k === 'fighter' || k === 'stealth_fighter') { expect(s.damage, c.name).toBeGreaterThan(BASELINE.fighter.damage); expect(s.speed, c.name).toBeGreaterThanOrEqual(BASELINE.fighter.speed); }
      if (k === 'artillery') { expect(s.damage).toBeGreaterThan(BASELINE.artillery.damage); expect(s.range).toBeGreaterThan(BASELINE.artillery.range); }
      if (s.range === WHOLE_MAP) { expect(s.limit, c.name).toBe(1); expect(s.reload, c.name).toBeGreaterThanOrEqual(420); }
    }
  });
});

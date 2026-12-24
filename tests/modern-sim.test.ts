import { describe, expect, it } from 'vitest';
import { MODERN_MAPS } from '../src/modern/maps';
import { COLOURS, COUNTRIES, unitsOf } from '../src/modern/data';
import { botThink } from '../src/modern/ai';
import { apply, buildBlocker, createWorld, hashWorld, step, type Setup, type World } from '../src/modern/sim';

const setup = (n: number, codes: string[], nukes = false): Setup => ({ map: MODERN_MAPS.find(m => m.players === n)!, seed: 7, nukes, credits: 10000, players: codes.map((c, i) => ({ country: c, colour: COLOURS[i], team: i, bot: 'hard' as const })) });
const run = (w: World, ticks: number) => { for (let t = 0; t < ticks && w.winner < 0; t++) { for (const p of w.players) botThink(w, p.id); step(w); w.events = []; } };

describe('the modern battle', () => {
  it('gives every country its common units plus its own', () => {
    for (const c of COUNTRIES) { const u = unitsOf(c.code); expect(u.find(x => x.national === 'elite'), c.name).toBeTruthy(); expect(u.length).toBeGreaterThanOrEqual(30); }
    expect(unitsOf('vn').find(u => u.id === 'rifleman')!.cost).toBe(90);
  });
  it('starts each side with a headquarters vehicle that unfolds, and only lets it build near its own buildings and in order', () => {
    const w = createWorld({ ...setup(2, ['vn', 'us']), players: setup(2, ['vn', 'us']).players.map(p => ({ ...p, bot: null })) });
    const mcv = w.ents.find(e => e.owner === 0 && e.type === 'mcv')!;
    expect(buildBlocker(w, 0, 'power', Math.floor(mcv.x) + 3, Math.floor(mcv.y))).toBe('Cần Sở chỉ huy');
    apply(w, 0, { k: 'deploy', id: mcv.id }); step(w);
    const hq = w.ents.find(e => e.owner === 0 && e.type === 'hq')!; expect(hq).toBeTruthy();
    expect(buildBlocker(w, 0, 'barracks', hq.x + 5, hq.y)).toBe('Cần Nhà máy điện');
    expect(buildBlocker(w, 0, 'power', hq.x + 5, hq.y)).toBe('');
    expect(buildBlocker(w, 0, 'power', hq.x + 14, hq.y)).toMatch(/Quá xa|bị chắn/);
    expect(buildBlocker(w, 0, 'silo', hq.x + 5, hq.y)).toBe('Trận này không bật vũ khí hạt nhân');
  });
  it('lets bots build a base, mine, raise an army and fight until one wins, the same way every time', () => {
    const a = createWorld(setup(2, ['vn', 'de'])), b = createWorld(setup(2, ['vn', 'de']));
    run(a, 3000); run(b, 3000); expect(hashWorld(a)).toBe(hashWorld(b));
    expect(a.players[0].stats.built).toBeGreaterThanOrEqual(5); expect(a.players[0].stats.mined).toBeGreaterThan(0); expect(a.players[0].stats.trained).toBeGreaterThan(5);
    run(a, 40000); expect(a.winner).toBeGreaterThanOrEqual(0);
  }, 120000);
  it('carries thirty countries on one map', () => {
    const w = createWorld(setup(30, COUNTRIES.map(c => c.code))); const t0 = Date.now(); run(w, 2400);
    expect(w.players.filter(p => p.stats.built >= 3).length).toBe(30); console.log('30 sides:', ((Date.now() - t0) / 2400).toFixed(2), 'ms per tick,', w.ents.length, 'things');
  }, 120000);
});

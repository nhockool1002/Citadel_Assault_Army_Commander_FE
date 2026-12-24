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

import { addBuilding, addUnit, canHit, walkable, findPath } from '../src/modern/sim';
import { supportOf } from '../src/modern/data';
import { G } from '../src/modern/maps';
const still = (n: number, codes: string[], pick = (m: (typeof MODERN_MAPS)[number]) => m.players === n, nukes = false): World => createWorld({ map: MODERN_MAPS.find(pick)!, seed: 3, nukes, credits: 50000, players: codes.map((c, i) => ({ country: c, colour: COLOURS[i], team: i, bot: null })) });
const tick = (w: World, n: number) => { for (let i = 0; i < n; i++) { step(w); w.events = []; } };

describe('the rest of the modern rules', () => {
  it('gives naval countries ships where there is sea and strikes from off the map where there is none', () => {
    const dry = still(2, ['gb', 'vn'], m => m.players === 2 && m.water === 'none' && m.biome !== 'delta'), wet = still(2, ['gb', 'fr'], m => m.players === 2 && (m.water === 'strait' || m.water === 'islands' || m.water === 'coast'));
    expect(dry.sea).toBe(false); expect(dry.players[0].units.sp_gb_eq).toBeUndefined(); expect(dry.players[0].support?.nuclear).toBe(true); expect(dry.players[1].support).toBeNull();
    expect(wet.sea).toBe(true); expect(wet.players[0].units.sp_gb_eq.sea).toBe(true); expect(wet.players[1].units.sp_fr_eq.wing!.n).toBe(9); expect(wet.players[0].units.gunboat).toBeTruthy();
    expect(supportOf('th', false)!.blasts).toBeGreaterThanOrEqual(3);
  });
  it('sails ships on water only, and launches a carrier\'s aircraft', () => {
    const w = still(2, ['fr', 'gb'], m => m.players === 2 && m.water === 'strait'); let sx = -1, sy = -1;
    for (let i = 0; i < w.w * w.h && sx < 0; i++) if (w.field.ground[i] === G.WATER && w.field.ground[i + 1] === G.WATER && w.field.ground[i + 6] === G.WATER) { sx = i % w.w; sy = Math.floor(i / w.w); }
    const ship = addUnit(w, 0, 'sp_fr_eq', sx + 0.5, sy + 0.5); expect(walkable(w, sx, sy, 1)).toBe(true); expect(walkable(w, sx, sy, 0)).toBe(false);
    for (const i of findPath(w, sx, sy, sx + 6, sy, 1, 1, 0, 1)) expect(w.field.ground[i]).toBe(G.WATER);
    tick(w, 40); expect(w.ents.filter(e => e.home === ship.id).length).toBe(1); tick(w, 30 * 20 * 3); expect(w.ents.filter(e => e.home === ship.id).length).toBe(4);
  });
  it('hides stealthy troops until an enemy comes close, and lets a gate through only for its own side', () => {
    const w = still(2, ['vn', 'us']), s = w.field.starts[0], a = addUnit(w, 0, 'sp_vn_inf', s.x + 0.5, s.y - 4.5), foe = addUnit(w, 1, 'rifleman', s.x + 9.5, s.y - 4.5);
    tick(w, 20); expect(a.hidden).toBe(true); expect(canHit(w, foe, a)).toBe(false);
    foe.x = a.x + 1.5; tick(w, 20); expect(a.hidden).toBe(false);
    addBuilding(w, 0, 'gate', s.x + 3, s.y + 5, true); expect(walkable(w, s.x + 3, s.y + 5, 0, 0)).toBe(true); expect(walkable(w, s.x + 3, s.y + 5, 0, 1)).toBe(false);
  });
  it('carries foot soldiers, drops paratroopers, packs the headquarters and bridges a river', () => {
    const w = still(2, ['vn', 'us'], m => m.players === 2 && m.water === 'river'), s = w.field.starts[0], apc = addUnit(w, 0, 'apc', s.x + 0.5, s.y - 3.5), men = [0, 1, 2].map(i => addUnit(w, 0, 'rifleman', s.x + 1.5 + i, s.y - 3.5));
    apply(w, 0, { k: 'load', ids: men.map(m => m.id), into: apc.id }); tick(w, 120); expect(apc.riders.length).toBe(3); expect(w.ents.includes(men[0])).toBe(false);
    apply(w, 0, { k: 'unload', id: apc.id }); expect(apc.riders.length).toBe(0); expect(w.ents.includes(men[0])).toBe(true);
    const para = addUnit(w, 0, 'para', s.x + 0.5, s.y + 4.5), far = w.field.starts[1]; apply(w, 0, { k: 'drop', ids: [para.id], x: far.x + 4, y: far.y + 4 }); expect(Math.hypot(para.x - far.x, para.y - far.y)).toBeLessThan(10);
    const mcv = w.ents.find(e => e.owner === 0 && e.type === 'mcv')!; apply(w, 0, { k: 'deploy', id: mcv.id }); tick(w, 2); const hq = w.ents.find(e => e.owner === 0 && e.type === 'hq')!; apply(w, 0, { k: 'pack', id: hq.id }); tick(w, 2);
    expect(w.ents.some(e => e.owner === 0 && e.type === 'mcv')).toBe(true); expect(w.ents.some(e => e.type === 'hq' && e.owner === 0)).toBe(false);
    let bx = -1, by = -1; for (let y = 2; y < w.h - 2 && bx < 0; y++) for (let x = 2; x < w.w - 16; x++) if (w.field.ground[y * w.w + x] !== G.WATER && walkable(w, x, y) && w.field.ground[y * w.w + x + 1] === G.WATER) { let k = x + 1; while (k < w.w && w.field.ground[y * w.w + k] === G.WATER) k++; if (k - x - 1 <= 14 && k < w.w) { bx = x; by = y; break; } }
    const layer = addUnit(w, 0, 'bridgelayer', bx + 0.5, by + 0.5); layer.dir = 0; apply(w, 0, { k: 'bridge', id: layer.id }); expect(w.field.ground[by * w.w + bx + 1]).toBe(G.BRIDGE);
  });
  it('sends aircraft home when out of ammunition, shoots down shells over missile defence, and fires strategic missiles', () => {
    const w = still(2, ['il', 'ru'], m => m.players === 2 && m.water === 'none' && m.biome !== 'delta', true), s = w.field.starts[0], t = w.field.starts[1];
    const jet = addUnit(w, 0, 'fighter', t.x + 0.5, t.y - 3.5), prey = addBuilding(w, 1, 'power', t.x + 4, t.y - 6, true); prey.max = prey.hp = 100000; apply(w, 0, { k: 'attack', ids: [jet.id], target: prey.id }); tick(w, 400); expect(jet.order.k).toBe('rearm');
    const dome = addUnit(w, 0, 'sp_il_eq', s.x + 0.5, s.y + 5.5), guns = [0, 1, 2, 3].map(i => addUnit(w, 1, 'spg', s.x + 9.5, s.y + 3.5 + i)), mark = addUnit(w, 0, 'mbt', s.x + 1.5, s.y + 5.5); mark.max = mark.hp = 100000;
    const before = mark.hp; apply(w, 1, { k: 'attack', ids: guns.map(g => g.id), target: mark.id }); let caught = 0; for (let i = 0; i < 600; i++) { step(w); caught += w.events.filter(e => e.k === 'intercept').length; w.events = []; } expect(caught).toBeGreaterThan(3); expect(before - mark.hp).toBeGreaterThan(0); expect(dome.hp).toBeGreaterThan(0);
    const silo = addUnit(w, 1, 'sp_ru_eq', t.x + 0.5, t.y + 4.5); apply(w, 1, { k: 'cheat', what: 'finish' }); apply(w, 1, { k: 'launch', id: silo.id, x: s.x, y: s.y }); expect(w.strikes.length).toBe(1); expect(w.strikes[0].nuke).toBe(true);
    tick(w, 110); expect(w.ents.some(e => e.id === dome.id)).toBe(false);
  });
});

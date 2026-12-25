import { BUILDINGS } from '../src/modern/data';
import { describe, expect, it } from 'vitest';
import { MODERN_MAPS } from '../src/modern/maps';
import { COLOURS, COUNTRIES, unitsOf } from '../src/modern/data';
import { botThink } from '../src/modern/ai';
import { apply, buildBlocker, createWorld, hashWorld, modeOf, step, type Setup, type World } from '../src/modern/sim';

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

import { addBuilding, addUnit, canHit, walkable, findPath, trainBlocker } from '../src/modern/sim';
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
  it('shoots down shells over missile defence, and fires strategic missiles', () => {
    const w = still(2, ['il', 'ru'], m => m.players === 2 && m.water === 'none' && m.biome !== 'delta', true), s = w.field.starts[0], t = w.field.starts[1];
    const dome = addUnit(w, 0, 'sp_il_eq', s.x + 0.5, s.y + 5.5), guns = [0, 1, 2, 3].map(i => addUnit(w, 1, 'spg', s.x + 9.5, s.y + 3.5 + i)), mark = addUnit(w, 0, 'mbt', s.x + 1.5, s.y + 5.5); mark.max = mark.hp = 100000;
    const before = mark.hp; apply(w, 1, { k: 'attack', ids: guns.map(g => g.id), target: mark.id }); let caught = 0; for (let i = 0; i < 600; i++) { step(w); caught += w.events.filter(e => e.k === 'intercept').length; w.events = []; } expect(caught).toBeGreaterThan(3); expect(before - mark.hp).toBeGreaterThan(0); expect(dome.hp).toBeGreaterThan(0);
    const silo = addUnit(w, 1, 'sp_ru_eq', t.x + 0.5, t.y + 4.5); apply(w, 1, { k: 'cheat', what: 'finish' }); apply(w, 1, { k: 'launch', id: silo.id, x: s.x, y: s.y }); expect(w.strikes.length).toBe(1); expect(w.strikes[0].nuke).toBe(true);
    tick(w, 110); expect(w.ents.some(e => e.id === dome.id)).toBe(false);
  });
});

import { restore, snapshot, loadOf } from '../src/modern/sim';
describe('landing ships and saved battles', () => {
  it('takes soldiers and vehicles aboard a landing ship and puts them ashore only when close inshore', () => {
    const w = still(2, ['es', 'gb'], m => m.players === 2 && m.water === 'strait'); let sx = -1, sy = -1, lx = -1, ly = -1;
    // a water tile two tiles off a walkable shore, and open sea far from any land
    for (let y = 8; y < w.h - 8 && sx < 0; y++) for (let x = 8; x < w.w - 8; x++) if (walkable(w, x, y, 1) && walkable(w, x + 2, y, 0) && walkable(w, x + 3, y, 0) && walkable(w, x + 1, y, 1)) { sx = x; sy = y; break; }
    for (let y = 8; y < w.h - 8 && lx < 0; y++) for (let x = 8; x < w.w - 8; x++) { let open = true; for (let dy = -6; dy <= 6 && open; dy++) for (let dx = -6; dx <= 6; dx++) if (!walkable(w, x + dx, y + dy, 1)) { open = false; break; } if (open) { lx = x; ly = y; break; } }
    expect(sx).toBeGreaterThan(0); expect(lx).toBeGreaterThan(0);
    const ship = addUnit(w, 0, 'sp_es_eq', sx + 0.5, sy + 0.5), tank = addUnit(w, 0, 'mbt', sx + 2.5, sy + 0.5), man = addUnit(w, 0, 'rifleman', sx + 3.5, sy + 0.5);
    apply(w, 0, { k: 'load', ids: [tank.id, man.id], into: ship.id }); tick(w, 60); expect(ship.riders.length).toBe(2); expect(loadOf(w, ship)).toBe(3);
    ship.x = lx + 0.5; ship.y = ly + 0.5; apply(w, 0, { k: 'unload', id: ship.id }); expect(ship.riders.length).toBe(2);
    ship.x = sx + 0.5; ship.y = sy + 0.5; apply(w, 0, { k: 'unload', id: ship.id }); expect(ship.riders.length).toBe(0); expect(walkable(w, Math.floor(tank.x), Math.floor(tank.y), 0)).toBe(true); expect(w.ents.includes(tank)).toBe(true);
  });
  it('saves a battle as its state and carries on from it exactly, even past things a later version has dropped', () => {
    const a = createWorld(setup(2, ['vn', 'de'])); run(a, 2500);
    const text = JSON.stringify(snapshot(a)), b = restore(a.setup, JSON.parse(text)); expect(text.length).toBeLessThan(400000);
    expect(b.ents.length).toBe(a.ents.length); expect(hashWorld(b)).toBe(hashWorld(a));
    run(a, 1500); run(b, 1500); expect(hashWorld(b)).toBe(hashWorld(a));
    const old = JSON.parse(text); old.ents.push({ id: 99999, owner: 0, type: 'a_unit_that_no_longer_exists', x: 5, y: 5, hp: 10, max: 10 }); delete old.ents[0].ammo;
    const c = restore(a.setup, old); expect(c.ents.some(e => e.type === 'a_unit_that_no_longer_exists')).toBe(false); expect(c.ents[0].ammo).toBe(0); run(c, 200); expect(c.tick).toBe(2700);
  }, 120000);
});

import { O } from '../src/modern/maps';
describe('clearing the land', () => {
  it('clears a whole grove from one order, sharing the trees out, and leaves trees far from the click alone', () => {
    const w = still(2, ['vn', 'us']), s = w.field.starts[0], x = s.x + 4, y = s.y + 4, at = (tx: number, ty: number) => w.field.object[ty * w.w + tx];
    for (let ty = y - 2; ty < y + 30; ty++) for (let tx = x - 2; tx < x + 8; tx++) w.field.object[ty * w.w + tx] = O.NONE;
    for (let ty = y; ty < y + 3; ty++) for (let tx = x; tx < x + 3; tx++) w.field.object[ty * w.w + tx] = O.TREE; w.field.object[(y + 20) * w.w + x] = O.TREE; w.field.object[(y + 1) * w.w + x + 4] = O.ROCK;
    const a = addUnit(w, 0, 'rifleman', x - 1.5, y - 1.5), b = addUnit(w, 0, 'rifleman', x - 1.5, y - 0.5);
    apply(w, 0, { k: 'raze', ids: [a.id, b.id], x: x + 1.5, y: y + 1.5 }); expect(a.order.k).toBe('raze'); expect(a.order).not.toEqual(b.order);
    tick(w, 12000); let left = 0; for (let ty = y; ty < y + 3; ty++) for (let tx = x; tx < x + 3; tx++) if (at(tx, ty)) left++;
    expect(left).toBe(0); expect(at(x, y + 20)).toBe(O.TREE); expect(at(x + 4, y + 1)).toBe(O.ROCK); expect(a.order.k).toBe('idle');
  });
  it('lets troops shoot down houses, trees and rocks so the ground can be built on, and shells clear what they land on', () => {
    const w = still(2, ['vn', 'us']), s = w.field.starts[0], mcv = w.ents.find(e => e.owner === 0 && e.type === 'mcv')!; apply(w, 0, { k: 'deploy', id: mcv.id }); tick(w, 2);
    const hq = w.ents.find(e => e.owner === 0 && e.type === 'hq')!, x = hq.x + 5, y = hq.y; addBuilding(w, 0, 'power', hq.x - 4, hq.y, true); tick(w, 12);
    for (let ty = y; ty < y + 3; ty++) for (let tx = x; tx < x + 3; tx++) w.field.object[ty * w.w + tx] = O.NONE; w.field.object[(y + 1) * w.w + x + 1] = O.HOUSE; w.field.object[(y + 6) * w.w + x] = O.TREE; w.field.object[(y + 6) * w.w + x + 1] = O.ROCK;
    expect(buildBlocker(w, 0, 'barracks', x, y)).toBe('Chỗ này bị chắn');
    const tank = addUnit(w, 0, 'mbt', s.x + 0.5, s.y + 6.5), medic = addUnit(w, 0, 'medic', s.x + 1.5, s.y + 6.5);
    apply(w, 0, { k: 'raze', ids: [tank.id, medic.id], x: x + 1.5, y: y + 1.5 }); expect(tank.order.k).toBe('raze'); expect(medic.order.k).toBe('idle');
    tick(w, 900); expect(w.field.object[(y + 1) * w.w + x + 1]).toBe(O.NONE); expect(tank.order.k).toBe('idle'); expect(buildBlocker(w, 0, 'barracks', x, y)).toBe('');
    const gun = addUnit(w, 0, 'spg', x + 0.5, y + 12.5); apply(w, 0, { k: 'raze', ids: [gun.id], x: x + 1.5, y: y + 6.5 }); tick(w, 1500); expect(w.field.object[(y + 6) * w.w + x]).toBe(O.NONE); expect(w.field.object[(y + 6) * w.w + x + 1]).toBe(O.NONE);
  });
});

describe('building on top of things', () => {
  it('refuses to put a building where another already stands, even partly', () => {
    const w = still(2, ['vn', 'us']), mcv = w.ents.find(e => e.owner === 0 && e.type === 'mcv')!; apply(w, 0, { k: 'deploy', id: mcv.id }); tick(w, 12);
    const hq = w.ents.find(e => e.owner === 0 && e.type === 'hq')!; expect(buildBlocker(w, 0, 'power', hq.x + 4, hq.y)).toBe('');
    apply(w, 0, { k: 'build', type: 'power', x: hq.x + 4, y: hq.y }); const before = w.ents.length;
    for (const [dx, dy] of [[4, 0], [5, 1], [3, 0], [0, 0], [2, 2], [6, -2]]) expect(buildBlocker(w, 0, 'power', hq.x + dx, hq.y + dy), `${dx},${dy}`).toBe('Chỗ này bị chắn');
    apply(w, 0, { k: 'build', type: 'power', x: hq.x + 5, y: hq.y + 1 }); expect(w.ents.length).toBe(before);
    expect(walkable(w, hq.x + 1, hq.y + 1)).toBe(false); expect(walkable(w, hq.x + 1, hq.y + 1, 0, 0)).toBe(false);
  });
});

describe('test aids', () => {
  it('adds power, and lifts the caps on how many of a thing may be bought, when asked', () => {
    const w = still(2, ['vn', 'us'], undefined, true), mcv = w.ents.find(e => e.owner === 0 && e.type === 'mcv')!; apply(w, 0, { k: 'deploy', id: mcv.id }); tick(w, 12);
    const hq = w.ents.find(e => e.owner === 0 && e.type === 'hq')!; for (const [t, dx, dy] of [['power', 5, 0], ['barracks', -4, 0], ['refinery', 0, 5], ['factory', 0, -4], ['radar', 5, 4], ['tech', -4, 4]] as const) addBuilding(w, 0, t, hq.x + dx, hq.y + dy, true);
    apply(w, 0, { k: 'cheat', what: 'power' }); expect(w.players[0].made).toBeGreaterThanOrEqual(9999 + 100); tick(w, 15); expect(w.players[0].made).toBeGreaterThanOrEqual(9999);
    const b = w.ents.find(e => e.owner === 0 && e.type === 'barracks')!; for (let i = 0; i < 7; i++) apply(w, 0, { k: 'train', at: b.id, type: 'sp_vn_inf' }); expect(b.queue.length).toBe(5);
    apply(w, 0, { k: 'cheat', what: 'nolimit' }); for (let i = 0; i < 7; i++) apply(w, 0, { k: 'train', at: b.id, type: 'sp_vn_inf' }); expect(b.queue.length).toBe(12);
    addBuilding(w, 0, 'silo', hq.x + 9, hq.y - 5, true); expect(buildBlocker(w, 0, 'silo', 0, 0, false)).toBe('');
  });
});

describe('the special buildings and flying missiles', () => {
  it('doubles every soldier and vehicle bought once the doubling house stands', () => {
    const w = still(2, ['vn', 'us']), mcv = w.ents.find(e => e.owner === 0 && e.type === 'mcv')!; apply(w, 0, { k: 'deploy', id: mcv.id }); tick(w, 12);
    const hq = w.ents.find(e => e.owner === 0 && e.type === 'hq')!; for (const [t, dx, dy] of [['power', 5, 0], ['barracks', -4, 0], ['refinery', 0, 5], ['factory', 0, -4], ['radar', 5, 4], ['tech', -4, 4]] as const) addBuilding(w, 0, t, hq.x + dx, hq.y + dy, true);
    apply(w, 0, { k: 'cheat', what: 'power' }); tick(w, 12); const b = w.ents.find(e => e.owner === 0 && e.type === 'barracks')!, f = w.ents.find(e => e.owner === 0 && e.type === 'factory')!, n = (t: string) => w.ents.filter(e => e.owner === 0 && e.type === t).length;
    const men = n('rifleman'); apply(w, 0, { k: 'train', at: b.id, type: 'rifleman' }); tick(w, 100); expect(n('rifleman')).toBe(men + 1);
    addBuilding(w, 0, 'cloner', hq.x + 9, hq.y - 4, true); tick(w, 12); apply(w, 0, { k: 'train', at: b.id, type: 'rifleman' }); apply(w, 0, { k: 'train', at: f.id, type: 'mbt' }); tick(w, 300);
    expect(n('rifleman')).toBe(men + 3); expect(n('mbt')).toBe(2); expect(buildBlocker(w, 0, 'cloner', 0, 0, false)).toBe('Mỗi nước chỉ có một Nhà nhân đôi');
  });
  it('sells a star at the training house: several at once, half price then full price, two stars at most', () => {
    const w = still(2, ['vn', 'us']), s = w.field.starts[0], yard = addBuilding(w, 0, 'academy', s.x + 4, s.y + 3, true), tank = addUnit(w, 0, 'mbt', s.x + 1.5, s.y + 8.5), man = addUnit(w, 0, 'rifleman', s.x + 2.5, s.y + 8.5), jet = addUnit(w, 0, 'fighter', s.x + 3.5, s.y + 8.5), money = w.players[0].credits;
    apply(w, 0, { k: 'enrol', ids: [tank.id, man.id, jet.id], at: yard.id }); expect(jet.order.k).toBe('idle'); tick(w, 400);
    expect(tank.kills).toBe(3); expect(man.kills).toBe(3); expect(w.players[0].credits).toBe(money - 500 - 50);
    apply(w, 0, { k: 'enrol', ids: [tank.id], at: yard.id }); tick(w, 200); expect(tank.kills).toBe(7); expect(w.players[0].credits).toBe(money - 550 - 1000);
    apply(w, 0, { k: 'enrol', ids: [tank.id], at: yard.id }); expect(tank.order.k).toBe('idle');
    w.players[0].credits = 10; apply(w, 0, { k: 'enrol', ids: [man.id], at: yard.id }); tick(w, 200); expect(man.kills).toBe(3); expect(w.players[0].credits).toBe(10);
  });
  it('makes a rocket take time to arrive and do its harm only when it lands', () => {
    const w = still(2, ['vn', 'us']), s = w.field.starts[0], gun = addUnit(w, 0, 'mlrs', s.x + 0.5, s.y + 6.5), foe = addUnit(w, 1, 'mbt', s.x + 9.5, s.y + 6.5); foe.max = foe.hp = 5000; foe.order = { k: 'move', x: foe.x, y: foe.y };
    apply(w, 0, { k: 'attack', ids: [gun.id], target: foe.id }); let fired = -1, hit = -1; for (let i = 0; i < 120 && hit < 0; i++) { step(w); if (fired < 0 && w.shells.length) fired = w.tick; if (foe.hp < 5000) hit = w.tick; w.events = []; }
    expect(fired).toBeGreaterThan(0); expect(hit - fired).toBeGreaterThanOrEqual(15);
  });
});

import { padOf } from '../src/modern/sim';
import { rankOf } from '../src/modern/data';
describe('aircraft, ranks and the doubling house past its limits', () => {
  const base = (codes = ['vn', 'us']) => { const w = still(2, codes), mcv = w.ents.find(e => e.owner === 0 && e.type === 'mcv')!; apply(w, 0, { k: 'deploy', id: mcv.id }); tick(w, 12); const hq = w.ents.find(e => e.owner === 0 && e.type === 'hq')!; for (const [t, dx, dy] of [['power', 5, 0], ['barracks', -4, 0], ['refinery', 0, 5], ['factory', 0, -4], ['radar', 5, 4], ['tech', -4, 4]] as const) addBuilding(w, 0, t, hq.x + dx, hq.y + dy, true); apply(w, 0, { k: 'cheat', what: 'power' }); w.players[0].credits = 200000; tick(w, 12); return { w, hq }; };
  it('parks new aircraft on the airfield, four to a field, and sells no more than there are pads', () => {
    const { w, hq } = base(), field = addBuilding(w, 0, 'airfield', hq.x + 10, hq.y - 6, true); tick(w, 12);
    for (let i = 0; i < 6; i++) apply(w, 0, { k: 'train', at: field.id, type: 'fighter' }); expect(field.queue.length).toBe(4); expect(trainBlocker(w, 0, 'fighter')).toMatch(/Hết chỗ đỗ/);
    apply(w, 0, { k: 'cheat', what: 'finish' }); tick(w, 30); const jets = w.ents.filter(e => e.type === 'fighter' && e.owner === 0); expect(jets.length).toBe(4);
    expect(jets.every(j => j.landed && j.home === field.id)).toBe(true); expect(new Set(jets.map(j => j.slot)).size).toBe(4); expect(jets[0].x).toBeCloseTo(padOf(field, jets[0].slot).x);
    addBuilding(w, 0, 'airfield', hq.x + 10, hq.y + 9, true); tick(w, 12); expect(trainBlocker(w, 0, 'fighter')).toBe('');
  });
  it('sends a plane straight home once its target is dead, without picking new fights, and rearms it on its pad', () => {
    const { w, hq } = base(), field = addBuilding(w, 0, 'airfield', hq.x + 10, hq.y - 6, true); tick(w, 12); apply(w, 0, { k: 'train', at: field.id, type: 'fighter' }); apply(w, 0, { k: 'cheat', what: 'finish' }); tick(w, 10);
    const jet = w.ents.find(e => e.type === 'fighter' && e.owner === 0)!, prey = addUnit(w, 1, 'rifleman', hq.x + 22.5, hq.y + 0.5), other = addUnit(w, 1, 'mbt', hq.x + 23.5, hq.y + 1.5); other.max = other.hp = 9000;
    apply(w, 0, { k: 'attack', ids: [jet.id], target: prey.id }); let left = false; for (let i = 0; i < 900 && !(left && jet.landed); i++) { step(w); w.events = []; if (!jet.landed) left = true; }
    expect(prey.hp).toBeLessThanOrEqual(0); expect(left).toBe(true); expect(jet.landed).toBe(true); expect(other.hp).toBe(9000); tick(w, 120); expect(jet.ammo).toBe(6); expect(jet.order.k).toBe('idle');
  });
  it('burns parked aircraft with their airfield, and brings down on its own buildings a plane with nowhere left to land', () => {
    const { w, hq } = base(), field = addBuilding(w, 0, 'airfield', hq.x + 10, hq.y - 6, true); tick(w, 12); for (let i = 0; i < 2; i++) apply(w, 0, { k: 'train', at: field.id, type: 'fighter' }); apply(w, 0, { k: 'cheat', what: 'finish' }); tick(w, 40);
    const [a, b] = w.ents.filter(e => e.type === 'fighter' && e.owner === 0); apply(w, 0, { k: 'move', ids: [a.id], x: hq.x + 30, y: hq.y }); tick(w, 30); expect(a.landed).toBe(false);
    const before = w.ents.filter(e => e.b && e.owner === 0).reduce((n, e) => n + e.hp, 0) - field.hp; field.hp = 0; tick(w, 2); expect(w.byId.has(b.id)).toBe(false);
    tick(w, 600); expect(w.byId.has(a.id)).toBe(false); expect(w.ents.filter(e => e.b && e.owner === 0).reduce((n, e) => n + e.hp, 0)).toBeLessThan(before);
  });
  it('gives every country ten more troops of its own, none stronger than its elite, and lets frogmen and marines cross water', () => {
    for (const c of COUNTRIES) { const u = unitsOf(c.code), mine = u.filter(x => x.national === 'troop'), elite = u.find(x => x.national === 'elite')!; expect(mine.length, c.name).toBe(10); expect(new Set(mine.map(x => x.name)).size).toBe(10);
      for (const t of mine) { expect(t.from).toBe('barracks'); expect(t.cost, t.name).toBeLessThan(elite.cost); if (elite.weapon !== 'sniper') expect(t.hp * t.damage / t.cooldown, t.name).toBeLessThan(elite.hp * elite.damage / elite.cooldown * 1.01); } }
    const frog = unitsOf('vn').find(u => u.id === 't_vn_dcn')!; expect(frog.name).toBe('Đặc công nước'); expect(frog.traits).toContain('swim'); expect(modeOf(frog)).toBe(2); expect(modeOf(unitsOf('vn').find(u => u.id === 'rifleman')!)).toBe(0);
    const map = MODERN_MAPS.find(m => m.water === 'river' && m.players === 2)!, w = createWorld({ map, seed: 3, nukes: false, credits: 10000, players: [{ country: 'vn', colour: '#f00', team: 1 }, { country: 'us', colour: '#00f', team: 2 }] } as Setup);
    let wx = -1, wy = -1; for (let i = 0; i < w.w * w.h && wx < 0; i++) { const x = i % w.w, y = Math.floor(i / w.w); if (x > 3 && y > 3 && x < w.w - 4 && y < w.h - 4 && [0, 1, 2, 3].every(k => w.field.ground[i + k] === G.WATER && w.field.ground[i - k] === G.WATER) && w.field.ground[i - 4] !== G.WATER && !w.field.object[i - 4]) { wx = x; wy = y; } }
    expect(wx).toBeGreaterThan(0); expect(walkable(w, wx, wy, 2)).toBe(true); expect(walkable(w, wx, wy, 0)).toBe(false);
    const man = addUnit(w, 0, 't_vn_dcn', wx - 3.5, wy + 0.5); apply(w, 0, { k: 'move', ids: [man.id], x: wx + 0.5, y: wy + 0.5 }); tick(w, 120); expect(w.field.ground[Math.floor(man.y) * w.w + Math.floor(man.x)]).toBe(G.WATER);
  });
  it('modern defences: lightning hits men, armour and aircraft; sound dazes men for ten seconds and leaves vehicles alone; missiles fly before they hit', () => {
    const { w, hq } = base(); w.players[0].bonus = 9999; apply(w, 0, { k: 'cheat', what: 'power' }); const x = hq.x + 12, y = hq.y;
    addBuilding(w, 0, 'tesla', x, y, true); const man = addUnit(w, 1, 'rifleman', x + 5.5, y + 1), tank = addUnit(w, 1, 'mbt', x + 1, y + 6.5), heli = addUnit(w, 1, 'heli_attack', x - 4.5, y + 1); heli.landed = false;
    for (const e of [man, tank, heli]) e.order = { k: 'idle' }; const hp = [man.hp, tank.hp, heli.hp]; tick(w, 400);
    expect(w.byId.get(man.id)?.hp ?? 0).toBeLessThan(hp[0]); expect(w.byId.get(tank.id)?.hp ?? 0).toBeLessThan(hp[1]); expect(w.byId.get(heli.id)?.hp ?? 0).toBeLessThan(hp[2]);
    const sx = hq.x - 14, horn = addBuilding(w, 0, 'sonic', sx, y, true), squad = [0, 1, 2].map(i => addUnit(w, 1, 'rifleman', sx + 6, y + i * 0.8)), car = addUnit(w, 1, 'mbt', sx + 6.5, y + 1); for (const e of squad) e.hp = e.max = 5000;
    apply(w, 1, { k: 'move', ids: squad.map(e => e.id), x: sx - 8, y }); tick(w, 30); expect(horn.hp).toBeGreaterThan(0); const dazed = squad.filter(e => (e.stun ?? 0) > w.tick); expect(dazed.length).toBe(3); expect(car.stun ?? 0).toBe(0);
    const at = dazed.map(e => e.x); tick(w, 60); expect(dazed.map(e => e.x)).toEqual(at); expect(BUILDINGS.sonic.stun).toBe(200);
    const far = addBuilding(w, 0, 'samsite', hq.x, hq.y + 12, true), bird = addUnit(w, 1, 'heli_attack', hq.x + 12, hq.y + 13); bird.landed = false; bird.hp = bird.max = 5000; w.events = []; let flew = false;
    for (let i = 0; i < 80 && !flew; i++) { step(w); flew = w.events.some(ev => ev.k === 'shot' && !!ev.flight && ev.w === 'aa'); if (!flew) w.events = []; } expect(flew).toBe(true); expect(bird.hp).toBe(5000); tick(w, 40); expect(bird.hp).toBeLessThan(5000); expect(far.hp).toBeGreaterThan(0);
  });
  it('repairs a building with the wrench: it costs money, stops when asked or when the money is gone, and ends at full strength', () => {
    const { w, hq } = base(); const b = w.ents.find(e => e.owner === 0 && e.type === 'barracks')!, p = w.players[0]; b.hp = Math.round(b.max / 2); p.credits = 5000;
    apply(w, 0, { k: 'repair', id: b.id }); expect(b.fix).toBe(true); tick(w, 40); const mid = b.hp; expect(mid).toBeGreaterThan(b.max / 2); expect(p.credits).toBeLessThan(5000);
    apply(w, 0, { k: 'repair', id: b.id }); expect(b.fix).toBe(false); tick(w, 40); expect(b.hp).toBe(mid);
    apply(w, 0, { k: 'repair', id: b.id }); p.credits = 0; tick(w, 40); expect(b.hp).toBe(mid); p.credits = 5000; tick(w, 400); expect(b.hp).toBe(b.max); expect(b.fix).toBe(false);
    expect(5000 - p.credits).toBeLessThanOrEqual(Math.round(BUILDINGS.barracks.cost * 0.5 * 0.5) + 20); apply(w, 0, { k: 'repair', id: hq.id }); expect(hq.fix).toBeFalsy();
  });
  it('doubles special troops past their limit but never aircraft, and counts stars up to three and beyond', () => {
    const { w, hq } = base(); addBuilding(w, 0, 'cloner', hq.x + 9, hq.y - 4, true); const field = addBuilding(w, 0, 'airfield', hq.x + 10, hq.y + 9, true); tick(w, 12);
    const b = w.ents.find(e => e.owner === 0 && e.type === 'barracks')!; for (let i = 0; i < 5; i++) apply(w, 0, { k: 'train', at: b.id, type: 'sp_vn_inf' }); for (let i = 0; i < 8; i++) { apply(w, 0, { k: 'cheat', what: 'finish' }); tick(w, 3); }
    expect(w.ents.filter(e => e.type === 'sp_vn_inf').length).toBe(10);
    apply(w, 0, { k: 'train', at: field.id, type: 'heli_attack' }); apply(w, 0, { k: 'cheat', what: 'finish' }); tick(w, 5); expect(w.ents.filter(e => e.type === 'heli_attack').length).toBe(1);
    expect([0, 3, 7, 12, 20].map(rankOf)).toEqual([0, 1, 2, 3, 4]);
    // Two stars and up mend by themselves; one star does not
    const [one, two, many] = w.ents.filter(e => e.type === 'sp_vn_inf'); one.kills = 3; two.kills = 7; many.kills = 20; for (const e of [one, two, many]) e.hp = Math.round(e.max / 2); const half = one.hp; tick(w, 100);
    expect(one.hp).toBe(half); expect(two.hp).toBeGreaterThan(half); expect(many.hp).toBeGreaterThan(two.hp); tick(w, 3000); expect(two.hp).toBe(two.max); two.kills = 0;
    const yard = addBuilding(w, 0, 'academy', hq.x - 9, hq.y - 4, true), man = w.ents.find(e => e.type === 'sp_vn_inf')!; man.kills = 7; apply(w, 0, { k: 'enrol', ids: [man.id], at: yard.id }); expect(man.order.k).not.toBe('enrol');
  });
});

describe('commanders on the large maps', () => {
  // Two neighbours on the 374-tile forest map: 115 tiles apart as the crow flies, but the woods between them are closed and the road
  // runs round most of the map, far beyond what one path search can see. Armies used to stop for good in the first pocket of trees.
  const far = (): World => createWorld({ map: MODERN_MAPS.find(m => m.id === 'm077')!, seed: 3, nukes: false, credits: 10000, slots: [6, 7], players: ['vn', 'us'].map((c, i) => ({ country: c, colour: COLOURS[i], team: i, bot: 'normal' as const })) });
  it('march an army to an enemy whose base lies far beyond the reach of one path search, gather there and attack', () => {
    const w = far(); run(w, 40); const hq = w.ents.find(e => e.owner === 0 && e.type === 'hq')!, foe = w.ents.find(e => e.owner === 1 && e.type === 'hq')!;
    for (let i = 0; i < 12; i++) addUnit(w, 0, 'recon', hq.x + 6 + i % 4, hq.y + 6 + Math.floor(i / 4));
    (w.players[0].ai as { attackAt: number }).attackAt = 0; (w.players[1].ai as { attackAt: number }).attackAt = 1e9;   // one side marches now; the other stays at home
    const cars = w.ents.filter(e => e.owner === 0 && e.type === 'recon'), near = () => cars.filter(e => e.hp > 0 && Math.hypot(e.x - foe.x, e.y - foe.y) < 60).length;
    let arrived = 0; for (let t = 0; t < 9000 && !arrived; t += 200) { run(w, 200); if (near() >= 6) arrived = w.tick; }
    expect(arrived).toBeGreaterThan(0);
    const lost = w.players[1].stats.lost; run(w, 3000); expect(w.players[1].stats.lost).toBeGreaterThan(lost);   // and once gathered they go in
  }, 60000);
  it('plays the same way twice, and the same after being saved and opened again', () => {
    const a = far(), b = far(); run(a, 7000); run(b, 3000); const c = restore(b.setup, JSON.parse(JSON.stringify(snapshot(b)))); run(c, 4000);
    expect(hashWorld(c)).toBe(hashWorld(a));
  }, 60000);
});

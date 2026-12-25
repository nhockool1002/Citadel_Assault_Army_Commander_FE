// The computer commanders. They follow the same rules as a player and act only through commands.
import { BOTS, BUILDINGS, type BuildingId } from './data';
import { apply, bdef, buildBlocker, centre, defOf, enemies, lowPower, rand, trainBlocker, type Ent, type World } from './sim';

interface Mind { next: number; wave: number; attackAt: number }
const ORDER: BuildingId[] = ['power', 'refinery', 'barracks', 'factory', 'refinery', 'power', 'radar', 'bunker', 'airfield', 'power', 'tech', 'aa', 'refinery', 'depot', 'power', 'bunker', 'aa', 'turret', 'power', 'tesla', 'samsite', 'turret', 'power', 'laser', 'ciws'];

function spot(w: World, owner: number, type: BuildingId, hq: Ent): { x: number; y: number } | null {
  const d = BUILDINGS[type], cx = hq.x + 1, cy = hq.y + 1, turn = Math.floor(rand(w) * 8);
  for (let r = 3; r < (type === 'shipyard' ? 22 : 16); r++) for (let k = 0; k < 8 * r; k++) {
    const a = (k / (8 * r) + turn / 8) * Math.PI * 2, x = Math.round(cx + Math.cos(a) * r - d.w / 2), y = Math.round(cy + Math.sin(a) * r - d.h / 2);
    if (buildBlocker(w, owner, type, x, y)) continue;
    // Leave a lane round every building so nothing gets walled in
    let tight = false; for (const e of w.ents) { if (!e.b || tight) continue; const o = bdef(e); if (x < e.x + o.w + 1 && x + d.w + 1 > e.x && y < e.y + o.h + 1 && y + d.h + 1 > e.y) tight = true; }
    if (!tight) return { x, y };
  }
  return null;
}

export function botThink(w: World, owner: number): void {
  const p = w.players[owner]; if (!p.alive || !p.bot) return;
  const level = BOTS[p.bot], mind = (p.ai ??= { next: 0, wave: level.wave, attackAt: level.first * 20 }) as Mind;
  if (w.tick < mind.next) return; mind.next = w.tick + level.think;
  if (w.tick % 20 === 0 && level.income > 1) p.credits += Math.round((level.income - 1) * 12);
  const mine = w.ents.filter(e => e.owner === owner && e.hp > 0), mcv = mine.find(e => !e.b && defOf(w, e).role === 'mcv'), hq = mine.find(e => e.type === 'hq');
  if (mcv && !hq) { apply(w, owner, { k: 'deploy', id: mcv.id }); if (w.byId.has(mcv.id)) apply(w, owner, { k: 'move', ids: [mcv.id], x: mcv.x + rand(w) * 6 - 3, y: mcv.y + rand(w) * 6 - 3 }); return; }
  if (!hq) return;
  // Mend what has been knocked about, when there is money to spare
  if (p.credits > 800) for (const e of mine) if (e.b && e.built >= 1 && !e.fix && e.hp < e.max * 0.6) apply(w, owner, { k: 'repair', id: e.id });

  // Build: fix a power shortage first, otherwise the next thing on the list that is missing
  const count = (t: string) => mine.filter(e => e.type === t).length, rising = mine.some(e => e.b && e.built < 1);
  let saving = 0;
  if (!rising) {
    const wanted: Partial<Record<BuildingId, number>> = {}; let pick: BuildingId | null = lowPower(p) || p.made - p.used < 20 ? 'power' : null;
    if (!pick) for (const t of ORDER) { wanted[t] = (wanted[t] ?? 0) + 1; if (count(t) < wanted[t]!) { pick = t; break; } }
    if (!pick && w.setup.nukes && !count('silo') && p.credits > 7000) pick = 'silo';
    if (!pick && count('tech') && !count('cloner') && p.credits > 5000) pick = 'cloner';
    if (!pick && w.sea && !count('shipyard') && count('tech') && p.credits > 2500) pick = 'shipyard';
    if (pick) { const why = buildBlocker(w, owner, pick, 0, 0, false); if (!why) { const at = spot(w, owner, pick, hq); if (at) apply(w, owner, { k: 'build', type: pick, x: at.x, y: at.y }); } else if (why === 'Không đủ tiền') saving = BUILDINGS[pick].cost; }
  }
  // Harvesters: two for each refinery
  const factory = mine.find(e => e.type === 'factory' && e.built >= 1), barracks = mine.find(e => e.type === 'barracks' && e.built >= 1), airfield = mine.find(e => e.type === 'airfield' && e.built >= 1);
  if (factory && !factory.queue.length && count('harvester') < Math.min(6, count('refinery') * 2)) apply(w, owner, { k: 'train', at: factory.id, type: 'harvester' });
  // Troops: whatever it can afford (a poor country still raises what it can pay for, rather than nothing) from a mix that leans on armour, with the country's own units when they are open
  const fighters = mine.filter(e => !e.b && defOf(w, e).weapon).length;
  const want = (at: Ent | undefined, list: string[]) => { if (!at || at.queue.length >= 2 || (saving && fighters >= 8 && w.tick % 3)) return; const open = list.filter(t => p.units[t] && p.units[t].cost <= p.credits && !trainBlocker(w, owner, t)); if (open.length) apply(w, owner, { k: 'train', at: at.id, type: open[Math.floor(rand(w) * open.length)] }); };
  const own = Object.values(p.units).filter(u => u.national).map(u => u.id);
  want(barracks, ['rifleman', 'rifleman', 'mg', 'antitank', 'antitank', 'manpads', 'mortar', 'medic', 'commando', ...own.filter(t => p.units[t].from === 'barracks')]);
  want(factory, ['light_tank', 'mbt', 'mbt', 'mbt', 'ifv', 'spaag', 'tank_destroyer', 'spg', 'mlrs', 'heavy_tank', 'heavy_tank', 'sam', ...own.filter(t => p.units[t].from === 'factory')]);
  if (p.credits > 3000) want(mine.find(e => e.type === 'shipyard' && e.built >= 1), ['gunboat', ...own.filter(t => p.units[t].from === 'shipyard')]);
  if (p.credits > 2500) want(airfield, ['heli_attack', 'fighter', 'attacker', 'uav_armed', 'bomber', ...own.filter(t => p.units[t].from === 'airfield')]);

  // Fight (a quarter of the army stays to hold the base when a wave leaves): answer an attack on the base at once; otherwise gather a wave and send it at the nearest enemy building
  const army = mine.filter(e => !e.b && defOf(w, e).weapon && e.order.k === 'idle' && !defOf(w, e).wing), base = centre(hq);
  const raider = w.ents.find(e => !e.b && e.hp > 0 && enemies(w, owner, e.owner) && Math.hypot(e.x - base.x, e.y - base.y) < 16);
  if (raider && army.length) { apply(w, owner, { k: 'move', ids: army.map(e => e.id), x: raider.x, y: raider.y, attack: true }); return; }
  if (w.tick >= mind.attackAt && (army.length >= mind.wave || (army.length >= 6 && w.tick >= mind.attackAt + 90 * 20))) {
    let goal: Ent | null = null, bd = Infinity; for (const e of w.ents) if (e.b && e.hp > 0 && enemies(w, owner, e.owner)) { const d = Math.hypot(e.x - base.x, e.y - base.y); if (d < bd) { bd = d; goal = e; } }
    if (!goal) for (const e of w.ents) if (e.hp > 0 && enemies(w, owner, e.owner)) { goal = e; break; }
    if (goal) { const c = centre(goal), near = army.filter(e => Math.hypot(e.x - base.x, e.y - base.y) < 18).sort((a, b) => a.id - b.id), guard = new Set(near.slice(0, Math.min(8, Math.ceil(army.length / 4))).map(e => e.id));
      apply(w, owner, { k: 'move', ids: army.filter(e => !guard.has(e.id)).map(e => e.id), x: c.x, y: c.y, attack: true }); mind.wave = Math.min(40, mind.wave + 3); mind.attackAt = w.tick + 40 * 20; }
  }
  // Strikes from afar: on a random enemy building
  const foes = w.ents.filter(e => e.b && e.hp > 0 && enemies(w, owner, e.owner)), aim = foes.length ? centre(foes[Math.floor(rand(w) * foes.length)]) : null;
  if (aim && p.support && p.has.tech && w.tick >= p.supportAt && p.credits >= p.support.cost + 1000) apply(w, owner, { k: 'support', x: aim.x, y: aim.y });
  if (aim) for (const e of mine) if (!e.b) { const d = defOf(w, e); if (d.strike && e.charge >= d.strike.reload * 20) apply(w, owner, { k: 'launch', id: e.id, x: aim.x, y: aim.y }); }
  // The bomb, once it is ready: on the enemy building with the most others near it
  const silo = mine.find(e => e.type === 'silo' && e.charge >= 600 * 20);
  if (silo) { const foes = w.ents.filter(e => e.b && enemies(w, owner, e.owner)); if (foes.length) { const t = foes[Math.floor(rand(w) * foes.length)], c = centre(t); apply(w, owner, { k: 'nuke', at: silo.id, x: c.x, y: c.y }); } }
}

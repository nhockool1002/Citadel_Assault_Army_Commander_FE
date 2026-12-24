import { mulberry32 } from '../engine/rng';
import { UNITS, type UnitId, type UnitKind } from '../game/data';
import { unitStats } from '../game/army';

/**
 * Deterministic siege simulation. Same input, same result and event log, on any machine: fixed time
 * step, one seeded generator consumed in a fixed order, no clocks and no Math.random. The server
 * will run this to rule on a battle; the client runs it to replay the same battle on screen.
 * It does not care who is the player: a bot raid and the player's own assault use the same rules.
 */
export interface Squad { unit: UnitId; level: number; count: number }

export interface BattleInput {
  seed: number;
  defenders: Squad[];
  attackers: Squad[];
  gateHp: number;
  /** Share of enemy arrows that still hit a defender behind the wall (lower is better). */
  cover: number;
  ram: boolean;
  ladders: number;
  /** Citizens with no house to hide in. */
  exposedCivilians: number;
}

export interface BattleUnit { side: 'defender' | 'attacker'; unit: UnitId; kind: UnitKind; hp: number; attack: number; alive: boolean }

export type BattleEvent =
  | { t: number; kind: 'shot'; from: number; to: number; hit: boolean }
  | { t: number; kind: 'blast'; from: number; to: number | 'gate' }
  | { t: number; kind: 'kill'; unit: number }
  | { t: number; kind: 'gate'; hp: number }
  | { t: number; kind: 'breach' }
  | { t: number; kind: 'civilian' }
  | { t: number; kind: 'end'; winner: 'defender' | 'attacker' };

export interface BattleResult {
  winner: 'defender' | 'attacker';
  ticks: number;
  /** Every unit in the battle, defenders first; event indices point into this list. */
  units: BattleUnit[];
  events: BattleEvent[];
  gateHp: number;
  breached: boolean;
  civiliansLost: number;
}

/** Seconds of battle per tick, and the tick at which the attackers give up. */
export const TICK_SEC = 0.5;
export const MAX_TICKS = 240;
const APPROACH_TICKS = 6;
/** Cannons are slow: one shot every this many ticks. */
const CANNON_EVERY = 5;
const isEngine = (kind: UnitKind): boolean => kind === 'tower' || kind === 'cannon';
const isFoot = (kind: UnitKind): boolean => kind === 'infantry' || kind === 'cavalry';

export function simulate(input: BattleInput): BattleResult {
  const rng = mulberry32(input.seed);
  const units: BattleUnit[] = [];
  // The day's fortune: each side fights a little above or below its numbers, so a battle between
  // near-equal forces can go either way instead of always tipping to the same side.
  const fortune = { defender: 0.75 + rng() * 0.5, attacker: 0.75 + rng() * 0.5 };
  const muster = (side: BattleUnit['side'], squads: Squad[]) => {
    for (const q of squads) for (let i = 0; i < q.count; i++) {
      const stats = unitStats(q.unit, q.level);
      units.push({ side, unit: q.unit, kind: UNITS[q.unit].kind, hp: stats.hp, attack: stats.attack * fortune[side], alive: true });
    }
  };
  muster('defender', input.defenders); muster('attacker', input.attackers);

  const events: BattleEvent[] = [];
  let gateHp = input.gateHp, breached = gateHp <= 0, exposed = input.exposedCivilians, civiliansLost = 0, t = 0;

  const alive = (side: BattleUnit['side'], test?: (kind: UnitKind) => boolean): number[] => {
    const out: number[] = [];
    for (let i = 0; i < units.length; i++) { const u = units[i]; if (u.alive && u.side === side && (!test || test(u.kind))) out.push(i); }
    return out;
  };
  const fighters = (side: BattleUnit['side']) => alive(side, (k) => !isEngine(k));
  const fightersAtStart = fighters('attacker').length;
  const pickFrom = (list: number[]): number => list[Math.floor(rng() * list.length)];
  /** Soldiers are the usual target; an engine is hit only now and then, or when nobody else is left. */
  const target = (side: BattleUnit['side']): number | null => {
    const men = fighters(side), engines = alive(side, isEngine);
    if (!men.length && !engines.length) return null;
    return men.length && (!engines.length || rng() < 0.85) ? pickFrom(men) : pickFrom(engines);
  };
  const hurt = (to: number, damage: number) => {
    const u = units[to];
    u.hp -= damage;
    if (u.hp <= 0 && u.alive) { u.alive = false; events.push({ t, kind: 'kill', unit: to }); }
  };
  const strike = (from: number, to: number, damage: number, hit: boolean) => { events.push({ t, kind: 'shot', from, to, hit }); if (hit) hurt(to, damage); };
  const civilian = (chance: number) => { if (exposed > 0 && rng() < chance) { exposed--; civiliansLost++; events.push({ t, kind: 'civilian' }); } };
  const batter = (damage: number) => {
    if (breached) return;
    gateHp -= damage;
    if (gateHp <= 0) { breached = true; events.push({ t, kind: 'gate', hp: 0 }, { t, kind: 'breach' }); }
  };
  const finish = (winner: BattleResult['winner']): BattleResult => {
    events.push({ t, kind: 'end', winner });
    return { winner, ticks: t, units, events, gateHp: Math.max(0, Math.round(gateHp)), breached, civiliansLost };
  };

  for (t = 1; t <= MAX_TICKS; t++) {
    // 1. Defenders: archers and cannons fire from the wall; the rest throw rocks until the gate falls, then fight in the gateway.
    for (const i of alive('defender')) {
      const u = units[i];
      if (u.kind === 'tower') continue;
      if (u.kind === 'cannon') {
        if ((t + i) % CANNON_EVERY) continue;
        const foe = target('attacker');
        if (foe === null) break;
        events.push({ t, kind: 'blast', from: i, to: foe }); hurt(foe, u.attack);
        const second = target('attacker'); if (second !== null && second !== foe) hurt(second, u.attack * 0.5);
        continue;
      }
      const foe = target('attacker');
      if (foe === null) break;
      if (u.kind === 'ranged') { if (rng() < 0.32) strike(i, foe, u.attack, true); }
      else if (breached) { if (rng() < 0.6) strike(i, foe, u.attack * (u.kind === 'cavalry' ? 1.5 : 1.1), true); }
      else if (t > APPROACH_TICKS && rng() < 0.12) strike(i, foe, 3, true);
    }
    // 2. Attackers at range: archers trade arrows with the wall (cover makes most miss), cannons pound the gate.
    if (t > 4) {
      for (const i of alive('attacker', (k) => k === 'ranged')) {
        const foe = target('defender');
        if (foe !== null && rng() < 0.4) strike(i, foe, units[i].attack, rng() < (breached ? 0.9 : input.cover));
        civilian(0.04);
      }
      for (const i of alive('attacker', (k) => k === 'cannon')) {
        if ((t + i) % CANNON_EVERY) continue;
        if (!breached) { events.push({ t, kind: 'blast', from: i, to: 'gate' }); batter(units[i].attack * 1.5); events.push({ t, kind: 'gate', hp: Math.max(0, Math.round(gateHp)) }); }
        else { const foe = target('defender'); if (foe !== null) { events.push({ t, kind: 'blast', from: i, to: foe }); hurt(foe, units[i].attack); } }
        civilian(0.1);
      }
    }
    if (t > APPROACH_TICKS) {
      const foot = alive('attacker', isFoot);
      if (breached) {
        for (const i of foot) { const foe = target('defender'); if (foe === null) break; if (rng() < 0.55) strike(i, foe, units[i].attack * (units[i].kind === 'cavalry' ? 1.5 : 1), true); civilian(0.03); }
      } else {
        // 3. The wall: a few attackers climb and duel defenders at a height disadvantage. A siege tower adds two lanes and evens the fight.
        const towers = alive('attacker', (k) => k === 'tower').length, lanes = input.ladders + towers * 2;
        const climbers = alive('attacker', (k) => k === 'infantry');
        for (let l = 0; l < Math.min(lanes, climbers.length); l++) {
          const climber = climbers[l], guards = alive('defender', isFoot), anyFoe = guards.length ? guards : fighters('defender');
          if (!anyFoe.length) break;
          const foe = pickFrom(anyFoe), fromTower = l >= input.ladders;
          if (rng() < 0.5) strike(foe, climber, units[foe].attack * (fromTower ? 1 : 1.3), true);
          if (units[climber].alive && rng() < 0.45) strike(climber, foe, units[climber].attack * (fromTower ? 1 : 0.7), true);
        }
        // 4. The gate: a ram breaks it fast, bare hands slowly.
        const crew = alive('attacker', isFoot).length;
        if (crew > 0) {
          batter(input.ram && crew >= 2 ? Math.min(14, 5 + crew * 0.5) : Math.min(8, crew * 0.8));
          if (t % 2 === 0 && !breached) events.push({ t, kind: 'gate', hp: Math.max(0, Math.round(gateHp)) });
        }
      }
    }
    // 5. Who is left standing? Attackers break off once three in four are down; defenders lose when nobody can hold the wall.
    const foesLeft = fighters('attacker').length, ownLeft = fighters('defender').length + alive('defender', (k) => k === 'cannon').length;
    if (foesLeft === 0 || foesLeft <= fightersAtStart * 0.25) return finish('defender');
    if (ownLeft === 0 && t > APPROACH_TICKS + 4) return finish('attacker');
  }
  t = MAX_TICKS;
  return finish('defender');
}

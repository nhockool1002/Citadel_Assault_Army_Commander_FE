import { mulberry32 } from '../engine/rng';
import { UNITS, type UnitId } from '../game/data';
import { unitStats } from '../game/army';

/**
 * Deterministic siege simulation. Same input, same result and event log, on any machine: fixed time
 * step, one seeded generator consumed in a fixed order, no clocks and no Math.random. The server
 * will run this to rule on a battle; the client runs it to replay the same battle on screen.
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

export interface BattleUnit { side: 'defender' | 'attacker'; unit: UnitId; hp: number; attack: number; ranged: boolean; alive: boolean }

export type BattleEvent =
  | { t: number; kind: 'shot'; from: number; to: number; hit: boolean }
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

export function simulate(input: BattleInput): BattleResult {
  const rng = mulberry32(input.seed);
  const units: BattleUnit[] = [];
  const muster = (side: BattleUnit['side'], squads: Squad[]) => {
    for (const q of squads) for (let i = 0; i < q.count; i++) {
      const stats = unitStats(q.unit, q.level);
      units.push({ side, unit: q.unit, hp: stats.hp, attack: stats.attack, ranged: UNITS[q.unit].ranged, alive: true });
    }
  };
  muster('defender', input.defenders); muster('attacker', input.attackers);

  const events: BattleEvent[] = [];
  const attackersAtStart = units.filter((u) => u.side === 'attacker').length;
  let gateHp = input.gateHp, breached = gateHp <= 0, exposed = input.exposedCivilians, civiliansLost = 0, t = 0;

  const alive = (side: BattleUnit['side'], melee?: boolean): number[] => {
    const out: number[] = [];
    for (let i = 0; i < units.length; i++) { const u = units[i]; if (u.alive && u.side === side && (melee === undefined || u.ranged !== melee)) out.push(i); }
    return out;
  };
  const pickFrom = (list: number[]): number => list[Math.floor(rng() * list.length)];
  const strike = (from: number, to: number, damage: number, hit: boolean) => {
    events.push({ t, kind: 'shot', from, to, hit });
    if (!hit) return;
    const target = units[to];
    target.hp -= damage;
    if (target.hp <= 0 && target.alive) { target.alive = false; events.push({ t, kind: 'kill', unit: to }); }
  };
  const civilian = (chance: number) => { if (exposed > 0 && rng() < chance) { exposed--; civiliansLost++; events.push({ t, kind: 'civilian' }); } };
  const finish = (winner: BattleResult['winner']): BattleResult => {
    events.push({ t, kind: 'end', winner });
    return { winner, ticks: t, units, events, gateHp: Math.max(0, Math.round(gateHp)), breached, civiliansLost };
  };

  for (t = 1; t <= MAX_TICKS; t++) {
    // 1. Defenders: archers shoot from the wall; the rest throw rocks until the gate falls.
    for (const i of alive('defender')) {
      const foes = alive('attacker');
      if (!foes.length) break;
      const u = units[i];
      if (u.ranged) { if (rng() < 0.45) strike(i, pickFrom(foes), u.attack, true); }
      else if (breached) { const melee = alive('attacker', true); if (rng() < 0.6) strike(i, pickFrom(melee.length ? melee : foes), u.attack * 1.1, true); }
      else if (t > APPROACH_TICKS && rng() < 0.15) strike(i, pickFrom(foes), 3, true);
    }
    // 2. Attackers: archers trade arrows with the wall (cover makes most miss); stray arrows find citizens in the open.
    if (t > 4) for (const i of alive('attacker', false)) {
      const foes = alive('defender');
      if (foes.length && rng() < 0.4) strike(i, pickFrom(foes), units[i].attack, rng() < (breached ? 0.9 : input.cover));
      civilian(0.04);
    }
    if (t > APPROACH_TICKS) {
      const melee = alive('attacker', true);
      if (breached) {
        for (const i of melee) { const foes = alive('defender'); if (!foes.length) break; if (rng() < 0.55) strike(i, pickFrom(foes), units[i].attack, true); civilian(0.03); }
      } else {
        // 3. Ladders: a few attackers duel defenders on the wall, at a height disadvantage.
        for (let l = 0; l < Math.min(input.ladders, melee.length); l++) {
          const climber = melee[l], foes = alive('defender', true), anyFoe = foes.length ? foes : alive('defender');
          if (!anyFoe.length) break;
          const foe = pickFrom(anyFoe);
          if (rng() < 0.6) strike(foe, climber, units[foe].attack * 1.5, true);
          if (units[climber].alive && rng() < 0.45) strike(climber, foe, units[climber].attack * 0.6, true);
        }
        // 4. The gate: a ram breaks it fast, bare hands slowly.
        const crew = alive('attacker', true).length;
        if (crew > 0) {
          gateHp -= input.ram && crew >= 2 ? Math.min(12, 5 + crew * 0.5) : crew * 0.4;
          if (t % 2 === 0) events.push({ t, kind: 'gate', hp: Math.max(0, Math.round(gateHp)) });
          if (gateHp <= 0) { breached = true; events.push({ t, kind: 'breach' }); }
        }
      }
    }
    // 5. Who is left standing?
    const foesLeft = alive('attacker').length, ownLeft = alive('defender').length;
    if (foesLeft === 0 || foesLeft <= attackersAtStart * 0.25) return finish('defender');
    if (ownLeft === 0 && (breached || input.ladders > 0) && t > APPROACH_TICKS + 4) return finish('attacker');
  }
  t = MAX_TICKS;
  return finish('defender');
}

/**
 * Writes reference battles for ports of the simulation (the Go one on the server).
 * Run: npx vite-node tools/battle_vectors.ts
 * Each case is an input plus what src/sim/battle.ts makes of it. A port is correct when it
 * reproduces every case exactly, including the checksum over the whole event log.
 */
import { writeFileSync } from 'node:fs';
import { mulberry32 } from '../src/engine/rng';
import { UNIT_IDS, type UnitId } from '../src/game/data';
import { simulate, type BattleEvent, type BattleInput, type Squad } from '../src/sim/battle';

const KINDS: BattleEvent['kind'][] = ['shot', 'blast', 'kill', 'gate', 'breach', 'civilian', 'end'];
/** 32-bit rolling checksum over the integer fields of every event, in order. */
export function checksum(events: BattleEvent[]): number {
  let h = 17;
  const mix = (v: number) => { h = (Math.imul(h, 31) + (v | 0)) | 0; };
  for (const e of events) {
    mix(e.t); mix(KINDS.indexOf(e.kind));
    if (e.kind === 'shot') { mix(e.from); mix(e.to); mix(e.hit ? 1 : 0); }
    else if (e.kind === 'blast') { mix(e.from); mix(e.to === 'gate' ? -1 : e.to); }
    else if (e.kind === 'kill') mix(e.unit);
    else if (e.kind === 'gate') mix(e.hp);
    else if (e.kind === 'end') mix(e.winner === 'defender' ? 0 : 1);
  }
  return h >>> 0;
}

const rng = mulberry32(20261224), int = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
function army(size: number, engines: boolean): Squad[] {
  const squads: Squad[] = [];
  for (const unit of UNIT_IDS) {
    const engine = unit === 'siege_tower' || unit === 'cannon';
    if (engine ? !engines || rng() < 0.5 : rng() < 0.35) continue;
    squads.push({ unit: unit as UnitId, level: int(1, 3), count: engine ? int(1, 3) : int(1, size) });
  }
  return squads.length ? squads : [{ unit: 'militia', level: 1, count: int(1, size) }];
}

const cases = [];
for (let i = 0; i < 240; i++) {
  const size = [4, 10, 25, 40][i % 4];
  const input: BattleInput = {
    seed: i < 6 ? [0, 1, -1, 2147483647, -2147483648, 4294967295][i] : int(1, 2147483646),
    defenders: i % 17 === 3 ? [] : army(size, i % 3 === 0), attackers: army(size, i % 2 === 0),
    gateHp: i % 13 === 5 ? 0 : int(150, 1400), cover: [0.26, 0.34, 0.42, 0.5, 0.6][i % 5], ram: i % 2 === 1, ladders: int(0, 3), exposedCivilians: i % 4 === 0 ? int(0, 8) : 0,
  };
  const r = simulate(input);
  cases.push({ input, expect: { winner: r.winner, ticks: r.ticks, gateHp: r.gateHp, breached: r.breached, civiliansLost: r.civiliansLost, events: r.events.length, checksum: checksum(r.events), alive: r.units.map((u) => (u.alive ? 1 : 0)).join(''), hp: r.units.map((u) => Math.round(u.hp * 1000) / 1000) } });
}
writeFileSync('docs/battle-sim/vectors.json', `${JSON.stringify({ note: 'Reference battles from src/sim/battle.ts. Regenerate with tools/battle_vectors.ts whenever the simulation or units.json changes.', cases })}\n`);
console.log(cases.length, 'cases;', cases.filter((c) => c.expect.winner === 'attacker').length, 'attacker wins;', cases.filter((c) => c.expect.breached).length, 'breaches');

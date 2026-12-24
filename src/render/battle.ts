import type { Assets } from '../engine/assets';
import type { IsoGrid } from '../engine/iso';
import { hash2 } from '../engine/rng';
import { UNITS, type UnitId } from '../game/data';
import { TICK_SEC, type BattleEvent, type BattleResult } from '../sim/battle';
import { WALL_HEIGHT, type CityLayout } from '../world/city';
import { directionOf } from '../world/citizens';
import { drawCharacter, type CharPose } from './characters';
import type { Actor } from './renderer';

/** Battle ticks shown per real second: the fight plays at twice its simulated speed. */
const TICKS_PER_SEC = (1 / TICK_SEC) * 2;
const BOT_VARIANT = 25, SOLDIER_VARIANT = 24;

/** How the two sides look: which one is the player, and the player's colour. */
export interface BattleLook { playerSide: 'defender' | 'attacker'; colour: string; ram: boolean; ladders: number }

interface Fighter { x: number; y: number; z: number; tx: number; ty: number; tz: number; dir: number; moving: boolean; phase: number; state: 'alive' | 'dying' | 'gone'; fall: number; corpse: number }
interface Shot { ax: number; ay: number; az: number; bx: number; by: number; bz: number; age: number; life: number; ball: boolean }
interface Puff { x: number; y: number; z: number; age: number }

/** The pose of one soldier of a unit type, in the player's colours or the bots'. */
export function soldierPose(assets: Assets, unit: UnitId, mine: boolean, colour: string, base: Pick<CharPose, 'dir' | 'moving' | 'phase' | 'fall'>): CharPose {
  const def = UNITS[unit], gear = def.gear;
  return {
    ...base, variant: mine ? SOLDIER_VARIANT : BOT_VARIANT, sheet: mine ? assets.chars.player : null, mount: def.kind === 'cavalry' ? assets.horse : undefined,
    gear: { spear: gear.includes('spear'), shield: gear.includes('shield'), bow: gear.includes('bow'), plume: mine ? colour : '#f4efe2' },
  };
}

/**
 * Plays a simulated battle on the map. It only illustrates the event log the simulation produced:
 * nothing here decides who wins.
 */
export class BattlePlayback {
  /** Position in the battle, in ticks. */
  time = 0;
  gateHp: number;
  breached = false;
  civiliansLost = 0;
  done = false;
  private cursor = 0;
  private readonly fighters: Fighter[];
  private readonly shots: Shot[] = [];
  private readonly puffs: Puff[] = [];
  private readonly events: BattleEvent[];

  constructor(private readonly result: BattleResult, private readonly city: CityLayout, private readonly assets: Assets, gateHp: number, private readonly look: BattleLook) {
    this.events = result.events; this.gateHp = gateHp;
    const { gate, field, wallSlots } = city;
    const attackers = result.units.filter((u) => u.side === 'attacker');
    const footCount = attackers.filter((u) => u.kind === 'infantry' || u.kind === 'cavalry').length, rangedCount = attackers.filter((u) => u.kind === 'ranged').length;
    const perRow = Math.max(6, Math.min(16, Math.floor((field.x1 - field.x0) / 0.95)));
    const spot = (index: number): [number, number] => [gate.x + ((index % perRow) - (Math.min(perRow, attackers.length) - 1) / 2) * 0.95, field.y0 + 0.8 + Math.floor(index / perRow) * 0.95];
    const backRow = field.y0 + 1.6 + Math.ceil((footCount + rangedCount) / perRow) * 0.95;
    // Cannons and archers hold the wall first; whoever does not fit waits behind the gate.
    const wallOrder = result.units.map((u, i) => ({ u, i })).filter(({ u }) => u.side === 'defender' && u.kind !== 'tower' && u.kind !== 'cavalry')
      .sort((a, b) => rank(a.u.kind) - rank(b.u.kind));
    const slotOf = new Map<number, number>();
    wallOrder.forEach(({ i }, k) => slotOf.set(i, k));
    let yard = 0, foot = 0, ranged = 0, towers = 0, cannons = 0;
    this.fighters = result.units.map((u, i) => {
      const f: Fighter = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, dir: 3, moving: false, phase: 0, state: 'alive', fall: 0, corpse: 0 };
      if (u.side === 'defender') {
        const slot = wallSlots[slotOf.get(i) ?? -1];
        if (slot) { f.x = f.tx = slot.x; f.y = f.ty = slot.y; f.z = f.tz = slot.z; f.dir = slot.dir; }
        else { const k = yard++; f.x = f.tx = gate.x - 2.4 + (k % 5) * 1.2; f.y = f.ty = gate.y - 3.2 - Math.floor(k / 5) * 1.1; f.dir = 0; if (u.kind === 'tower') f.state = 'gone'; }
      } else {
        let sx: number, sy: number;
        if (u.kind === 'tower') { const k = towers++; sx = gate.x + (k % 2 ? -1 : 1) * (5.2 + Math.floor(k / 2) * 2.6); sy = gate.y + 1.5; f.x = sx; f.y = sy + 9; }
        else if (u.kind === 'cannon') { const k = cannons++; sx = gate.x + (k % 2 ? -1 : 1) * (1.5 + Math.floor(k / 2) * 2.2); sy = backRow; f.x = sx; f.y = sy + 6; }
        else { [sx, sy] = spot(u.kind === 'ranged' ? footCount + ranged++ : foot++); f.x = sx; f.y = sy + 6; } // marches in from beyond the field
        f.tx = sx; f.ty = sy;
      }
      return f;
    });
  }

  get total(): number { return this.result.ticks; }
  /** Soldiers still standing on a side (engines are not counted). */
  alive(side: 'defender' | 'attacker'): number { return this.result.units.reduce((n, u, i) => n + (u.side === side && u.kind !== 'tower' && u.kind !== 'cannon' && this.fighters[i].state === 'alive' ? 1 : 0), 0); }

  skip(): void { this.time = this.result.ticks; this.update(0); }

  update(dt: number): void {
    if (this.done) return;
    this.time = Math.min(this.result.ticks, this.time + dt * TICKS_PER_SEC);
    const { gate } = this.city, units = this.result.units;
    while (this.cursor < this.events.length && this.events[this.cursor].t <= this.time) {
      const e = this.events[this.cursor++];
      if (e.kind === 'shot') {
        const a = this.fighters[e.from], b = this.fighters[e.to], miss = e.hit ? 0 : 0.8;
        this.shots.push({ ax: a.x, ay: a.y, az: a.z + 0.9, bx: b.x + miss * (hash2(this.cursor, 1) - 0.5) * 2, by: b.y + miss, bz: e.hit ? b.z + 0.6 : b.z, age: 0, life: 0.32, ball: false });
      } else if (e.kind === 'blast') {
        const a = this.fighters[e.from], b = e.to === 'gate' ? { x: gate.x, y: gate.y, z: 1 } : this.fighters[e.to];
        this.shots.push({ ax: a.x, ay: a.y, az: a.z + 0.5, bx: b.x, by: b.y, bz: b.z + 0.3, age: 0, life: 0.4, ball: true });
        this.puffs.push({ x: a.x, y: a.y + (units[e.from].side === 'defender' ? 0.5 : -0.5), z: a.z + 0.6, age: 0 });
      } else if (e.kind === 'kill') { const f = this.fighters[e.unit], kind = units[e.unit].kind; if (f.state === 'alive') f.state = kind === 'tower' || kind === 'cannon' ? 'gone' : 'dying'; }
      else if (e.kind === 'gate') this.gateHp = e.hp;
      else if (e.kind === 'breach') {
        this.breached = true; this.gateHp = 0;
        this.fighters.forEach((f, i) => { // everyone who fights hand to hand heads for the gateway
          const kind = units[i].kind;
          if (f.state !== 'alive' || (kind !== 'infantry' && kind !== 'cavalry')) return;
          const r = hash2(i, 5) - 0.5, d = hash2(i, 9);
          if (units[i].side === 'attacker') { f.tx = gate.x + r * 3; f.ty = gate.y - 2.5 - d * 2.5; }
          else { f.tx = gate.x + r * 3.4; f.ty = gate.y - 5 - d * 2; f.tz = 0; }
        });
      } else if (e.kind === 'civilian') this.civiliansLost++;
      else if (e.kind === 'end') this.done = true;
    }
    // After the march-in, the melee line closes on the wall.
    if (this.time > 6 && !this.breached) this.fighters.forEach((f, i) => { const u = units[i]; if (u.side === 'attacker' && (u.kind === 'infantry' || u.kind === 'cavalry') && f.state === 'alive') f.ty = Math.min(f.ty, gate.y + 1.6 + hash2(i, 3) * 1.4); });
    for (const f of this.fighters) {
      if (f.state === 'dying') { f.fall = Math.min(1, f.fall + dt / 0.4); f.z = Math.max(0, f.z - dt * 6); if (f.fall >= 1 && (f.corpse += dt) > 5) f.state = 'gone'; f.moving = false; continue; }
      if (f.state === 'gone') continue;
      const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy), step = 2.4 * dt;
      f.z += Math.max(-dt * 6, Math.min(dt * 6, f.tz - f.z));
      if (d <= step || d === 0) { f.x = f.tx; f.y = f.ty; f.moving = false; }
      else { f.x += (dx / d) * step; f.y += (dy / d) * step; f.moving = true; f.phase += step * 9; f.dir = directionOf(dx, dy); }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) if ((this.shots[i].age += dt) > this.shots[i].life) this.shots.splice(i, 1);
    for (let i = this.puffs.length - 1; i >= 0; i--) if ((this.puffs[i].age += dt) > 0.7) this.puffs.splice(i, 1);
  }

  actors(): Actor[] {
    const out: Actor[] = [], { gate } = this.city, { sprites } = this.assets, { playerSide, colour } = this.look;
    this.fighters.forEach((f, i) => {
      if (f.state === 'gone') return;
      const u = this.result.units[i], defender = u.side === 'defender';
      if (u.kind === 'tower' || u.kind === 'cannon') {
        const s = sprites[u.kind === 'tower' ? 'siege_tower_y' : defender ? 'cannon_sw' : 'cannon_ne'];
        if (s) out.push({ x: f.x, y: f.y, z: f.z > 0.05 ? f.z : undefined, draw: (g, px, py) => g.drawImage(s.image, px - Math.round(s.w / 2), py - s.h + (u.kind === 'tower' ? 14 : 4)) });
        return;
      }
      out.push({ x: f.x, y: f.y, z: f.z > 0.05 ? f.z : undefined, draw: (g, px, py) => drawCharacter(g, this.assets.chars, px, py,
        soldierPose(this.assets, u.unit, u.side === playerSide, colour, { dir: f.moving || defender ? f.dir : 3, moving: f.moving, phase: f.phase, fall: f.fall || undefined })) });
    });
    const prop = (name: string, x: number, y: number, bob = 0) => {
      const s = sprites[name];
      if (s) out.push({ x: x + s.fw / 2, y: y + s.fh, draw: (g) => { const p = this.project(x, y); g.drawImage(s.image, Math.round(p.x + s.ax), Math.round(p.y + s.ay + bob)); } });
    };
    if (this.time > 6) {
      if (this.look.ram && !this.breached) prop('battering_ram_y', gate.x - 1.1, gate.y + 1.3, Math.round(Math.pow(Math.max(0, Math.sin(this.time * 2.2)), 3) * -5));
      for (let l = 0; l < this.look.ladders; l++) prop('ladder', gate.x + (l % 2 ? -1 : 1) * (7 + Math.floor(l / 2) * 3), gate.y + 1.02);
    }
    return out;
  }

  /** Arrows, cannonballs and powder smoke, drawn over everything. */
  overlay(g: CanvasRenderingContext2D): void {
    for (const a of this.shots) {
      const arc = a.ball ? 0.6 : 1.6;
      const at = (f: number) => this.project(a.ax + (a.bx - a.ax) * f, a.ay + (a.by - a.ay) * f, a.az + (a.bz - a.az) * f + arc * 4 * f * (1 - f) * 0.5);
      const f = a.age / a.life, p = at(f), q = at(Math.max(0, f - 0.18));
      if (a.ball) { g.fillStyle = '#1a1420'; g.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3); g.fillStyle = '#f7b23e'; g.fillRect(Math.round(q.x), Math.round(q.y), 1, 1); continue; }
      g.strokeStyle = '#1a1420'; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(q.x) + 0.5, Math.round(q.y) + 0.5); g.lineTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5); g.stroke();
      g.fillStyle = '#f4efe2'; g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
    for (const s of this.puffs) {
      const p = this.project(s.x, s.y, s.z + s.age * 0.8), r = 2 + Math.floor(s.age * 8);
      g.fillStyle = s.age < 0.12 ? '#ffd96a' : s.age < 0.4 ? '#d9d6cc' : '#a8958c';
      g.fillRect(Math.round(p.x) - r, Math.round(p.y) - r + 1, r * 2, r * 2 - 2); g.fillRect(Math.round(p.x) - r + 1, Math.round(p.y) - r, r * 2 - 2, r * 2);
    }
  }

  private project: IsoGrid['project'] = () => ({ x: 0, y: 0 });
  /** The playback needs the grid to place props and shots; main hands it over once. */
  bind(grid: IsoGrid): this { this.project = (x, y, z) => grid.project(x, y, z); return this; }
}

const rank = (kind: string): number => (kind === 'cannon' ? 0 : kind === 'ranged' ? 1 : 2);

/** The standing garrison when there is no battle: guns and archers on the wall walk, riders drawn up inside the gate. */
/** The guard drawn up before the main gate: this many ranks, this many men in each (half on either side of the road). */
const GUARD_RANKS = 4, GUARD_FILE = 6;
export function garrisonActors(city: CityLayout, assets: Assets, squads: Array<{ unit: UnitId; count: number }>, colour: string): Actor[] {
  const out: Actor[] = [];
  let slot = 0, riders = 0, cannons = 0;
  const foot: UnitId[] = [];
  for (const q of [...squads].sort((a, b) => rank(UNITS[a.unit].kind) - rank(UNITS[b.unit].kind))) {
    const kind = UNITS[q.unit].kind;
    if (kind === 'tower') continue; // kept in the workshop until an expedition
    for (let i = 0; i < q.count; i++) {
      if (kind === 'cavalry') {
        if (riders >= 10) break;
        const k = riders++;
        out.push({ x: city.gate.x - 2.4 + (k % 5) * 1.2, y: city.gate.y - 3.4 - Math.floor(k / 5) * 1.2, soldier: true, draw: (g, px, py) => drawCharacter(g, assets.chars, px, py, soldierPose(assets, q.unit, true, colour, { dir: 0, moving: false, phase: 0 })) });
        continue;
      }
      if (kind === 'cannon') { cannons++; continue; }
      foot.push(q.unit);
    }
  }
  // Men on foot are shared out: every other one to the guard before the gate (up to four ranks), the rest to the wall.
  const guards: UnitId[] = [], wall: UnitId[] = [];
  foot.sort((a, b) => Number(UNITS[b].kind === 'ranged') - Number(UNITS[a].kind === 'ranged'));
  const archers = foot.filter((u) => UNITS[u].kind === 'ranged'), others = foot.filter((u) => UNITS[u].kind !== 'ranged');
  // Archers belong on the wall, spears at the gate; each fills in for the other when short.
  while (archers.length || others.length) {
    const toGuard = guards.length < GUARD_RANKS * GUARD_FILE && guards.length <= wall.length;
    const unit = toGuard ? others.shift() ?? archers.shift() : (wall.length % 2 ? others.shift() ?? archers.shift() : archers.shift() ?? others.shift());
    if (unit) (toGuard ? guards : wall).push(unit);
  }
  const armed = (unit: UnitId, dir: number, on: 'wall' | 'gate'): CharPose => {
    const pose = soldierPose(assets, unit, true, colour, { dir, moving: false, phase: 0 }), gear = pose.gear!;
    if (!gear.bow && !gear.spear) gear.spear = true; // nobody stands guard empty-handed
    if (on === 'wall' && gear.bow) gear.spear = false;
    return pose;
  };
  guards.forEach((unit, k) => {
    const rank = Math.floor(k / GUARD_FILE), file = k % GUARD_FILE, side = file % 2 ? 1 : -1, pose = armed(unit, 7, 'gate');
    out.push({ x: city.gate.x + side * (1.7 + Math.floor(file / 2) * 0.85), y: city.gate.y + 3.2 + rank * 0.9, soldier: true, draw: (g, px, py) => drawCharacter(g, assets.chars, px, py, pose) });
  });
  for (let i = 0; i < cannons + wall.length; i++) {
    {
      const kind = i < cannons ? 'cannon' : 'foot', unit = wall[i - cannons];
      const s = city.wallSlots[slot++];
      if (!s) break;
      if (kind === 'cannon') { const sprite = assets.sprites.cannon_sw; out.push({ x: s.x, y: s.y, z: WALL_HEIGHT, draw: (g, px, py) => g.drawImage(sprite.image, px - Math.round(sprite.w / 2), py - sprite.h + 4) }); }
      else { const pose = armed(unit, s.dir, 'wall'); out.push({ x: s.x, y: s.y, z: WALL_HEIGHT, soldier: true, draw: (g, px, py) => drawCharacter(g, assets.chars, px, py, pose) }); }
    }
  }
  return out;
}

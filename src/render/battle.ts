import type { Assets } from '../engine/assets';
import type { IsoGrid } from '../engine/iso';
import { hash2 } from '../engine/rng';
import { UNITS } from '../game/data';
import { TICK_SEC, type BattleEvent, type BattleResult } from '../sim/battle';
import { WALL_HEIGHT, type CityLayout } from '../world/city';
import { directionOf } from '../world/citizens';
import { drawCharacter } from './characters';
import type { Actor } from './renderer';

/** Battle ticks shown per real second: the fight plays at twice its simulated speed. */
const TICKS_PER_SEC = (1 / TICK_SEC) * 2;
const DEFENDER_VARIANT = 24, ATTACKER_VARIANT = 25;

interface Fighter { x: number; y: number; z: number; tx: number; ty: number; tz: number; dir: number; moving: boolean; phase: number; state: 'alive' | 'dying' | 'gone'; fall: number; corpse: number }
interface Arrow { ax: number; ay: number; az: number; bx: number; by: number; bz: number; age: number; life: number }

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
  private readonly arrows: Arrow[] = [];
  private readonly events: BattleEvent[];

  constructor(private readonly result: BattleResult, private readonly city: CityLayout, private readonly assets: Assets, gateHp: number, private readonly siege: { ram: boolean; ladders: number }) {
    this.events = result.events; this.gateHp = gateHp;
    const { gate, field, wallSlots } = city;
    let onWall = 0, melee = 0, ranged = 0;
    const attackers = result.units.filter((u) => u.side === 'attacker'), meleeCount = attackers.filter((u) => !u.ranged).length;
    const perRow = Math.max(6, Math.min(16, Math.floor((field.x1 - field.x0) / 0.95)));
    const spot = (index: number): [number, number] => [gate.x + ((index % perRow) - (Math.min(perRow, attackers.length) - 1) / 2) * 0.95, field.y0 + 0.8 + Math.floor(index / perRow) * 0.95];
    this.fighters = result.units.map((u) => {
      const f: Fighter = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, dir: 3, moving: false, phase: 0, state: 'alive', fall: 0, corpse: 0 };
      if (u.side === 'defender') {
        const slot = wallSlots[onWall++];
        if (slot) { f.x = f.tx = slot.x; f.y = f.ty = slot.y; f.z = f.tz = slot.z; f.dir = slot.dir; }
        else { const k = onWall - wallSlots.length; f.x = f.tx = gate.x - 1.5 + (k % 4); f.y = f.ty = gate.y - 3 - Math.floor(k / 4) * 0.9; f.dir = 0; }
      } else {
        const [sx, sy] = spot(u.ranged ? meleeCount + ranged++ : melee++);
        f.tx = sx; f.ty = sy; f.x = sx; f.y = sy + 6; // marches in from beyond the field
      }
      return f;
    });
  }

  get total(): number { return this.result.ticks; }
  alive(side: 'defender' | 'attacker'): number { return this.result.units.reduce((n, u, i) => n + (u.side === side && this.fighters[i].state === 'alive' ? 1 : 0), 0); }

  skip(): void { this.time = this.result.ticks; this.update(0); }

  update(dt: number): void {
    if (this.done) return;
    this.time = Math.min(this.result.ticks, this.time + dt * TICKS_PER_SEC);
    const { gate } = this.city, units = this.result.units;
    while (this.cursor < this.events.length && this.events[this.cursor].t <= this.time) {
      const e = this.events[this.cursor++];
      if (e.kind === 'shot') {
        const a = this.fighters[e.from], b = this.fighters[e.to], miss = e.hit ? 0 : 0.8;
        this.arrows.push({ ax: a.x, ay: a.y, az: a.z + 0.9, bx: b.x + miss * (hash2(this.cursor, 1) - 0.5) * 2, by: b.y + miss, bz: e.hit ? b.z + 0.6 : b.z, age: 0, life: 0.32 });
      } else if (e.kind === 'kill') { const f = this.fighters[e.unit]; if (f.state === 'alive') f.state = 'dying'; }
      else if (e.kind === 'gate') this.gateHp = e.hp;
      else if (e.kind === 'breach') {
        this.breached = true; this.gateHp = 0;
        this.fighters.forEach((f, i) => { // everyone who fights hand to hand heads for the gateway
          if (f.state !== 'alive' || units[i].ranged) return;
          const r = hash2(i, 5) - 0.5, d = hash2(i, 9);
          if (units[i].side === 'attacker') { f.tx = gate.x + r * 3; f.ty = gate.y - 2.5 - d * 2.5; }
          else { f.tx = gate.x + r * 3.4; f.ty = gate.y - 5 - d * 2; f.tz = 0; }
        });
      } else if (e.kind === 'civilian') this.civiliansLost++;
      else if (e.kind === 'end') this.done = true;
    }
    // After the march-in, the melee line closes on the wall.
    if (this.time > 6 && !this.breached) this.fighters.forEach((f, i) => { if (units[i].side === 'attacker' && !units[i].ranged && f.state === 'alive') f.ty = Math.min(f.ty, gate.y + 1.6 + hash2(i, 3) * 1.4); });
    for (const f of this.fighters) {
      if (f.state === 'dying') { f.fall = Math.min(1, f.fall + dt / 0.4); f.z = Math.max(0, f.z - dt * 6); if (f.fall >= 1 && (f.corpse += dt) > 5) f.state = 'gone'; f.moving = false; continue; }
      if (f.state === 'gone') continue;
      const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy), step = 2.4 * dt;
      f.z += Math.max(-dt * 6, Math.min(dt * 6, f.tz - f.z));
      if (d <= step || d === 0) { f.x = f.tx; f.y = f.ty; f.moving = false; }
      else { f.x += (dx / d) * step; f.y += (dy / d) * step; f.moving = true; f.phase += step * 9; f.dir = directionOf(dx, dy); }
    }
    for (let i = this.arrows.length - 1; i >= 0; i--) if ((this.arrows[i].age += dt) > this.arrows[i].life) this.arrows.splice(i, 1);
  }

  actors(): Actor[] {
    const out: Actor[] = [], { gate } = this.city, chars = this.assets.chars;
    this.fighters.forEach((f, i) => {
      if (f.state === 'gone') return;
      const u = this.result.units[i], gear = UNITS[u.unit].gear, defender = u.side === 'defender';
      out.push({ x: f.x, y: f.y, z: f.z > 0.05 ? f.z : undefined, draw: (g, px, py) => drawCharacter(g, chars, px, py, {
        variant: defender ? DEFENDER_VARIANT : ATTACKER_VARIANT, dir: f.moving || defender ? f.dir : 3, moving: f.moving, phase: f.phase, fall: f.fall || undefined,
        gear: { spear: gear.includes('spear'), shield: gear.includes('shield'), bow: gear.includes('bow'), plume: defender ? '#dc5a34' : '#f4efe2' },
      }) });
    });
    const prop = (name: string, x: number, y: number, bob = 0) => {
      const s = this.assets.sprites[name];
      if (s) out.push({ x: x + s.fw / 2, y: y + s.fh, draw: (g) => { const p = this.project(x, y); g.drawImage(s.image, Math.round(p.x + s.ax), Math.round(p.y + s.ay + bob)); } });
    };
    if (this.time > 6) {
      if (this.siege.ram && !this.breached) prop('battering_ram_y', gate.x - 1.1, gate.y + 1.3, Math.round(Math.pow(Math.max(0, Math.sin(this.time * 2.2)), 3) * -5));
      for (let l = 0; l < this.siege.ladders; l++) prop('ladder', gate.x + (l % 2 ? -1 : 1) * (7 + Math.floor(l / 2) * 3), gate.y + 1.02);
    }
    return out;
  }

  /** Arrows and thrown rocks, drawn over everything. */
  overlay(g: CanvasRenderingContext2D): void {
    for (const a of this.arrows) {
      const at = (f: number) => this.project(a.ax + (a.bx - a.ax) * f, a.ay + (a.by - a.ay) * f, a.az + (a.bz - a.az) * f + 1.6 * 4 * f * (1 - f) * 0.5);
      const f = a.age / a.life, p = at(f), q = at(Math.max(0, f - 0.18));
      g.strokeStyle = '#1a1420'; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(q.x) + 0.5, Math.round(q.y) + 0.5); g.lineTo(Math.round(p.x) + 0.5, Math.round(p.y) + 0.5); g.stroke();
      g.fillStyle = '#f4efe2'; g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
  }

  private project: IsoGrid['project'] = () => ({ x: 0, y: 0 });
  /** The playback needs the grid to place props and arrows; main hands it over once. */
  bind(grid: IsoGrid): this { this.project = (x, y, z) => grid.project(x, y, z); return this; }
}

/** The standing garrison on the wall walk when there is no battle. */
export function garrisonActors(city: CityLayout, assets: Assets, squads: Array<{ unit: keyof typeof UNITS; count: number }>): Actor[] {
  const out: Actor[] = [];
  let slot = 0;
  // Archers take the wall first: that is where they fight from.
  for (const q of [...squads].sort((a, b) => Number(UNITS[b.unit].ranged) - Number(UNITS[a.unit].ranged))) for (let i = 0; i < q.count && slot < city.wallSlots.length; i++, slot++) {
    const s = city.wallSlots[slot], gear = UNITS[q.unit].gear;
    out.push({ x: s.x, y: s.y, z: WALL_HEIGHT, draw: (g, px, py) => drawCharacter(g, assets.chars, px, py, { variant: DEFENDER_VARIANT, dir: s.dir, moving: false, phase: 0, gear: { spear: gear.includes('spear'), shield: gear.includes('shield'), bow: gear.includes('bow') } }) });
  }
  return out;
}

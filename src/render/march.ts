import type { Assets } from '../engine/assets';
import type { IsoGrid } from '../engine/iso';
import { UNITS, type UnitId } from '../game/data';
import type { CityLayout } from '../world/city';
import { directionOf } from '../world/citizens';
import { soldierPose } from './battle';
import { drawCharacter } from './characters';
import type { Actor } from './renderer';

interface Waypoint { x: number; y: number; /** Do not set off for this point before this moment. */ at: number }
interface Walker { unit: UnitId; x: number; y: number; path: Waypoint[]; next: number; dir: number; moving: boolean; phase: number }

const ACROSS = 4, GAP = 0.8, SPEED = 2.2, MAX_SHOWN = 64;

/**
 * Troops forming up and marching through the main gate: out when an expedition leaves, back in when
 * it returns. Only a picture of what the game state already says; nothing here changes the game.
 */
export class Parade {
  /** How far the gate stands open, 0 (shut) to 1. */
  door = 0;
  private walkers: Walker[] = [];
  private time = 0;
  private openAt = Infinity; private closeAt = Infinity; private openFor = 1.5;
  private colour = '#b8352a';

  constructor(private city: CityLayout, private readonly assets: Assets) {}

  get active(): boolean { return this.walkers.length > 0 || this.door > 0; }
  /** The city was rebuilt (new buildings or bigger walls): march on the new map. */
  setCity(city: CityLayout): void { this.city = city; }

  private line(squads: Array<{ unit: UnitId; count: number }>): UnitId[] {
    const line: UnitId[] = [];
    for (const q of squads) for (let i = 0; i < q.count; i++) line.push(q.unit);
    // A very large army is shown as a column of this many: the picture, not the count, is what matters here.
    return line.length > MAX_SHOWN ? line.filter((_, i) => Math.floor((i * MAX_SHOWN) / line.length) !== Math.floor(((i - 1) * MAX_SHOWN) / line.length) || i === 0) : line;
  }

  private begin(colour: string): void { this.walkers = []; this.time = 0; this.colour = colour; this.door = 0; }

  /** Muster inside the gate, wait for it to open, then march out and away down the road. */
  depart(squads: Array<{ unit: UnitId; count: number }>, colour: string): void {
    this.begin(colour);
    const { gate, size } = this.city, line = this.line(squads), rows = Math.ceil(line.length / ACROSS), inside = gate.y - 1; // gate.y is the wall walk; the passage runs from here outwards
    const mustered = 3.2 + rows * 0.12;
    this.openFor = 1.5; this.openAt = mustered - 1.5;
    line.forEach((unit, k) => {
      const r = Math.floor(k / ACROSS), c = (k % ACROSS) - (ACROSS - 1) / 2, side = k % 2 ? 1 : -1;
      const start = { x: gate.x + side * (3 + ((k * 1.7) % 7)), y: inside - 1.4 };
      this.walkers.push({ unit, ...start, next: 0, dir: 0, moving: false, phase: k, path: [
        { x: gate.x + c * GAP, y: inside - 2.6 - r * GAP, at: 0 },
        { x: gate.x + c * 0.45, y: inside - 0.8, at: mustered + r * 0.5 },
        { x: gate.x + c * 0.45, y: gate.y + 2.6, at: 0 },
        { x: gate.x + c * GAP, y: size + 1.5, at: 0 },
      ] });
    });
    this.closeAt = mustered + rows * 0.5 + (2.6 + rows * GAP + 5) / SPEED + 0.6;
  }

  /** Come up the road, form ranks before the gate, wait for it to open slowly, march in, and fall out inside. */
  arrive(squads: Array<{ unit: UnitId; count: number }>, colour: string): void {
    this.begin(colour);
    const { gate, size } = this.city, line = this.line(squads), rows = Math.ceil(line.length / ACROSS), inside = gate.y - 1;
    const halted = (size + 1 - (gate.y + 3.6)) / SPEED + 0.5;
    this.openFor = 2.6; this.openAt = halted;
    const enter = halted + this.openFor, allIn = enter + rows * 0.5 + (4.4 + rows * GAP * 2 + 3.5) / SPEED;
    line.forEach((unit, k) => {
      const r = Math.floor(k / ACROSS), c = (k % ACROSS) - (ACROSS - 1) / 2, side = k % 2 ? 1 : -1;
      this.walkers.push({ unit, x: gate.x + c * GAP, y: size + 1 + r * GAP, next: 0, dir: 4, moving: false, phase: k, path: [
        { x: gate.x + c * GAP, y: gate.y + 3.6 + r * GAP, at: 0 },
        { x: gate.x + c * 0.45, y: gate.y + 2.4, at: enter + r * 0.5 },
        { x: gate.x + c * 0.45, y: inside - 0.8, at: 0 },
        { x: gate.x + c * GAP, y: inside - 2.6 - (rows - 1 - r) * GAP, at: 0 },
        { x: gate.x + side * (3 + ((k * 1.7) % 7)), y: inside - 1.4, at: allIn + 1 }, // dismissed: back to their posts
      ] });
    });
    this.closeAt = allIn - 3.5 / SPEED;
  }

  update(dt: number): void {
    if (!this.active && this.openAt === Infinity) return;
    this.time += dt;
    const opening = Math.max(0, Math.min(1, (this.time - this.openAt) / this.openFor)), closing = Math.max(0, Math.min(1, (this.time - this.closeAt) / 1.4));
    this.door = opening * (1 - closing);
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i], target = w.path[w.next];
      if (!target) { this.walkers.splice(i, 1); continue; }
      if (this.time < target.at) { w.moving = false; if (w.next > 0 && w.next < w.path.length - 1) w.dir = w.path[w.next].y < w.y ? 4 : 0; continue; }
      const dx = target.x - w.x, dy = target.y - w.y, d = Math.hypot(dx, dy), step = SPEED * dt;
      if (d <= step || d === 0) { w.x = target.x; w.y = target.y; w.next++; w.moving = false; }
      else { w.x += (dx / d) * step; w.y += (dy / d) * step; w.moving = true; w.phase += step * 9; w.dir = directionOf(dx, dy); }
    }
    if (!this.walkers.length && closing >= 1) { this.openAt = this.closeAt = Infinity; this.door = 0; }
  }

  actors(): Actor[] {
    // Inside the gate tower they are under its roof: only seen again in the archway or beyond it.
    const { gate } = this.city;
    return this.walkers.filter((w) => w.y < gate.y - 1.4 || w.y > gate.y + 1.1).map((w): Actor => {
      const kind = UNITS[w.unit].kind;
      if (kind === 'tower' || kind === 'cannon') {
        const s = this.assets.sprites[kind === 'tower' ? 'siege_tower_y' : 'cannon_ne'];
        return { x: w.x, y: w.y, soldier: true, draw: (g, px, py) => { if (s) g.drawImage(s.image, px - Math.round(s.w / 2), py - s.h + (kind === 'tower' ? 14 : 4)); } };
      }
      return { x: w.x, y: w.y, soldier: true, draw: (g, px, py) => drawCharacter(g, this.assets.chars, px, py, soldierPose(this.assets, w.unit, true, this.colour, { dir: w.dir, moving: w.moving, phase: w.phase })) };
    });
  }
}

/** Where the doorway sits in the gate tower's picture: columns 89–169, base sloping 1 in 2, an arch about 60 px tall. */
const ARCH = { x0: 89, x1: 169, baseY: 251, height: 60 };

/**
 * The two leaves of the main gate, drawn over the gate tower's archway. `open` slides them apart.
 * Returns null when this map has no such gate.
 */
export function gateDoor(city: CityLayout, grid: IsoGrid, assets: Assets, open: number): Actor | null {
  const tower = city.placements.find((p) => p.sprite === 'gate_tower_y'), def = assets.sprites.gate_tower_y;
  if (!tower || !def || open >= 0.98) return null;
  const origin = grid.project(tower.x, tower.y), left = Math.round(origin.x + def.ax), top = Math.round(origin.y + def.ay);
  const width = ARCH.x1 - ARCH.x0, leaf = (width / 2) * (1 - open);
  return {
    x: tower.x + def.fw / 2, y: tower.y + def.fh + 0.02,
    draw: (g) => {
      for (let i = 0; i <= width; i++) {
        const fromEdge = Math.min(i, width - i);
        if (fromEdge > leaf) continue; // the gap between the leaves
        const u = i / width, base = ARCH.baseY + i * 0.5, h = Math.round(ARCH.height * Math.sqrt(Math.max(0, 1 - Math.pow(2 * u - 1, 4)))) - 3;
        if (h < 2) continue;
        const x = left + ARCH.x0 + i, y = top + Math.round(base) - h;
        g.fillStyle = fromEdge % 9 === 8 ? '#5c1a22' : Math.abs(fromEdge - leaf) < 1.5 ? '#3d2a26' : '#8c2426'; g.fillRect(x, y, 1, h);
        g.fillStyle = '#c9a03a';
        if (fromEdge % 9 === 4) for (let s = 8; s < h - 4; s += 12) g.fillRect(x, y + s, 1, 2); // studs
        g.fillStyle = '#1a1420'; g.fillRect(x, y, 1, 1);
      }
    },
  };
}

/** How many soldiers walk the rounds: none for a handful of men, then two for every ten, ten at most. */
export const patrolSize = (soldiers: number): number => (soldiers < 10 ? 0 : Math.min(10, Math.floor(soldiers / 10) * 2));

/**
 * The watch: a column of spearmen, two abreast, walking a circuit of the main streets.
 * Decoration only; the men are still counted in the garrison.
 */
export class Patrol {
  private count = 0;
  private travelled = 0;
  private route: Array<[number, number]> = [];
  private length = 0;
  private colour = '#b8352a';

  constructor(city: CityLayout, private readonly assets: Assets) { this.setCity(city); }

  /** Round the block between the two main roads and the two avenues. */
  setCity(city: CityLayout): void {
    const a = city.gate.x, b = 44.5;
    this.route = [[a, a], [b, a], [b, b], [a, b]];
    this.length = this.route.reduce((sum, p, i) => { const q = this.route[(i + 1) % this.route.length]; return sum + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
  }
  set(count: number, colour: string): void { this.count = count; this.colour = colour; }
  update(dt: number): void { if (this.count) this.travelled = (this.travelled + dt * 1.15) % this.length; }

  /** The point `s` tiles round the circuit, and which way the road runs there. */
  private at(s: number): { x: number; y: number; dx: number; dy: number } {
    let left = ((s % this.length) + this.length) % this.length;
    for (let i = 0; i < this.route.length; i++) {
      const p = this.route[i], q = this.route[(i + 1) % this.route.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (left <= d) { const dx = (q[0] - p[0]) / d, dy = (q[1] - p[1]) / d; return { x: p[0] + dx * left, y: p[1] + dy * left, dx, dy }; }
      left -= d;
    }
    return { x: this.route[0][0], y: this.route[0][1], dx: 1, dy: 0 };
  }

  actors(): Actor[] {
    const out: Actor[] = [];
    for (let k = 0; k < this.count; k++) {
      const p = this.at(this.travelled - Math.floor(k / 2) * 0.95), across = k % 2 ? 0.34 : -0.34;
      const pose = soldierPose(this.assets, 'spearman', true, this.colour, { dir: directionOf(p.dx, p.dy), moving: true, phase: this.travelled * 9 });
      out.push({ x: p.x - p.dy * across, y: p.y + p.dx * across, soldier: true, draw: (g, px, py) => drawCharacter(g, this.assets.chars, px, py, pose) });
    }
    return out;
  }
}

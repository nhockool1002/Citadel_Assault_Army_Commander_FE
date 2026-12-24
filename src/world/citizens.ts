import type { CharAtlasDef } from '../engine/assets';
import type { Rng } from '../engine/rng';
import { pick } from '../engine/rng';
import { JOB_IDS, type JobId } from '../game/data';
import { WALKABLE, type CityLayout } from './city';
import type { Footprint } from './placement';

export interface Citizen {
  id: number;
  kind: string;
  /** Costume variant in the character atlas. */
  variant: number;
  job: JobId | 'idle';
  x: number;
  y: number;
  /** 0–7: S, SE, E, NE, N, NW, W, SW (screen directions). */
  dir: number;
  moving: boolean;
  /** Walk-cycle phase in radians. */
  phase: number;
  speed: number;
  path: Array<[number, number]>;
  step: number;
  wait: number;
  offsetX: number;
  offsetY: number;
  /** Inside a house during an alarm: not drawn. */
  hidden: boolean;
  /** During an alarm: has a bed to run to (true) or is left in the street (false). */
  sheltered: boolean;
}

/** Tiles (as x * size + y) where each job is done, and the doorsteps of the houses. */
export interface Sites { work: Record<JobId, number[]>; doors: number[] }

const JOB_LOOK: Record<JobId | 'idle', string[]> = {
  fisher: ['peasant', 'porter'], farmer: ['peasant', 'peasant', 'porter'], hunter: ['peasant'], lumberjack: ['porter', 'peasant'], mason: ['peasant'],
  idle: ['lady', 'scholar', 'merchant', 'child', 'elder', 'monk', 'lady'],
};
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** World velocity → sprite row. World +x is screen south-east, +y is south-west. */
export const directionOf = (vx: number, vy: number): number =>
  (((1 - Math.round(Math.atan2(vy, vx) / (Math.PI / 4))) % 8) + 8) % 8;

/** Tiles citizens may stand on: streets, squares and paths not covered by a footprint. */
export function buildWalkGrid(city: CityLayout, footprints: Footprint[]): Uint8Array {
  const n = city.size, walk = new Uint8Array(n * n);
  for (let i = 0; i < walk.length; i++) walk[i] = WALKABLE.has(city.tiles[i]) ? 1 : 0;
  for (const f of footprints)
    for (let x = Math.max(0, Math.floor(f.x + 0.02)); x <= Math.min(n - 1, Math.floor(f.x + f.fw - 0.02)); x++)
      for (let y = Math.max(0, Math.floor(f.y + 0.02)); y <= Math.min(n - 1, Math.floor(f.y + f.fh - 0.02)); y++)
        walk[x * n + y] = 0;
  return walk;
}

/** Work out where each job happens from what is on the map. */
export function findSites(city: CityLayout, walk: Uint8Array, things: Array<Footprint & { sprite: string; role: string }>): Sites {
  const n = city.size, { x0, y0, x1, y1 } = city.buildZone;
  const near = (x: number, y: number, r: number, test: (tx: number, ty: number) => boolean) => {
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) { const tx = x + dx, ty = y + dy; if (tx >= 0 && ty >= 0 && tx < n && ty < n && test(tx, ty)) return true; }
    return false;
  };
  const closeTo = (x: number, y: number, r: number, match: (t: { sprite: string; role: string }) => boolean) =>
    things.some((t) => match(t) && x + 0.5 > t.x - r && x + 0.5 < t.x + t.fw + r && y + 0.5 > t.y - r && y + 0.5 < t.y + t.fh + r);
  const work: Sites['work'] = { fisher: [], farmer: [], hunter: [], lumberjack: [], mason: [] };
  const { pasture } = city.farm;
  for (let x = x0; x < x1; x++) for (let y = 3; y < y1; y++) {
    const i = x * n + y;
    if (!walk[i]) continue;
    if (near(x, y, 1, (tx, ty) => city.tiles[tx * n + ty] === 'water' || city.tiles[tx * n + ty] === 'pond')) work.fisher.push(i);
    if (y >= y0 && (near(x, y, 1, (tx, ty) => city.tiles[tx * n + ty] === 'soil') || (x >= pasture.x0 - 1 && x <= pasture.x1 && y >= pasture.y0 - 1 && y <= pasture.y1))) work.farmer.push(i);
    if (y >= y0 && closeTo(x, y, 1.5, (t) => t.role === 'gate')) work.hunter.push(i);
    if (y >= y0 && closeTo(x, y, 2.2, (t) => t.sprite.startsWith('tree_') && t.sprite !== 'tree_willow')) work.lumberjack.push(i);
    if (y >= y0 && closeTo(x, y, 2, (t) => t.sprite === 'stone_lion' || t.sprite === 'well')) work.mason.push(i);
  }
  const doors: number[] = [];
  for (const t of things) {
    if (t.role !== 'building') continue;
    let best = -1, bestD = 1e9;
    const cx = t.x + t.fw / 2, cy = t.y + t.fh + 0.5;
    for (let x = Math.floor(t.x) - 3; x <= Math.ceil(t.x + t.fw) + 3; x++) for (let y = Math.floor(t.y) - 3; y <= Math.ceil(t.y + t.fh) + 3; y++) {
      if (x < 0 || y < 0 || x >= n || y >= n || !walk[x * n + y]) continue;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d < bestD) { bestD = d; best = x * n + y; }
    }
    if (best >= 0) doors.push(best);
  }
  return { work, doors };
}

/** The townsfolk you see. Who does which job comes from the game state; the walking itself is decoration. */
export class Citizens {
  readonly list: Citizen[] = [];
  private readonly queue: Int32Array;
  private readonly prev: Int32Array;
  private readonly dist: Int16Array;
  private alarmed = false;
  private nextId = 1;

  constructor(private readonly size: number, private walk: Uint8Array, private sites: Sites, private readonly atlas: CharAtlasDef, private readonly rng: Rng) {
    this.queue = new Int32Array(size * size);
    this.prev = new Int32Array(size * size);
    this.dist = new Int16Array(size * size);
  }

  /** The map changed (something was built): take the new grid and move anyone now standing inside a wall. */
  setWorld(walk: Uint8Array, sites: Sites): void {
    this.walk = walk; this.sites = sites;
    for (const c of this.list) {
      c.path = []; c.step = 0;
      if (!walk[Math.floor(c.x) * this.size + Math.floor(c.y)]) this.drop(c);
    }
  }

  /** Match the crowd to the game state: one walker per citizen, dressed for the job. */
  sync(jobs: Record<JobId, number>, idle: number): void {
    const wanted: Array<JobId | 'idle'> = [];
    for (const job of JOB_IDS) for (let i = 0; i < jobs[job]; i++) wanted.push(job);
    for (let i = 0; i < idle; i++) wanted.push('idle');
    while (this.list.length > wanted.length) this.list.pop();
    while (this.list.length < wanted.length) {
      const c: Citizen = { id: this.nextId++, kind: '', variant: 0, job: 'idle', x: 0, y: 0, dir: Math.floor(this.rng() * 8), moving: false, phase: 0, speed: 1, path: [], step: 0, wait: this.rng() * 3, offsetX: (this.rng() - 0.5) * 0.5, offsetY: (this.rng() - 0.5) * 0.5, hidden: false, sheltered: false };
      c.kind = '?'; this.drop(c); this.list.push(c);
    }
    wanted.forEach((job, i) => {
      const c = this.list[i];
      if (c.job === job && c.kind !== '?') return;
      c.job = job; c.kind = pick(this.rng, JOB_LOOK[job]); c.variant = pick(this.rng, this.atlas.index[c.kind]);
      c.speed = c.kind === 'elder' ? 0.6 : c.kind === 'child' ? 1.5 : 0.8 + this.rng() * 0.35;
    });
  }

  /** Sound or clear the alarm. `beds` citizens run home and hide; the rest are left running in the streets. */
  alarm(beds: number | null): void {
    this.alarmed = beds !== null;
    this.list.forEach((c, i) => { c.sheltered = beds !== null && i < beds; c.hidden = false; c.path = []; c.step = 0; c.wait = 0; });
  }

  /** How many are out in the open right now. */
  get exposed(): number { return this.list.filter((c) => !c.hidden).length; }

  update(dt: number): void {
    for (const c of this.list) {
      if (c.hidden) continue;
      if (c.step >= c.path.length) {
        c.moving = false;
        if (this.alarmed && c.sheltered && c.path.length) { c.hidden = true; continue; }
        if ((c.wait -= dt) <= 0) this.plan(c);
        continue;
      }
      const [tx, ty] = c.path[c.step], dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
      const move = c.speed * (this.alarmed ? 2.2 : 1) * dt;
      if (d <= move || d === 0) { c.x = tx; c.y = ty; c.step++; } else { c.x += (dx / d) * move; c.y += (dy / d) * move; }
      c.moving = true; if (d > 0) c.dir = directionOf(dx, dy); c.phase += move * 9;
    }
  }

  private drop(c: Citizen): void {
    const tiles: number[] = [];
    for (let i = 0; i < this.walk.length; i++) if (this.walk[i] && Math.floor(i / this.size) >= 6 && Math.floor(i / this.size) < 36 && i % this.size >= 6 && i % this.size < 36) tiles.push(i);
    if (!tiles.length) return;
    const tile = pick(this.rng, tiles);
    c.x = Math.floor(tile / this.size) + 0.5; c.y = (tile % this.size) + 0.5;
  }

  /** Decide where to go next: home in an alarm, to work most of the time, otherwise a stroll. */
  private plan(c: Citizen): void {
    const n = this.size, start = Math.floor(c.x) * n + Math.floor(c.y), reach = this.flood(start, this.alarmed && !c.sheltered ? 9 : 60);
    let target = -1;
    if (this.alarmed && c.sheltered) {
      let best = 1e9;
      for (const door of this.sites.doors) if (this.dist[door] >= 0 && this.dist[door] < best) { best = this.dist[door]; target = door; }
      if (target < 0) { c.sheltered = false; }
      else if (target === start) { c.path = [[c.x, c.y]]; c.step = 0; return; }
    }
    if (target < 0 && !this.alarmed && c.job !== 'idle' && this.rng() < 0.65) {
      const spots = this.sites.work[c.job].filter((i) => this.dist[i] > 0);
      if (spots.length) { target = pick(this.rng, spots); c.wait = 5 + this.rng() * 8; }
    }
    if (target < 0) {
      const far = reach.filter((i) => this.dist[i] >= (this.alarmed ? 3 : 4));
      if (!far.length) { c.wait = 2; return; }
      target = pick(this.rng, far); c.wait = this.alarmed ? 0 : this.rng() < 0.4 ? 0.2 : 1.5 + this.rng() * 4.5;
    }
    const path: Array<[number, number]> = [];
    for (let cur = target; cur !== start; cur = this.prev[cur]) path.push([Math.floor(cur / n) + 0.5 + c.offsetX, (cur % n) + 0.5 + c.offsetY]);
    c.path = path.reverse(); c.step = 0;
  }

  /** Breadth-first flood from a tile; fills dist/prev and returns every tile reached. */
  private flood(start: number, limit: number): number[] {
    const n = this.size, { queue, prev, dist, walk } = this, reached: number[] = [];
    dist.fill(-1);
    let head = 0, tail = 0;
    queue[tail++] = start; dist[start] = 0;
    while (head < tail) {
      const cur = queue[head++], cx = Math.floor(cur / n), cy = cur % n, d = dist[cur];
      reached.push(cur);
      if (d >= limit) continue;
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const k = nx * n + ny;
        if (!walk[k] || dist[k] >= 0) continue;
        if (dx && dy && (!walk[nx * n + cy] || !walk[cx * n + ny])) continue;
        dist[k] = d + 1; prev[k] = cur; queue[tail++] = k;
      }
    }
    return reached;
  }
}

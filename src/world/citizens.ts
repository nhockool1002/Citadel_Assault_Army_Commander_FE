import type { Rng } from '../engine/rng';
import { pick } from '../engine/rng';
import type { CharAtlasDef } from '../engine/assets';
import { WALKABLE, type CityLayout } from './city';

export interface Citizen {
  id: number;
  kind: string;
  /** Costume variant in the character atlas. */
  variant: number;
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
}

const TOWN_KINDS = ['peasant', 'porter', 'lady', 'scholar', 'peasant', 'merchant', 'child', 'elder', 'monk', 'lady'];
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** World velocity → sprite row. World +x is screen south-east, +y is south-west. */
export const directionOf = (vx: number, vy: number): number =>
  (((1 - Math.round(Math.atan2(vy, vx) / (Math.PI / 4))) % 8) + 8) % 8;

/** Tiles citizens may stand on: streets and squares not covered by a building footprint. */
export function buildWalkGrid(city: CityLayout, footprints: Array<{ x: number; y: number; fw: number; fh: number }>): Uint8Array {
  const n = city.size, walk = new Uint8Array(n * n);
  for (let i = 0; i < walk.length; i++) walk[i] = WALKABLE.has(city.tiles[i]) ? 1 : 0;
  for (const f of footprints)
    for (let x = Math.max(0, Math.floor(f.x + 0.02)); x <= Math.min(n - 1, Math.floor(f.x + f.fw - 0.02)); x++)
      for (let y = Math.max(0, Math.floor(f.y + 0.02)); y <= Math.min(n - 1, Math.floor(f.y + f.fh - 0.02)); y++)
        walk[x * n + y] = 0;
  return walk;
}

/** Ambient townsfolk. Purely visual for now; jobs and sheltering will hang off the same records. */
export class Citizens {
  readonly list: Citizen[] = [];
  private readonly queue: Int32Array;
  private readonly prev: Int32Array;
  private readonly dist: Int16Array;

  constructor(private readonly size: number, private readonly walk: Uint8Array, private readonly atlas: CharAtlasDef, private readonly rng: Rng) {
    this.queue = new Int32Array(size * size);
    this.prev = new Int32Array(size * size);
    this.dist = new Int16Array(size * size);
  }

  spawn(count: number): void {
    const tiles: number[] = [];
    for (let i = 0; i < this.walk.length; i++) if (this.walk[i]) tiles.push(i);
    if (!tiles.length) return;
    for (let i = 0; i < count; i++) {
      const tile = pick(this.rng, tiles), kind = TOWN_KINDS[this.list.length % TOWN_KINDS.length];
      this.list.push({
        id: this.list.length + 1, kind, variant: pick(this.rng, this.atlas.index[kind]),
        x: Math.floor(tile / this.size) + 0.5, y: (tile % this.size) + 0.5,
        dir: Math.floor(this.rng() * 8), moving: false, phase: 0,
        speed: kind === 'elder' ? 0.6 : kind === 'child' ? 1.5 : 0.8 + this.rng() * 0.35,
        path: [], step: 0, wait: this.rng() * 3, offsetX: (this.rng() - 0.5) * 0.5, offsetY: (this.rng() - 0.5) * 0.5,
      });
    }
  }

  update(dt: number): void {
    for (const c of this.list) {
      if (c.step >= c.path.length) {
        c.moving = false;
        if ((c.wait -= dt) <= 0) { this.plan(c); c.wait = this.rng() < 0.4 ? 0.2 : 1.5 + this.rng() * 4.5; }
        continue;
      }
      const [tx, ty] = c.path[c.step], dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy), move = c.speed * dt;
      if (d <= move) { c.x = tx; c.y = ty; c.step++; } else { c.x += (dx / d) * move; c.y += (dy / d) * move; }
      c.moving = true; c.dir = directionOf(dx, dy); c.phase += move * 9;
    }
  }

  /** Breadth-first search to a random reachable tile 4–40 steps away. */
  private plan(c: Citizen): void {
    const n = this.size, start = Math.floor(c.x) * n + Math.floor(c.y), { queue, prev, dist, walk } = this;
    dist.fill(-1);
    let head = 0, tail = 0;
    queue[tail++] = start; dist[start] = 0;
    const candidates: number[] = [];
    while (head < tail) {
      const cur = queue[head++], cx = Math.floor(cur / n), cy = cur % n, d = dist[cur];
      if (d >= 4) candidates.push(cur);
      if (d >= 40) continue;
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const k = nx * n + ny;
        if (!walk[k] || dist[k] >= 0) continue;
        if (dx && dy && (!walk[nx * n + cy] || !walk[cx * n + ny])) continue;
        dist[k] = d + 1; prev[k] = cur; queue[tail++] = k;
      }
    }
    if (!candidates.length) { c.wait = 3; return; }
    let cur = pick(this.rng, candidates);
    const path: Array<[number, number]> = [];
    while (cur !== start) { path.push([Math.floor(cur / n) + 0.5 + c.offsetX, (cur % n) + 0.5 + c.offsetY]); cur = prev[cur]; }
    c.path = path.reverse(); c.step = 0;
  }
}

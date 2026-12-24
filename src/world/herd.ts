import { hash2 } from '../engine/rng';
import type { Rng } from '../engine/rng';
import type { AnimalKind } from '../game/data';
import type { Rect } from './city';

export interface HerdAnimal {
  id: number;
  kind: AnimalKind;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  wait: number;
  moving: boolean;
  phase: number;
  facingLeft: boolean;
}

const SPEED: Record<AnimalKind, number> = { chicken: 0.9, duck: 0.7, goose: 0.7, pig: 0.5, goat: 0.7, cow: 0.35, buffalo: 0.3 };

/** The animals you can see wandering the pasture. Mirrors the farm in the game state; movement is decoration only. */
export class Herd {
  readonly list: HerdAnimal[] = [];

  constructor(private readonly pasture: Rect, private readonly rng: Rng) {}

  /** Add newly bought animals and drop sold ones. */
  sync(owned: ReadonlyArray<{ id: number; kind: AnimalKind }>): void {
    const ids = new Set(owned.map((a) => a.id));
    for (let i = this.list.length - 1; i >= 0; i--) if (!ids.has(this.list[i].id)) this.list.splice(i, 1);
    for (const a of owned) {
      if (this.list.some((h) => h.id === a.id)) continue;
      const [x, y] = this.spot();
      this.list.push({ id: a.id, kind: a.kind, x, y, targetX: x, targetY: y, wait: this.rng() * 2, moving: false, phase: 0, facingLeft: this.rng() < 0.5 });
    }
  }

  update(dt: number): void {
    for (const a of this.list) {
      const dx = a.targetX - a.x, dy = a.targetY - a.y, d = Math.hypot(dx, dy), step = SPEED[a.kind] * dt;
      if (d <= step || d === 0) {
        a.x = a.targetX; a.y = a.targetY; a.moving = false;
        if ((a.wait -= dt) <= 0) { [a.targetX, a.targetY] = this.spot(); a.wait = 1 + this.rng() * 5; }
        continue;
      }
      a.x += (dx / d) * step; a.y += (dy / d) * step; a.moving = true; a.phase += dt * 6;
      if (Math.abs(dx - dy) > 0.01) a.facingLeft = dx - dy < 0; // screen-space x
    }
  }

  private spot(): [number, number] {
    const { x0, y0, x1, y1 } = this.pasture, m = 0.45;
    return [x0 + m + this.rng() * (x1 - x0 - 2 * m), y0 + m + this.rng() * (y1 - y0 - 2 * m)];
  }
}

/** One egg lying in the pasture, waiting to be picked up. */
export interface EggSpot { animalId: number; x: number; y: number }

/** Where each waiting egg lies. A bird's eggs keep their places, so they do not jump about between frames. */
export function eggSpots(animals: ReadonlyArray<{ id: number; eggs: number }>, pasture: Rect): EggSpot[] {
  const spots: EggSpot[] = [], w = pasture.x1 - pasture.x0 - 1, h = pasture.y1 - pasture.y0 - 1;
  for (const a of animals) for (let i = 0; i < a.eggs; i++)
    spots.push({ animalId: a.id, x: pasture.x0 + 0.5 + hash2(a.id * 31 + i, 5) * w, y: pasture.y0 + 0.5 + hash2(a.id * 17 + i, 11) * h });
  return spots;
}

/** The egg nearest a tapped point, if the tap landed on or close to one. */
export function eggAt(spots: EggSpot[], x: number, y: number, reach = 0.75): EggSpot | null {
  let best: EggSpot | null = null, bestD = reach;
  for (const spot of spots) { const d = Math.hypot(spot.x - x, spot.y - y); if (d < bestD) { bestD = d; best = spot; } }
  return best;
}

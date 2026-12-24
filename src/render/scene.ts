import type { Assets, SpriteDef } from '../engine/assets';
import type { IsoGrid } from '../engine/iso';
import { hash2 } from '../engine/rng';
import type { Placement } from '../world/city';

/** A placed sprite, ready to draw: footprint for depth order, pixel box for culling. */
export interface SceneObject {
  placement: Placement;
  def: SpriteDef & { image: HTMLImageElement };
  x: number;
  y: number;
  fw: number;
  fh: number;
  /** Pixel box in world space: left, top, right, bottom. */
  box: [number, number, number, number];
  /** Wind sway amplitude (trees only) and its phase. */
  sway: number;
  phase: number;
  baseY: number;
  /** Under construction: drawn translucent. */
  ghost: boolean;
}

export function buildScene(grid: IsoGrid, placements: Placement[], assets: Assets): SceneObject[] {
  const objects = placements.map((placement): SceneObject => {
    const def = assets.sprites[placement.sprite];
    if (!def) throw new Error(`Thiếu sprite "${placement.sprite}"`);
    const p = grid.project(placement.x, placement.y), left = Math.round(p.x + def.ax), top = Math.round(p.y + def.ay);
    const base = grid.project(placement.x + def.fw / 2, placement.y + def.fh / 2);
    return {
      placement, def, x: placement.x, y: placement.y, fw: placement.size?.[0] ?? def.fw, fh: placement.size?.[1] ?? def.fh, ghost: Boolean(placement.ghost),
      box: [left, top, left + def.w, top + def.h],
      sway: def.category !== 'trees' ? 0 : placement.sprite === 'tree_willow' ? 0.07 : placement.sprite === 'bush' ? 0.03 : 0.04,
      phase: hash2(Math.round(placement.x * 7), Math.round(placement.y * 7)) * 6.28, baseY: base.y,
    };
  });
  return depthSort(objects);
}

/**
 * Painter's order for axis-aligned footprints: A goes before B when A lies wholly behind B on one axis.
 * Only pairs whose pixel boxes overlap matter, so the graph stays small.
 */
export function depthSort(objects: SceneObject[]): SceneObject[] {
  const n = objects.length, eps = 1e-6;
  const list = [...objects].sort((a, b) => a.x * 2 + a.fw + a.y * 2 + a.fh - (b.x * 2 + b.fw + b.y * 2 + b.fh));
  const out: number[][] = list.map(() => []), degree = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const a = list[i];
    for (let j = i + 1; j < n; j++) {
      const b = list[j];
      if (a.box[0] > b.box[2] || b.box[0] > a.box[2] || a.box[1] > b.box[3] || b.box[1] > a.box[3]) continue;
      const aBehind = a.x + a.fw <= b.x + eps || a.y + a.fh <= b.y + eps;
      const bBehind = b.x + b.fw <= a.x + eps || b.y + b.fh <= a.y + eps;
      if (aBehind && bBehind) continue;
      if (bBehind && !aBehind) { out[j].push(i); degree[i]++; } else { out[i].push(j); degree[j]++; }
    }
  }
  const order: SceneObject[] = [], queue: number[] = [];
  for (let i = 0; i < n; i++) if (!degree[i]) queue.push(i);
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h]; order.push(list[i]);
    for (const j of out[i]) if (--degree[j] === 0) queue.push(j);
  }
  if (order.length < n) for (let i = 0; i < n; i++) if (degree[i] > 0) order.push(list[i]);
  return order;
}

/** Is the object in front of a point standing at (x, y)? Used to redraw occluders over characters. */
export function isInFront(o: SceneObject, x: number, y: number): boolean {
  const pointBehind = x <= o.x || y <= o.y, objectBehind = o.x + o.fw <= x || o.y + o.fh <= y;
  if (pointBehind !== objectBehind) return pointBehind;
  if (pointBehind) return false;
  return o.x + o.fw / 2 + o.y + o.fh / 2 > x + y;
}

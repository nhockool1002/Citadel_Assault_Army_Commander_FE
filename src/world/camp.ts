import { mulberry32 } from '../engine/rng';
import { WALL_HEIGHT, type CityLayout, type Placement, type PlacementRole, type TileType, type WallSlot } from './city';

/** A bot camp to assault: a small walled yard by the river, with one gate and an open field in front of it. */
export function createCamp(level: number, seed: number): CityLayout {
  const size = 34, lo = 6, hi = 22, mid = 14, rng = mulberry32(seed * 131 + level);
  const tiles: TileType[] = new Array(size * size).fill('grass');
  const placements: Placement[] = [];
  const fill = (x0: number, y0: number, x1: number, y1: number, type: TileType, chance = 1) => {
    for (let x = Math.max(0, x0); x < Math.min(size, x1); x++) for (let y = Math.max(0, y0); y < Math.min(size, y1); y++) if (chance >= 1 || rng() < chance) tiles[x * size + y] = type;
  };
  const place = (sprite: string, x: number, y: number, role: PlacementRole = 'decor') => placements.push({ id: -(placements.length + 1), sprite, x, y, role });

  fill(0, 0, size, 3, 'water');
  fill(lo, 4, hi, hi, 'dirt', 0.7);
  fill(mid - 2, 4, mid + 2, size, 'dirt');
  fill(4, lo, lo, hi + 2, 'dirt'); fill(4, hi, hi + 2, hi + 2, 'dirt'); fill(hi, lo, hi + 2, hi + 2, 'dirt');

  for (let y = lo; y < hi - 1; y++) { place('wall_y', 4, y, 'wall'); place('wall_y', hi, y, 'wall'); }
  for (let x = 7; x < hi - 1; x++) if (x < mid - 4 || x >= mid + 4) place('wall_x', x, hi, 'wall');
  place('corner_tower', 3, hi - 1, 'wall'); place('corner_tower', hi - 1, hi - 1, 'wall');
  place('gate_tower_y', mid - 4, hi - 1, 'gate');

  // The yard: huts, stores and the bandits' flag; bigger camps are more built up.
  place('cottage_b', 7.4, 7); place('shed', 18.6, 7.4); place('flag_red', mid + 2.6, 9.2);
  place('crate', 12.4, 8.2); place('crate', 13.2, 8.6); place('barrel', 16.4, 12.6); place('cart', 8.4, 15.4);
  if (level >= 2) { place('cottage_c', 7.4, 11.4); place('lantern_rack', 16.2, 16.4); }
  if (level >= 3) { place('cottage_d', 16.4, 12.8); place('well', 11.4, 16.6); }
  const kinds = ['tree_round', 'tree_dark', 'tree_dark', 'bush', 'bush'];
  for (let i = 0; i < 70; i++) {
    const x = rng() * (size - 1), y = 3.5 + rng() * (size - 4.5);
    const inside = x > 2.5 && x < hi + 3.5 && y < hi + 3.5, onField = y > hi + 2 && x > mid - 10 && x < mid + 10;
    if (!inside && !onField) place(kinds[Math.floor(rng() * kinds.length)], x, y);
  }

  const wallSlots: WallSlot[] = [];
  for (let d = 5; d < hi - mid - 0.5; d += 1.2) for (const s of [-1, 1]) if (s > 0 || mid - d > 7) wallSlots.push({ x: mid + s * d, y: hi + 1, z: WALL_HEIGHT, dir: 7 });
  for (let y = hi - 2; y > lo + 1; y -= 1.5) wallSlots.push({ x: hi + 1, y, z: WALL_HEIGHT, dir: 7 });

  return {
    size, tiles, placements, buildZone: { x0: lo, y0: lo, x1: hi, y1: hi }, farm: { pasture: { x0: 0, y0: 0, x1: 0, y1: 0 }, plots: [] }, wallSlots,
    gate: { x: mid, y: hi + 1 }, field: { x0: mid - 9, y0: hi + 3.4, x1: mid + 9, y1: size - 0.6 },
  };
}

import { mulberry32 } from '../engine/rng';

/** A city is data: a square grid of ground tiles plus sprites placed on it. Expanding the city means a bigger grid. */
export type TileType = 'grass' | 'dirt' | 'road' | 'pave' | 'quay' | 'soil' | 'water' | 'pond';

export type PlacementRole = 'building' | 'wall' | 'gate' | 'decor';

export interface Placement {
  id: number;
  /** Key in assets/sprites/sprites.json. */
  sprite: string;
  /** Far corner of the footprint, in tiles. */
  x: number;
  y: number;
  role: PlacementRole;
  /** Tiles to reserve when they differ from the sprite's own footprint (buildings keep room for upgrades). */
  size?: [number, number];
  /** Drawn translucent: still under construction. */
  ghost?: boolean;
}

export interface Rect { x0: number; y0: number; x1: number; y1: number }

export interface WallSlot { x: number; y: number; z: number; dir: number }

export interface CityLayout {
  size: number;
  /** size × size, indexed x * size + y. */
  tiles: TileType[];
  /** Scenery that never changes: walls, gates, trees, props. Buildings come from the game state. */
  placements: Placement[];
  /** Where the player may build. */
  buildZone: Rect;
  /** The farm quarter: a fenced pasture for animals and one tile per crop plot. */
  farm: { pasture: Rect; plots: Array<[number, number]> };
  /** Standing places on top of the walls, outermost defenders first. */
  wallSlots: WallSlot[];
  /** The main gate attackers come at, and the open field in front of it. */
  gate: { x: number; y: number };
  field: Rect;
}

export const WALKABLE: ReadonlySet<TileType> = new Set(['road', 'pave', 'quay', 'dirt']);
export const BUILDABLE: ReadonlySet<TileType> = new Set(['grass', 'dirt']);
/** Height of the wall walk, in tile units. */
export const WALL_HEIGHT = 2.6;

/** The empty city every new player starts with: walls on all four sides, two gates, a farm quarter, a market, and a river and pond inside the walls. */
/** `expand` pushes the two landward walls out by that many tiles; the river side, roads and farm stay where they are. */
export function createStarterCity(seed = 1, expand = 0): CityLayout {
  const size = 76 + expand, rng = mulberry32(seed);
  const lo = 6, hi = 66 + expand;   // inside faces of the walls: 60 × 60 tiles to build on
  const r0 = 19, r1 = 23, mid = 21; // the two roads cross here
  const tiles: TileType[] = new Array(size * size).fill('grass');
  const placements: Placement[] = [];
  const fill = (x0: number, y0: number, x1: number, y1: number, type: TileType, chance = 1) => {
    for (let x = Math.max(0, x0); x < Math.min(size, x1); x++)
      for (let y = Math.max(0, y0); y < Math.min(size, y1); y++)
        if (chance >= 1 || rng() < chance) tiles[x * size + y] = type;
  };
  const place = (sprite: string, x: number, y: number, role: PlacementRole = 'decor') =>
    placements.push({ id: -(placements.length + 1), sprite, x, y, role });

  // River and quay along the far edge
  // The river runs inside the back wall, with the quay along its near bank.
  fill(lo, 3, hi, 5, 'water');
  fill(lo, 5, hi, lo, 'quay');
  // Roads: a cross through both gates, dirt tracks outside
  fill(r0, 5, r1, hi + 3, 'road'); fill(lo, r0, hi + 3, r1, 'road');
  fill(r0, hi + 3, r1, size, 'dirt'); fill(hi + 3, r0, size, r1, 'dirt');
  // A second pair of avenues divides the far side of the city into blocks
  fill(43, lo, 46, hi, 'road'); fill(lo, 43, hi, 46, 'road');
  // Leader hall forecourt and market square
  fill(26, 13, 33, 15, 'pave'); fill(23, 15, 26, 16, 'dirt');
  fill(23, 24, 28, 29, 'pave');
  // Farm quarter (north-west, clear of the tall front walls): plots with a path between the rows, pasture, fishing pond
  const pasture: Rect = { x0: 11, y0: 7, x1: 16, y1: 12 };
  const plots: Array<[number, number]> = [[7, 7], [8, 7], [9, 7], [7, 9], [8, 9], [9, 9]];
  fill(7, 8, 10, 9, 'dirt'); fill(7, 10, 11, 11, 'dirt'); fill(10, 7, 11, 13, 'dirt'); fill(7, 12, r0, 13, 'dirt');
  for (const [x, y] of plots) tiles[x * size + y] = 'soil';
  fill(7, 13, 10, 15, 'pond');
  // Ground under the walls
  fill(4, 1, lo, hi + 2, 'dirt'); fill(4, hi, hi + 2, hi + 2, 'dirt'); fill(hi, 1, hi + 2, hi + 2, 'dirt'); fill(4, 1, hi + 2, 3, 'dirt');

  // Walls: 2 tiles thick, one sprite per tile of length; gates where the roads leave
  // All four sides are walled: the back wall stands beyond the river, with a tower at every corner.
  for (let x = 7; x < hi - 1; x++) place('wall_x', x, 1, 'wall');
  place('corner_tower', 3, 0, 'wall'); place('corner_tower', hi - 1, 0, 'wall');
  for (let y = 4; y < hi - 1; y++) place('wall_y', 4, y, 'wall');
  for (let y = 4; y < hi - 1; y++) if (y < mid - 4 || y >= mid + 4) place('wall_y', hi, y, 'wall');
  for (let x = 7; x < hi - 1; x++) if (x < mid - 4 || x >= mid + 4) place('wall_x', x, hi, 'wall');
  place('corner_tower', 3, hi - 1, 'wall'); place('corner_tower', hi - 1, hi - 1, 'wall');
  place('gate_tower_y', mid - 4, hi - 1, 'gate'); place('gate_tower_x', hi - 1, mid - 4, 'gate');

  for (let x = pasture.x0; x < pasture.x1; x++) { place('fence_x', x, pasture.y0 - 0.04); place('fence_x', x, pasture.y1 - 0.04); }
  for (let y = pasture.y0; y < pasture.y1; y++) { place('fence_y', pasture.x0, y - 0.04); place('fence_y', pasture.x1, y - 0.04); }
  // Market, well, hall forecourt
  place('umbrella', 24.4, 24.8); place('umbrella', 26, 26.4); place('umbrella', 24.4, 27.8); place('stall', 25.9, 24.3);
  place('crate', 26.8, 28.2); place('barrel', 23.6, 26.6); place('well', 17.4, 24.4);
  place('flag_player', 26.2, 13.2); place('stone_lion', 27.6, 13.6); place('stone_lion', 30.2, 13.6);
  // Quay
  for (const x of [8, 13, 26, 31, 35]) place('tree_willow', x + 0.3, 5.3);
  place('dock', 10, 2.4); place('boat_sampan', 13.2, 3.6);
  // Lanterns along the roads
  for (const [x, y] of [[18.3, 18.3], [23.5, 18.3], [18.3, 23.5], [23.5, 23.5], [23.5, 9], [18.3, 31], [9, 18.3], [31, 23.5]]) place('lantern', x, y);
  // A few trees inside (most of the ground is left free for building) and a ring of them outside
  for (const [sprite, x, y] of [['tree_round', 17.4, 14.4], ['tree_dark', 14.4, 14.6], ['tree_palm', 34.4, 6.6], ['tree_blossom', 6.8, 17.4], ['tree_fruit', 34.4, 17.2], ['tree_round', 6.8, 33], ['tree_blossom', 33.4, 33.6]] as const)
    place(sprite, x, y);
  const kinds = ['tree_round', 'tree_dark', 'tree_blossom', 'bush', 'bush'];
  for (let i = 0; i < Math.round(size * 3.4); i++) {
    const x = rng() * (size - 1), y = 3.5 + rng() * (size - 4.5);
    const inside = x > 2.5 && x < hi + 3.5 && y < hi + 3.5, onTrack = (x > r0 - 1 && x < r1 + 1) || (y > r0 - 1 && y < r1 + 1);
    const onField = y > hi + 2 && x > 10 && x < 32; // kept open for the attackers
    if (inside || onTrack || onField) continue;
    place(kinds[Math.floor(rng() * kinds.length)], x, y);
  }

  // Wall walk: the stretch either side of the main gate first, then the side wall
  const wallSlots: WallSlot[] = [];
  const along = (d: number, s: number) => (s > 0 ? mid + d < hi - 0.5 : mid - d > 7);
  for (let d = 5.5; d < hi; d += 1.5) for (const s of [-1, 1]) if (along(d, s)) wallSlots.push({ x: mid + s * d, y: hi + 1, z: WALL_HEIGHT, dir: 7 });
  for (let d = 5.5; d < hi; d += 1.5) for (const s of [-1, 1]) if (along(d, s)) wallSlots.push({ x: hi + 1, y: mid + s * d, z: WALL_HEIGHT, dir: 1 });

  return {
    size, tiles, placements, buildZone: { x0: lo, y0: lo, x1: hi, y1: hi }, farm: { pasture, plots }, wallSlots,
    gate: { x: mid, y: hi + 1 }, field: { x0: 12, y0: hi + 3.4, x1: 30, y1: size - 0.6 },
  };
}

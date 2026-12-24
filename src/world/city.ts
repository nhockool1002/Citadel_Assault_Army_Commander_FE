import { mulberry32 } from '../engine/rng';

/** A city is data: a square grid of ground tiles plus sprites placed on it. Expanding the city means a bigger grid. */
export type TileType = 'grass' | 'dirt' | 'road' | 'pave' | 'quay' | 'soil' | 'water' | 'pond';

export type BuildingRole = 'leader_hall' | 'house' | 'market' | 'wall' | 'gate' | 'decor';

export interface Placement {
  id: number;
  /** Key in assets/sprites/sprites.json. */
  sprite: string;
  /** Far corner of the footprint, in tiles. */
  x: number;
  y: number;
  role: BuildingRole;
}

export interface Rect { x0: number; y0: number; x1: number; y1: number }

export interface CityLayout {
  size: number;
  /** size × size, indexed x * size + y. */
  tiles: TileType[];
  placements: Placement[];
  /** The farm quarter: a fenced pasture for animals and one tile per crop plot. */
  farm: { pasture: Rect; plots: Array<[number, number]> };
}

export const WALKABLE: ReadonlySet<TileType> = new Set(['road', 'pave', 'quay']);

/** The empty city every new player starts with: walls, two gates, a leader hall, three houses, a market, river and pond. */
export function createStarterCity(seed = 1): CityLayout {
  const size = 36, rng = mulberry32(seed);
  const tiles: TileType[] = new Array(size * size).fill('grass');
  const placements: Placement[] = [];
  const fill = (x0: number, y0: number, x1: number, y1: number, type: TileType, chance = 1) => {
    for (let x = Math.max(0, x0); x < Math.min(size, x1); x++)
      for (let y = Math.max(0, y0); y < Math.min(size, y1); y++)
        if (chance >= 1 || rng() < chance) tiles[x * size + y] = type;
  };
  const place = (sprite: string, x: number, y: number, role: BuildingRole = 'decor') =>
    placements.push({ id: placements.length + 1, sprite, x, y, role });

  // River and quay along the far edge
  fill(0, 0, size, 3, 'water');
  fill(6, 3, 28, 6, 'quay');
  // Roads: a cross through both gates, dirt tracks outside
  fill(15, 3, 19, 31, 'road'); fill(6, 15, 31, 19, 'road');
  fill(14, 6, 20, 27, 'road', 0.3); fill(6, 14, 28, 20, 'road', 0.3);
  fill(15, 31, 19, size, 'dirt'); fill(31, 15, size, 19, 'dirt');
  // Market square (south-east), leader hall forecourt, fishing pond
  fill(19, 20, 24, 25, 'pave');
  fill(20, 13, 27, 15, 'pave');
  fill(7, 12, 10, 14, 'pond');
  // Farm quarter (north-west, clear of the tall front walls): crop plots with a path between the rows, and a fenced pasture
  const pasture: Rect = { x0: 10, y0: 7, x1: 14, y1: 11 };
  const plots: Array<[number, number]> = [[7, 7], [8, 7], [9, 7], [7, 9], [8, 9], [9, 9]];
  fill(7, 8, 10, 9, 'dirt'); fill(7, 10, 10, 11, 'dirt', 0.6);
  for (const [x, y] of plots) tiles[x * size + y] = 'soil';
  // Ground under the walls
  fill(4, 6, 6, 30, 'dirt'); fill(4, 28, 30, 30, 'dirt'); fill(28, 6, 30, 30, 'dirt');

  // Walls: 2 tiles thick, one sprite per tile of length
  for (let y = 6; y < 27; y++) place('wall_y', 4, y, 'wall');
  for (let y = 6; y < 27; y++) if (y < 13 || y >= 21) place('wall_y', 28, y, 'wall');
  for (let x = 7; x < 27; x++) if (x < 13 || x >= 21) place('wall_x', x, 28, 'wall');
  place('corner_tower', 3, 27, 'wall'); place('corner_tower', 27, 27, 'wall');
  place('gate_tower_y', 13, 27, 'gate'); place('gate_tower_x', 27, 13, 'gate');

  // Buildings
  place('teahouse', 21.5, 8.5, 'leader_hall');
  place('house_plaster_a', 7, 20, 'house');
  place('house_wood_a', 10.9, 21.4, 'house');
  place('cottage_a', 23.8, 19.6, 'house');
  for (let x = pasture.x0; x < pasture.x1; x++) { place('fence_x', x, pasture.y0 - 0.04); place('fence_x', x, pasture.y1 - 0.04); }
  for (let y = pasture.y0; y < pasture.y1; y++) { place('fence_y', pasture.x0, y - 0.04); place('fence_y', pasture.x1, y - 0.04); }
  // Market
  place('umbrella', 20.4, 20.8, 'market'); place('umbrella', 22, 22.4); place('umbrella', 20.4, 23.8); place('stall', 21.9, 20.3, 'market');
  place('crate', 22.8, 24.2); place('barrel', 19.6, 22.6); place('well', 12.4, 20);
  // Quay
  for (const x of [8, 12, 22, 26]) place('tree_willow', x + 0.3, 4.1);
  place('dock', 10, 0.6); place('boat_sampan', 13.2, 1.9);
  // Lanterns at the crossroads, flag by the hall, lions at its door
  for (const [x, y] of [[14.3, 14.3], [19.5, 14.3], [14.3, 19.5], [19.5, 19.5], [19.5, 7], [14.3, 26]]) place('lantern', x, y);
  place('flag_red', 20.2, 13.2); place('stone_lion', 22, 13.6); place('stone_lion', 24.6, 13.6);
  // Trees inside and outside the walls
  for (const [sprite, x, y] of [['tree_round', 7, 16.5], ['tree_fruit', 25.4, 24.6], ['tree_dark', 11.6, 12.6], ['tree_dark', 8.4, 25.4], ['tree_palm', 26.4, 6.6], ['tree_round', 14.3, 12.4], ['tree_blossom', 13, 25.6]] as const)
    place(sprite, x, y);
  const kinds = ['tree_round', 'tree_dark', 'tree_blossom', 'bush', 'bush'];
  for (let i = 0; i < 90; i++) {
    const x = rng() * (size - 1), y = 3.5 + rng() * (size - 4.5);
    const inside = x > 2.5 && x < 31.5 && y < 31.5, onTrack = (x > 14 && x < 20) || (y > 14 && y < 20);
    if (inside || onTrack) continue;
    place(kinds[Math.floor(rng() * kinds.length)], x, y);
  }
  return { size, tiles, placements, farm: { pasture, plots } };
}

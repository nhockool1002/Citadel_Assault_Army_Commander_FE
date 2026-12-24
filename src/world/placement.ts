import { BUILDINGS } from '../game/data';
import type { Plant } from '../game/decor';
import type { Building } from '../game/buildings';
import { BUILDABLE, type CityLayout, type Placement } from './city';

/** The game state's buildings as things to draw: sprite by level, translucent while first being built. */
export function buildingPlacements(buildings: Building[]): Placement[] {
  return buildings.map((b) => {
    const def = BUILDINGS[b.type];
    const level = Math.min(b.level, def.sprites.length) - 1, looks = def.variants?.[level];
    return { id: b.id, sprite: looks ? looks[b.id % looks.length] : def.sprites[level], x: b.x, y: b.y, role: 'building', size: def.size, ghost: b.fresh };
  });
}

/** Trees the player planted: one tile each, standing in the middle of it. */
export const plantPlacements = (plants: Plant[]): Placement[] => plants.map((p) => ({ id: 100000 + p.id, sprite: p.kind, x: p.x + 0.3, y: p.y + 0.3, role: 'decor' }));

export interface Footprint { x: number; y: number; fw: number; fh: number }

/** May a building of this type stand with its far corner on tile (x, y)? */
export function canPlace(city: CityLayout, occupied: Footprint[], size: readonly number[], x: number, y: number): boolean {
  const [w, h] = size, zone = city.buildZone, { pasture } = city.farm;
  if (x < zone.x0 || y < zone.y0 || x + w > zone.x1 || y + h > zone.y1) return false;
  for (let tx = x; tx < x + w; tx++) for (let ty = y; ty < y + h; ty++) if (!BUILDABLE.has(city.tiles[tx * city.size + ty])) return false;
  if (x < pasture.x1 && x + w > pasture.x0 && y < pasture.y1 && y + h > pasture.y0) return false;
  const eps = 0.05;
  return !occupied.some((o) => x < o.x + o.fw - eps && x + w > o.x + eps && y < o.y + o.fh - eps && y + h > o.y + eps);
}

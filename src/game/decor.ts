import plants from '../data/plants.json';
import type { GameState } from './state';

export type PlantKind = keyof typeof plants;
export const PLANTS: Record<PlantKind, { name: string; price: number }> = plants;
export const PLANT_KINDS = Object.keys(plants) as PlantKind[];
export const isPlant = (type: string): type is PlantKind => type in plants;
/** How many trees and bushes a city may hold. */
export const PLANT_LIMIT = 60;

export interface Plant { id: number; kind: PlantKind; x: number; y: number }

export function plantBlocker(s: GameState, kind: PlantKind): string | null {
  if (s.decor.length >= PLANT_LIMIT) return `Thành đã đủ ${PLANT_LIMIT} cây`;
  return s.treasury < PLANTS[kind].price ? `Thiếu ${Math.ceil(PLANTS[kind].price - s.treasury)} vàng` : null;
}

/** Pay for a tree and plant it on tile (x, y). */
export function plant(s: GameState, kind: PlantKind, x: number, y: number): Plant | null {
  if (plantBlocker(s, kind)) return null;
  s.treasury -= PLANTS[kind].price;
  const made: Plant = { id: s.decor.reduce((m, p) => Math.max(m, p.id), 0) + 1, kind, x, y };
  s.decor.push(made);
  return made;
}

/** Isometric 2:1 projection on a pixel grid: one tile is 64×32 px, one height unit is 28 px. */
export const TILE_HALF_W = 32;
export const TILE_HALF_H = 16;
export const HEIGHT_PX = 28;

export interface Point {
  x: number;
  y: number;
}

export class IsoGrid {
  readonly originX: number;
  readonly originY: number;
  readonly width: number;
  readonly height: number;

  /** @param size tiles per side. @param top free pixels above the far corner, for tall sprites. */
  constructor(readonly size: number, top = 200, pad = 48) {
    this.originX = size * TILE_HALF_W + pad;
    this.originY = top;
    this.width = size * TILE_HALF_W * 2 + pad * 2;
    this.height = size * TILE_HALF_H * 2 + top + pad;
  }

  /** Tile (x, y) at height z → pixel in the world canvas. */
  project(x: number, y: number, z = 0): Point {
    return {
      x: (x - y) * TILE_HALF_W + this.originX,
      y: (x + y) * TILE_HALF_H - z * HEIGHT_PX + this.originY,
    };
  }

  /** World pixel → fractional tile on the ground plane. */
  unproject(px: number, py: number): Point {
    const a = (px - this.originX) / TILE_HALF_W;
    const b = (py - this.originY) / TILE_HALF_H;
    return { x: (a + b) / 2, y: (b - a) / 2 };
  }
}

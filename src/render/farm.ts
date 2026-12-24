import type { GridAtlas } from '../engine/assets';
import type { IsoGrid } from '../engine/iso';
import { cropProgress, type FarmPlot } from '../game/farm';

/** One animal with its feet at (px, py). Sprites face right; `flip` mirrors them. */
export function drawAnimal(g: CanvasRenderingContext2D, atlas: GridAtlas, px: number, py: number, kind: string, frame: number, flip: boolean): void {
  const [w, h] = atlas.cell, row = atlas.rows.indexOf(kind);
  if (row < 0) return;
  g.fillStyle = 'rgba(26,20,32,.35)';
  g.fillRect(px - Math.round(w * 0.28), py - 1, Math.round(w * 0.56), 2);
  if (!flip) { g.drawImage(atlas.image, frame * w, row * h, w, h, px - w / 2, py - atlas.baseY, w, h); return; }
  g.save(); g.translate(px, py); g.scale(-1, 1);
  g.drawImage(atlas.image, frame * w, row * h, w, h, -w / 2, -atlas.baseY, w, h);
  g.restore();
}

/** Crops on their plots: four plants per tile, at the growth stage the clock gives. */
export function drawCrops(g: CanvasRenderingContext2D, grid: IsoGrid, atlas: GridAtlas, plots: FarmPlot[], tiles: Array<[number, number]>, now: number): void {
  const [w, h] = atlas.cell;
  plots.forEach((plot, i) => {
    const tile = tiles[i], row = plot.crop ? atlas.rows.indexOf(plot.crop) : -1;
    if (!tile || row < 0) return;
    const progress = cropProgress(plot, now), stage = progress >= 1 ? 2 : progress >= 0.34 ? 1 : 0;
    for (const [ox, oy] of [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]]) {
      const p = grid.project(tile[0] + ox, tile[1] + oy);
      g.drawImage(atlas.image, stage * w, row * h, w, h, Math.round(p.x - w / 2), Math.round(p.y - atlas.baseY), w, h);
    }
  });
}

/** Eggs lying in the pasture: big enough to tap, with a glint so they catch the eye. */
export function drawEggs(g: CanvasRenderingContext2D, grid: IsoGrid, spots: ReadonlyArray<{ x: number; y: number }>, time: number): void {
  spots.forEach((spot, i) => {
    const p = grid.project(spot.x, spot.y), x = Math.round(p.x), y = Math.round(p.y);
    g.fillStyle = 'rgba(26,20,32,.35)'; g.fillRect(x - 4, y, 8, 2);
    g.fillStyle = '#1a1420'; g.fillRect(x - 3, y - 8, 6, 9); g.fillRect(x - 4, y - 6, 8, 6);
    g.fillStyle = '#f4efe2'; g.fillRect(x - 2, y - 7, 4, 7); g.fillRect(x - 3, y - 5, 6, 4);
    g.fillStyle = '#d9d2c0'; g.fillRect(x - 2, y - 2, 5, 1);
    if (Math.sin(time * 3 + i * 1.7) > 0.6) { g.fillStyle = '#ffd96a'; g.fillRect(x - 1, y - 12, 1, 3); g.fillRect(x - 2, y - 11, 3, 1); }
  });
}

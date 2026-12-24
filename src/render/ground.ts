import { HEIGHT_PX, TILE_HALF_H, TILE_HALF_W, type IsoGrid } from '../engine/iso';
import { hash2, mulberry32, noise2 } from '../engine/rng';
import { hexToRgb, makePaletteLut, quantize } from '../engine/palette';
import type { CityLayout, TileType } from '../world/city';
import type { SceneObject } from './scene';

const TILE_COLOURS: Record<TileType, [string, string]> = {
  grass: ['#5f6f38', '#8a8a44'], dirt: ['#9f7d55', '#bf9c6c'], road: ['#6e5a58', '#86767a'], pave: ['#a8958c', '#c9b39c'],
  quay: ['#ad9278', '#c9b39c'], soil: ['#5c4636', '#7d5f42'], water: ['#2f6f86', '#ffb070'], pond: ['#3f7384', '#5f9a9a'],
};
const SPECKLES: Partial<Record<TileType, [string, string, number]>> = {
  grass: ['rgba(36,51,58,.35)', 'rgba(179,172,85,.4)', 7], dirt: ['rgba(92,70,54,.4)', 'rgba(230,210,176,.35)', 5],
  road: ['rgba(42,28,44,.4)', 'rgba(201,179,156,.3)', 12], soil: ['rgba(61,42,38,.6)', 'rgba(143,181,82,.9)', 9],
  water: ['rgba(255,217,160,.5)', 'rgba(255,217,160,.3)', 3], pond: ['rgba(143,181,82,.8)', 'rgba(242,184,188,.9)', 2],
};

const mix = (a: string, b: string, t: number): string => {
  const p = hexToRgb(a), q = hexToRgb(b), m = (i: number) => Math.round(p[i] + (q[i] - p[i]) * t);
  return `rgb(${m(0)},${m(1)},${m(2)})`;
};

/** The painted ground, cut into vertical strips so no single canvas outgrows what phones allow. `x` is a strip's left edge. */
export type Ground = Array<{ canvas: HTMLCanvasElement; x: number }>;
const STRIP_W = 2048;

/** The outline of the shadow each tall object throws, added to the current path. */
function traceShadows(g: CanvasRenderingContext2D, grid: IsoGrid, objects: SceneObject[]): void {
  for (const o of objects) {
    const height = Math.max(0, (o.def.h - (o.fw + o.fh) * TILE_HALF_H) / HEIGHT_PX);
    if (height < 0.4 || o.ghost) continue;
    if (o.fw < 1 && o.fh < 1) { // trees, lanterns, props: a stretched blob
      const r = Math.min(1, o.def.w / TILE_HALF_W / 3.2), p = grid.project(o.x + o.fw / 2 + r * 0.9, o.y + o.fh / 2 - r * 0.45);
      g.moveTo(p.x + r * TILE_HALF_W * 1.9, p.y); g.ellipse(p.x, p.y, r * TILE_HALF_W * 1.9, r * TILE_HALF_H * 0.9, 0.12, 0, 7);
      continue;
    }
    const dx = height * 0.75, dy = height * 0.36, x0 = o.x, y0 = o.y, x1 = o.x + o.fw, y1 = o.y + o.fh;
    const hull = [[x0, y1], [x1, y1], [x1 + dx, y1 - dy], [x1 + dx, y0 - dy], [x0 + dx, y0 - dy], [x0, y0]];
    hull.forEach(([x, y], i) => { const p = grid.project(x, y); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
    g.closePath();
  }
}

/** Shadows of things that come and go (the player's buildings), drawn each frame over the painted ground. One fill, so overlaps do not double-darken. */
export function drawShadows(g: CanvasRenderingContext2D, grid: IsoGrid, objects: SceneObject[]): void {
  g.beginPath(); traceShadows(g, grid, objects);
  g.fillStyle = 'rgba(26,20,32,.4)'; g.fill('nonzero');
}

/**
 * Paints the ground once per map: tiles, detail speckles and the long sunset shadows of the fixed
 * scenery, snapped to the palette. Every tile draws from its own seed, so strips meet seamlessly.
 */
export function buildGround(grid: IsoGrid, city: CityLayout, objects: SceneObject[]): Ground {
  const n = city.size, lut = makePaletteLut(), ground: Ground = [];
  for (let x0 = 0; x0 < grid.width; x0 += STRIP_W) {
    const canvas = document.createElement('canvas'), x1 = Math.min(grid.width, x0 + STRIP_W);
    canvas.width = x1 - x0; canvas.height = grid.height;
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.translate(-x0, 0);
    /** Does tile (x, y) reach into this strip? */
    const inStrip = (x: number, y: number) => { const px = grid.project(x, y).x; return px + TILE_HALF_W + 2 >= x0 && px - TILE_HALF_W - 2 <= x1; };
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      if (!inStrip(x, y)) continue;
      const type = city.tiles[x * n + y], [c0, c1] = TILE_COLOURS[type];
      const t = type === 'water'
        ? Math.max(0, Math.min(1, Math.pow(1 - y / 3, 1.6) * 0.85 + (noise2(x * 0.18 + 3, y * 0.5) - 0.5) * 0.25))
        : noise2(x * 0.22, y * 0.22) * 0.7 + hash2(x, y) * 0.3;
      const a = grid.project(x, y), b = grid.project(x + 1, y), c = grid.project(x + 1, y + 1), d = grid.project(x, y + 1);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(d.x, d.y); g.closePath();
      g.fillStyle = g.strokeStyle = mix(c0, c1, t); g.lineWidth = 1.2; g.fill(); g.stroke();
    }
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      if (!inStrip(x, y)) continue;
      const type = city.tiles[x * n + y], speckle = SPECKLES[type], rng = mulberry32(x * 7919 + y * 104729 + 7);
      if (type === 'pave' || type === 'quay') { // flagstone joints
        g.strokeStyle = 'rgba(42,28,44,.2)'; g.lineWidth = 1; g.beginPath();
        const line = (ax: number, ay: number, bx: number, by: number) => { const p = grid.project(ax, ay), q = grid.project(bx, by); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); };
        const o = (y % 2) * 0.25;
        line(x, y, x + 1, y); line(x, y + 0.5, x + 1, y + 0.5); line(x + 0.25 + o, y, x + 0.25 + o, y + 0.5); line(x + 0.75 - o, y + 0.5, x + 0.75 - o, y + 1);
        g.stroke();
      }
      if (!speckle) continue;
      for (let i = 0; i < speckle[2]; i++) {
        const p = grid.project(x + rng(), y + rng());
        g.fillStyle = rng() < 0.5 ? speckle[0] : speckle[1];
        g.fillRect(Math.round(p.x), Math.round(p.y), type === 'water' ? 6 + Math.floor(rng() * 10) : 2 + Math.floor(rng() * 2), type === 'road' ? 2 : 1);
      }
    }
    drawShadows(g, grid, objects);
    g.setTransform(1, 0, 0, 1, 0, 0);
    quantize(g, canvas.width, canvas.height, lut, x0, 0, 4);
    ground.push({ canvas, x: x0 });
  }
  return ground;
}

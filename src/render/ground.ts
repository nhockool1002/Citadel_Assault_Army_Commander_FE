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

/** Paints the ground once: tiles, detail speckles and long sunset shadows, snapped to the palette. */
export function buildGround(grid: IsoGrid, city: CityLayout, objects: SceneObject[]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = grid.width; canvas.height = grid.height;
  const g = canvas.getContext('2d', { willReadFrequently: true })!, n = city.size, rng = mulberry32(7);
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    const type = city.tiles[x * n + y], [c0, c1] = TILE_COLOURS[type];
    const t = type === 'water'
      ? Math.max(0, Math.min(1, Math.pow(1 - y / 3, 1.6) * 0.85 + (noise2(x * 0.18 + 3, y * 0.5) - 0.5) * 0.25))
      : noise2(x * 0.22, y * 0.22) * 0.7 + hash2(x, y) * 0.3;
    const a = grid.project(x, y), b = grid.project(x + 1, y), c = grid.project(x + 1, y + 1), d = grid.project(x, y + 1);
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(d.x, d.y); g.closePath();
    g.fillStyle = g.strokeStyle = mix(c0, c1, t); g.lineWidth = 1.2; g.fill(); g.stroke();
  }
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    const type = city.tiles[x * n + y], speckle = SPECKLES[type];
    if (type === 'pave' || type === 'quay') { // flagstone joints
      g.strokeStyle = 'rgba(42,28,44,.2)'; g.lineWidth = 1; g.beginPath();
      const line = (x0: number, y0: number, x1: number, y1: number) => { const p = grid.project(x0, y0), q = grid.project(x1, y1); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); };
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
  // Shadows, drawn opaque on a side canvas so overlaps do not double-darken
  const shade = document.createElement('canvas'); shade.width = grid.width; shade.height = grid.height;
  const s = shade.getContext('2d')!; s.fillStyle = '#1a1420';
  for (const o of objects) {
    const height = Math.max(0, (o.def.h - (o.fw + o.fh) * TILE_HALF_H) / HEIGHT_PX);
    if (height < 0.4) continue;
    if (o.fw < 1 && o.fh < 1) { // trees, lanterns, props: a stretched blob
      const r = Math.min(1, o.def.w / TILE_HALF_W / 3.2), p = grid.project(o.x + o.fw / 2 + r * 0.9, o.y + o.fh / 2 - r * 0.45);
      s.beginPath(); s.ellipse(p.x, p.y, r * TILE_HALF_W * 1.9, r * TILE_HALF_H * 0.9, 0.12, 0, 7); s.fill();
      continue;
    }
    const dx = height * 0.75, dy = height * 0.36, x0 = o.x, y0 = o.y, x1 = o.x + o.fw, y1 = o.y + o.fh;
    const hull = [[x0, y1], [x1, y1], [x1 + dx, y1 - dy], [x1 + dx, y0 - dy], [x0 + dx, y0 - dy], [x0, y0]];
    s.beginPath(); hull.forEach(([x, y], i) => { const p = grid.project(x, y); i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y); }); s.closePath(); s.fill();
  }
  g.globalAlpha = 0.4; g.drawImage(shade, 0, 0); g.globalAlpha = 1;
  quantize(g, canvas.width, canvas.height, makePaletteLut(), 0, 0, 4);
  return canvas;
}

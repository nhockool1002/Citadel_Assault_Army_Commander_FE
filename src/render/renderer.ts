import type { IsoGrid } from '../engine/iso';
import type { Ground } from './ground';
import { isInFront, type SceneObject } from './scene';

/** Anything that stands on the ground and moves: drawn with its feet at the projected (x, y). */
export interface Actor {
  x: number;
  y: number;
  /** Height above the ground, e.g. on top of a wall. Whatever it stands on does not cover it. */
  z?: number;
  /** A soldier the player can tap to hear from. */
  soldier?: boolean;
  draw(g: CanvasRenderingContext2D, px: number, py: number): void;
}

/** Flat things painted straight onto the ground, under every object (crops, markers). */
export type Decals = (g: CanvasRenderingContext2D) => void;

/** Device pixels per art pixel. Whole numbers keep the pixel art crisp; fractions are for the overview. */
const ZOOM_LEVELS = [0.5, 1, 2, 3, 4, 6];

/**
 * Draws the city. At zoom ≥ 1 the frame is composed 1:1 in a small buffer and scaled up by a whole
 * factor with smoothing off, so every art pixel stays a square block.
 */
export class Renderer {
  private readonly view: CanvasRenderingContext2D;
  private readonly buffer = document.createElement('canvas');
  private readonly frame: CanvasRenderingContext2D;
  private zoomIndex = 2;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;
  /** Camera centre in world pixels. */
  camX: number;
  camY: number;

  constructor(
    private readonly canvas: HTMLCanvasElement, private grid: IsoGrid,
    private ground: Ground, private objects: SceneObject[],
  ) {
    this.view = canvas.getContext('2d')!;
    this.frame = this.buffer.getContext('2d')!;
    this.camX = grid.width / 2; this.camY = grid.height / 2;
  }

  get zoom(): number { return ZOOM_LEVELS[this.zoomIndex]; }
  /** CSS pixels per world pixel, for input handling. */
  get scale(): number { return this.zoom / this.dpr; }

  resize(): void {
    const first = !this.cssW;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.cssW = this.canvas.clientWidth; this.cssH = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.cssW * this.dpr); this.canvas.height = Math.round(this.cssH * this.dpr);
    if (first) this.zoomIndex = ZOOM_LEVELS.indexOf(Math.max(1, Math.min(4, Math.round(this.canvas.width / 750))));
  }

  lookAt(tileX: number, tileY: number): void { const p = this.grid.project(tileX, tileY); this.camX = p.x; this.camY = p.y; }

  pan(dxCss: number, dyCss: number): void {
    this.camX = Math.max(0, Math.min(this.grid.width, this.camX - dxCss / this.scale));
    this.camY = Math.max(0, Math.min(this.grid.height, this.camY - dyCss / this.scale));
  }

  /** Step the zoom, keeping the world point under (cssX, cssY) fixed. */
  zoomBy(steps: number, cssX = this.cssW / 2, cssY = this.cssH / 2): void {
    const before = this.scale, wx = this.camX + (cssX - this.cssW / 2) / before, wy = this.camY + (cssY - this.cssH / 2) / before;
    this.zoomIndex = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, this.zoomIndex + steps));
    this.camX = wx - (cssX - this.cssW / 2) / this.scale; this.camY = wy - (cssY - this.cssH / 2) / this.scale;
    this.pan(0, 0);
  }

  /** Swap in a rebuilt map (after something was built or finished). */
  setScene(ground: Ground, objects: SceneObject[]): void { this.ground = ground; this.objects = objects; }

  /** Show a different map altogether (a bigger city, or a camp under assault). */
  setStage(grid: IsoGrid, ground: Ground, objects: SceneObject[]): void { this.grid = grid; this.ground = ground; this.objects = objects; }

  /** CSS pixel on the canvas → fractional tile on the ground. */
  screenToTile(cssX: number, cssY: number): { x: number; y: number } {
    return this.grid.unproject(this.camX + (cssX - this.cssW / 2) / this.scale, this.camY + (cssY - this.cssH / 2) / this.scale);
  }

  render(time: number, actors: Actor[], decals?: Decals, overlay?: Decals): void {
    const { view, canvas } = this, zoom = this.zoom;
    view.setTransform(1, 0, 0, 1, 0, 0);
    if (zoom >= 1) {
      const w = Math.ceil(canvas.width / zoom), h = Math.ceil(canvas.height / zoom);
      if (this.buffer.width !== w || this.buffer.height !== h) { this.buffer.width = w; this.buffer.height = h; }
      const ox = Math.round(this.camX - w / 2), oy = Math.round(this.camY - h / 2), g = this.frame;
      g.setTransform(1, 0, 0, 1, 0, 0); this.sky(g, w, h);
      g.setTransform(1, 0, 0, 1, -ox, -oy); g.imageSmoothingEnabled = false;
      this.scene(g, time, actors, decals, overlay, [ox, oy, ox + w, oy + h]);
      view.imageSmoothingEnabled = false; view.drawImage(this.buffer, 0, 0, w * zoom, h * zoom);
    } else {
      this.sky(view, canvas.width, canvas.height);
      view.setTransform(zoom, 0, 0, zoom, canvas.width / 2 - this.camX * zoom, canvas.height / 2 - this.camY * zoom);
      view.imageSmoothingEnabled = true;
      const hw = canvas.width / 2 / zoom, hh = canvas.height / 2 / zoom;
      this.scene(view, time, actors, decals, overlay, [this.camX - hw, this.camY - hh, this.camX + hw, this.camY + hh]);
    }
  }

  private sky(g: CanvasRenderingContext2D, w: number, h: number): void {
    const gradient = g.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#f08a2c'); gradient.addColorStop(0.3, '#a8566a'); gradient.addColorStop(0.62, '#4a2f5a'); gradient.addColorStop(1, '#1f2740');
    g.fillStyle = gradient; g.fillRect(0, 0, w, h);
  }

  private scene(g: CanvasRenderingContext2D, time: number, actors: Actor[], decals: Decals | undefined, overlay: Decals | undefined, rect: [number, number, number, number]): void {
    const [left, top, right, bottom] = rect, { grid } = this;
    const sx = Math.max(0, Math.floor(left)), sy = Math.max(0, Math.floor(top)), ex = Math.min(grid.width, Math.ceil(right)), ey = Math.min(grid.height, Math.ceil(bottom));
    if (ex > sx && ey > sy) for (const strip of this.ground) {
      const a = Math.max(sx, strip.x), b = Math.min(ex, strip.x + strip.canvas.width);
      if (b > a) g.drawImage(strip.canvas, a - strip.x, sy, b - a, ey - sy, a, sy, b - a, ey - sy);
    }
    decals?.(g);
    const gust = 0.62 + 0.26 * Math.sin(time * 0.45) + 0.12 * Math.sin(time * 1.7 + 2);
    const draw = (o: SceneObject) => {
      if (o.ghost) { g.globalAlpha = 0.5; g.drawImage(o.def.image, o.box[0], o.box[1]); g.globalAlpha = 1; return; }
      if (!o.sway) { g.drawImage(o.def.image, o.box[0], o.box[1]); return; }
      const shear = -o.sway * gust * (0.55 + 0.45 * Math.sin(time * 1.9 + o.phase) + 0.22 * Math.sin(time * 4.3 + o.phase * 2));
      g.save(); g.transform(1, 0, shear, 1, -shear * o.baseY, 0); g.drawImage(o.def.image, o.box[0], o.box[1]); g.restore();
    };
    for (const o of this.objects) {
      if (o.box[2] < left || o.box[0] > right || o.box[3] < top || o.box[1] > bottom) continue;
      draw(o);
    }
    // Characters go on top, then anything standing in front of them is redrawn inside their box.
    const sorted = [...actors].sort((a, b) => a.x + a.y - (b.x + b.y));
    for (const c of sorted) {
      const p = grid.project(c.x, c.y, c.z ?? 0), px = Math.round(p.x), py = Math.round(p.y);
      const x0 = px - 26, y0 = py - 54, x1 = px + 26, y1 = py + 6;
      if (x1 < left || x0 > right || y1 < top || y0 > bottom) continue;
      c.draw(g, px, py);
      let clipped = false;
      for (const o of this.objects) {
        if (o.box[2] < x0 || o.box[0] > x1 || o.box[3] < y0 || o.box[1] > y1 || !isInFront(o, c.x, c.y)) continue;
        if (c.z && c.x >= o.x && c.x <= o.x + o.fw && c.y >= o.y && c.y <= o.y + o.fh) continue;
        if (!clipped) { g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); clipped = true; }
        draw(o);
      }
      if (clipped) g.restore();
    }
    overlay?.(g);
  }
}

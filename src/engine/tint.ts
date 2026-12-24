/**
 * Recolours the red parts of a sprite (uniform cloth, flag) to the player's chosen colour, keeping
 * each pixel's shading. Skin, wood and metal are left alone: only strong reds are touched.
 */
function toHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function toRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

export function tintReds(image: CanvasImageSource, sx: number, sy: number, w: number, h: number, hex: string, stamp?: (g: CanvasRenderingContext2D) => void): Promise<HTMLImageElement> {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, sx, sy, w, h, 0, 0, w, h);
  const n = parseInt(hex.slice(1), 16), [th, ts, tl] = toHsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
  const data = g.getImageData(0, 0, w, h), d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const [ph, ps, pl] = toHsl(d[i], d[i + 1], d[i + 2]);
    if (ps < 0.45 || (ph > 16 && ph < 345)) continue;
    // Keep the pixel's light-and-shade relative to the base red (lightness 0.44), on the new hue.
    const [r, gr, b] = toRgb(th, Math.min(1, ts * (ps / 0.63)), Math.max(0.06, Math.min(0.94, tl + (pl - 0.44) * 0.9)));
    d[i] = r; d[i + 1] = gr; d[i + 2] = b;
  }
  g.putImageData(data, 0, 0);
  stamp?.(g);
  return new Promise((resolve, reject) => {
    const out = new Image();
    out.onload = () => resolve(out); out.onerror = () => reject(new Error('Không tô lại được màu'));
    out.src = canvas.toDataURL('image/png');
  });
}

/** Dark ink on a pale cloth, pale ink on a dark one. */
export function inkFor(hex: string): string {
  const n = parseInt(hex.slice(1), 16), light = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return light > 0.6 ? '#1a1420' : '#fff1b0';
}

/** Paints a 9×9 emblem map with its top-left at (x, y), over a one-pixel rim so it reads on any cloth. */
export function stampEmblem(g: CanvasRenderingContext2D, map: string, x: number, y: number, ink: string): void {
  const rows = map.split('|'), rim = ink === '#1a1420' ? '#fff1b0' : '#1a1420';
  const on = (cx: number, cy: number) => rows[cy]?.[cx] === '#';
  g.fillStyle = rim;
  for (let cy = -1; cy <= 9; cy++) for (let cx = -1; cx <= 9; cx++) if (!on(cx, cy) && (on(cx + 1, cy) || on(cx - 1, cy) || on(cx, cy + 1) || on(cx, cy - 1))) g.fillRect(x + cx, y + cy, 1, 1);
  g.fillStyle = ink;
  for (let cy = 0; cy < 9; cy++) for (let cx = 0; cx < 9; cx++) if (on(cx, cy)) g.fillRect(x + cx, y + cy, 1, 1);
}

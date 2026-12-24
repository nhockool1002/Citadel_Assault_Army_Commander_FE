/** The game's 75-colour sunset palette. Every pixel on screen should come from here. */
export const PALETTE_HEX = (
  '1a1420 2a1c2c 3b2a3a 4a3f4f 645866 86767a a8958c c9b39c e6d2b0 3a3040 52434c 6e5a58 8c7466 ad9278 ' +
  '3d2a26 5a3d2c 7a5433 9c6f3e be8f52 d9b06e e3c078 8a6a5a b98f6e dbb487 f0d3a0 fbeac2 ' +
  '24333a 34493a 4a6238 66793a 8a9340 b3ac55 5c4636 7d5f42 9f7d55 bf9c6c ' +
  '1f3450 2c4f6b 2f6f86 3f7384 5f9a9a f0a868 ffb070 ffd08a ' +
  '5c1a22 8c2426 b8352a dc5a34 f08a2c f7b23e ffd96a ffe08a fff1b0 ' +
  'a8566a d68494 f2b8bc 3f6b3a 5f8f3f 8fb552 1f2740 2f3f66 4a6494 7f9cc4 4a2f5a 7a4f86 ' +
  '8c5a48 c98a66 eab98c d9d6cc f4efe2 3f7a70 7fb8a4 c9a03a 6e0f14 9c1616'
).split(' ');

export type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.replace('#', ''), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

const PALETTE_RGB: Rgb[] = PALETTE_HEX.map(hexToRgb);

/** 15-bit RGB → nearest palette colour, packed as little-endian ABGR for Uint32 image buffers. */
export function makePaletteLut(grade?: (rgb: Rgb) => Rgb): Uint32Array {
  const lut = new Uint32Array(32768);
  for (let i = 0; i < 32768; i++) {
    let rgb: Rgb = [((i >> 10) & 31) * 8 + 4, ((i >> 5) & 31) * 8 + 4, (i & 31) * 8 + 4];
    if (grade) rgb = grade(rgb);
    let best = 0, bestD = Infinity;
    for (let j = 0; j < PALETTE_RGB.length; j++) {
      const p = PALETTE_RGB[j], dr = rgb[0] - p[0], dg = rgb[1] - p[1], db = rgb[2] - p[2];
      const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
      if (d < bestD) { bestD = d; best = j; }
    }
    const p = PALETTE_RGB[best];
    lut[i] = ((255 << 24) | (p[2] << 16) | (p[1] << 8) | p[0]) >>> 0;
  }
  return lut;
}

/** Warm light, purple shadow: the grade used when baking daylight art into the sunset look. */
export const sunsetGrade = ([r, g, b]: Rgb): Rgb => {
  const l = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
  return [r * 1.07 + (1 - l) * 8, g + (1 - l) * 2, b * 0.84 + (1 - l) * 26];
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * Snap a canvas to the palette in place. Pixels under ~47% alpha become transparent, the rest opaque.
 * `dither` (0–16) adds an ordered pattern; pass the canvas's world offset so patterns line up across sprites.
 */
export function quantize(
  ctx: CanvasRenderingContext2D, w: number, h: number, lut: Uint32Array, offsetX = 0, offsetY = 0, dither = 0,
): void {
  const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
  for (let y0 = 0; y0 < h; y0 += 512) {
    const rows = Math.min(512, h - y0);
    const image = ctx.getImageData(0, y0, w, rows), d = image.data, out = new Uint32Array(d.buffer);
    for (let y = 0, i = 0; y < rows; y++) {
      const by = ((y + y0 + offsetY) & 3) * 4;
      for (let x = 0; x < w; x++, i++) {
        const k = i * 4;
        if (d[k + 3] < 120) { out[i] = 0; continue; }
        let r = d[k], g = d[k + 1], b = d[k + 2];
        if (dither) {
          const t = ((BAYER[by + ((x + offsetX) & 3)] - 7.5) * dither) / 7.5;
          r = clamp(r + t); g = clamp(g + t); b = clamp(b + t);
        }
        out[i] = lut[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)];
      }
    }
    ctx.putImageData(image, 0, y0);
  }
}

import type { Assets } from '../engine/assets';

/**
 * Makes the townsfolk look different from one another without a painted sprite for each:
 *  - an outfit is one of the painted costumes with its cloth re-dyed (costume × robe colour × trouser colour);
 *  - a hairstyle is a shape × hair colour × ornament × ornament colour, drawn over the head.
 * Any outfit can go with any hairstyle, so two citizens are very unlikely to match.
 */
const ROBES: Array<[string, string]> = [['#4a6494', '#2f3f66'], ['#f4efe2', '#d9d6cc'], ['#3f7a70', '#24333a'], ['#7a4f86', '#4a2f5a'], ['#d68494', '#a8566a'], ['#7fb8a4', '#3f7a70'], ['#ffd96a', '#f7b23e'],
  ['#9c6f3e', '#7a5433'], ['#66793a', '#4a6238'], ['#86767a', '#645866'], ['#b8352a', '#8c2426'], ['#f08a2c', '#be8f52'], ['#8fb552', '#66793a'], ['#a8958c', '#86767a'], ['#c9a03a', '#9c6f3e'], ['#5f8fb4', '#3f6488'],
  ['#e3c078', '#be8f52'], ['#64586a', '#4a3f4f'], ['#dc5a34', '#b8352a'], ['#9fc6d4', '#6f9aac'], ['#b48ab8', '#7a4f86'], ['#3f6444', '#2c4636']];
const TROUSERS: Array<[string, string]> = [['#5a3d2c', '#3d2a26'], ['#2f3f66', '#1f2740'], ['#645866', '#4a3f4f'], ['#7a5433', '#5a3d2c'], ['#4a6238', '#34493a'], ['#86767a', '#645866']];
const HAIR: Array<[string, string]> = [['#1a1420', '#3b2a3a'], ['#3d2a26', '#5a3d2c'], ['#5a3d2c', '#7a5433'], ['#86767a', '#a8958c'], ['#d9d6cc', '#f4efe2']];
const ORNAMENT = ['#dc5a34', '#ffd96a', '#7fb8a4', '#f2b8bc'];
const SHAPES = 10, ORNAMENTS = 5;
/** Costumes townsfolk wear (the soldier and bandit costumes are not theirs). */
const civilian = (chars: Assets['chars']): number => Math.min(...['guard', 'enemy'].flatMap((k) => chars.index[k] ?? [Infinity]));
export const outfitCount = (chars: Assets['chars']): number => civilian(chars) * ROBES.length * TROUSERS.length;
export const hairCount = (): number => SHAPES * HAIR.length * ORNAMENTS * ORNAMENT.length;

export interface Look {
  /** The re-dyed costume sheet (null if it could not be made: the painted one is used). */
  sheet: HTMLCanvasElement | null;
  /** Head position in a frame, from the feet: centre x, top of the hair, bottom of the face. */
  head: { cx: number; top: number; chin: number };
  hair: [string, string]; shape: number; ornament: number; ornamentColour: string;
  /** Wears a hat or is shaven: only hair that hangs below shows. */
  covered: boolean; bald: boolean;
}

const sheets = new Map<string, { canvas: HTMLCanvasElement | null; head: Look['head'] }>();
const looks = new WeakMap<object, { key: string; look: Look }>();
/** Each sheet costs memory, so past this many the townsfolk start sharing cloth (their hair still differs). */
const MAX_SHEETS = 40;
const rgb = (hex: string): number => parseInt(hex.slice(1), 16);

function dye(chars: Assets['chars'], variant: number, robe: [string, string], trousers: [string, string], hair: [string, string]): { canvas: HTMLCanvasElement | null; head: Look['head'] } {
  const { block, cols, cell, footY } = chars, was = chars.palettes[variant], head = { cx: 0, top: -30, chin: -20 };
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = block;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g || !was) return { canvas: null, head };
  g.drawImage(chars.image, (variant % cols) * block, Math.floor(variant / cols) * block, block, block, 0, 0, block, block);
  const image = g.getImageData(0, 0, block, block), d = image.data;
  // Where the head is: the skin of the face in the first frame, facing the camera.
  let x0 = cell, x1 = 0, y0 = cell, y1 = 0;
  for (let y = 0; y < cell * 0.6; y++) for (let x = 0; x < cell; x++) { const i = (y * block + x) * 4; if (d[i + 3] && ((d[i] === 0xea && d[i + 1] === 0xb9) || (d[i] === 0xc9 && d[i + 1] === 0x8a))) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  if (x1 >= x0) { head.cx = Math.round((x0 + x1) / 2 - cell / 2); head.top = y0 - 4 - footY; head.chin = y1 - footY; }
  const swap = new Map<number, number>([[rgb(was.c1), rgb(robe[0])], [rgb(was.c1d), rgb(robe[1])], [rgb(was.hair), rgb(hair[0])], [rgb(was.hairl), rgb(hair[1])]]);
  // Trousers only where they are not the same dye as something else on the costume.
  if (!swap.has(rgb(was.c2))) swap.set(rgb(was.c2), rgb(trousers[0]));
  if (!swap.has(rgb(was.c2d))) swap.set(rgb(was.c2d), rgb(trousers[1]));
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const to = swap.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    if (to !== undefined) { d[i] = to >> 16; d[i + 1] = (to >> 8) & 255; d[i + 2] = to & 255; }
  }
  g.putImageData(image, 0, 0);
  return { canvas, head };
}

/** The look of one citizen, worked out once from their outfit and hair numbers. */
export function lookOf(chars: Assets['chars'], c: { kind: string; variant: number; outfit: number; hair: number }): Look {
  const key = `${c.variant}:${c.outfit}:${c.hair}`, known = looks.get(c);
  if (known?.key === key) return known.look;
  const elder = c.kind === 'elder', robe = ROBES[c.outfit % ROBES.length], trousers = TROUSERS[Math.floor(c.outfit / ROBES.length) % TROUSERS.length];
  // Grey and white are for the old; the young have black through brown.
  const hair = HAIR[elder ? 3 + (Math.floor(c.hair / SHAPES) % 2) : Math.floor(c.hair / SHAPES) % 3];
  let sheetKey = `${c.variant}|${robe[0]}|${trousers[0]}|${hair[0]}`, sheet = sheets.get(sheetKey);
  if (!sheet && sheets.size >= MAX_SHEETS) { // share with someone in the same costume and hair colour, or failing that the same costume
    const same = [...sheets.keys()].filter((k) => k.startsWith(`${c.variant}|`)), fit = same.filter((k) => k.endsWith(`|${hair[0]}`)), from = fit.length ? fit : same;
    if (from.length) { sheetKey = from[c.outfit % from.length]; sheet = sheets.get(sheetKey); }
  }
  if (!sheet) { sheet = dye(chars, c.variant, robe, trousers, hair); sheets.set(sheetKey, sheet); }
  const worn = sheetKey.split('|')[3], shown = HAIR.find((h) => h[0] === worn) ?? hair;
  const look: Look = {
    sheet: sheet.canvas, head: sheet.head, hair: shown, shape: c.hair % SHAPES, ornament: Math.floor(c.hair / (SHAPES * HAIR.length)) % ORNAMENTS,
    ornamentColour: ORNAMENT[Math.floor(c.hair / (SHAPES * HAIR.length * ORNAMENTS)) % ORNAMENT.length],
    covered: c.kind === 'peasant' || c.kind === 'porter' || c.kind === 'merchant' || c.kind === 'scholar', bald: c.kind === 'monk',
  };
  looks.set(c, { key, look });
  return look;
}

/** Buns, knots, braids and ornaments, drawn over the head of a character whose feet are at (px, py). */
export function drawHair(g: CanvasRenderingContext2D, px: number, py: number, look: Look, dir: number): void {
  if (look.bald) return;
  const { cx, top, chin } = look.head, [dark, light] = look.hair, side = dir >= 5 ? -1 : 1, back = dir >= 3 && dir <= 5, front = dir === 0 || dir === 1 || dir === 7;
  const rect = (x: number, y: number, w: number, h: number, colour: string) => { g.fillStyle = colour; g.fillRect(px + cx + (side < 0 ? -x - w + 1 : x), py + top + y, w, h); };
  const knot = (x: number, y: number, w: number, h: number) => { rect(x - 1, y - 1, w + 2, h + 1, '#261a28'); rect(x, y, w, h, dark); rect(x, y, Math.max(1, w - 2), 1, light); };
  if (!look.covered) {
    switch (look.shape) { // what sits on top
      case 1: knot(-1, -3, 3, 3); break;
      case 2: knot(-1, -6, 3, 6); rect(-1, -2, 3, 1, look.ornamentColour); break;
      case 3: knot(-6, -2, 3, 3); knot(4, -2, 3, 3); break;
      case 4: knot(3, -3, 4, 4); break;
      case 5: knot(-4, -2, 9, 2); knot(-2, -4, 5, 2); break;
      case 6: knot(-2, -6, 5, 1); knot(-2, -5, 1, 4); knot(2, -5, 1, 4); break;
      case 7: knot(-5, -1, 11, 1); break;
      case 8: knot(-4, -5, 2, 5); knot(3, -5, 2, 5); break;
      case 9: knot(0, -3, 1, 3); knot(-3, -2, 1, 2); knot(3, -2, 1, 2); break;
    }
    switch (look.ornament) {
      case 1: rect(3, 0, 2, 2, look.ornamentColour); rect(5, 1, 1, 3, look.ornamentColour); break; // ribbon
      case 2: rect(-4, -1, 8, 1, look.ornamentColour); rect(4, -2, 1, 1, '#f4efe2'); break; // hairpin
      case 3: if (!back) { rect(-5, 1, 2, 2, look.ornamentColour); rect(-4, 1, 1, 1, '#ffd96a'); } break; // flower
      case 4: if (!back) rect(-5, 3, 11, 1, look.ornamentColour); break; // headband
    }
  }
  // What hangs down: nothing, a braid, a tail, or loose hair to the shoulders.
  const hang = (look.shape * 7 + look.ornament) % 4, drop = chin - top;
  if (!hang) return;
  const at = back && dir === 4 ? 0 : front && dir === 0 ? 4 : -4;
  if (hang === 1) { for (let i = 0; i < 11; i++) rect(at + (i % 4 < 2 ? 0 : 1), drop - 3 + i, 1, 1, i % 4 === 3 ? light : dark); rect(at, drop + 8, 2, 1, look.ornamentColour); }
  else if (hang === 2) { if (!front || dir !== 0) { rect(at - 1, drop - 4, 2, 7, dark); rect(at - 1, drop - 4, 1, 7, light); } }
  else if (dir === 0) { rect(-6, 4, 2, drop + 1, dark); rect(5, 4, 2, drop + 1, dark); }
  else if (back) { rect(-4, drop - 4, 9, 7, dark); rect(-4, drop + 3, 9, 1, '#261a28'); rect(-2, drop - 3, 1, 5, light); }
  else rect(-6, 4, 3, drop + 2, dark);
}

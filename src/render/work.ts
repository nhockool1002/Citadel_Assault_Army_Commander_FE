/** What the drawing needs to know about one of the townsfolk. */
export interface Citizen { id: number; kind: string; variant: number; outfit: number; hair: number; job: string; task: string; carry: boolean; dir: number; moving: boolean; phase: number }

const WOOD = '#7a5433', WOOD_DARK = '#5a3d2c', IRON = '#a8958c', IRON_LIGHT = '#d9d6cc', STRAW = '#d6b060', LEAF = '#5f6f38', STONE = '#8f8590', INK = '#261a28';

/**
 * What shows a citizen is working: the tool swinging at the workplace, and the load carried to the store.
 * Drawn over the character, whose feet are at (px, py); hands are about 22 px up.
 */
export function drawWork(g: CanvasRenderingContext2D, px: number, py: number, c: Citizen): void {
  if (c.job === 'idle' || (c.task !== 'working' && !c.carry)) return;
  const side = c.dir >= 5 || c.dir === 4 ? -1 : 1, down = Math.floor(c.phase) & 1;
  const rect = (x: number, y: number, w: number, h: number, colour: string) => { g.fillStyle = colour; g.fillRect(px + (side < 0 ? -x - w + 1 : x), py + y, w, h); };
  const line = (x0: number, y0: number, x1: number, y1: number, colour: string) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) rect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1, colour); };

  if (c.carry) { // the produce, on the way to the storehouse
    if (c.job === 'lumberjack') { rect(-8, -35, 17, 4, WOOD); rect(-8, -35, 17, 1, '#be8f52'); rect(-9, -35, 1, 4, INK); rect(9, -35, 1, 4, INK); rect(8, -34, 1, 2, '#be8f52'); }
    else if (c.job === 'mason') { rect(3, -27, 8, 7, STONE); rect(3, -27, 8, 1, IRON_LIGHT); rect(3, -20, 8, 1, INK); rect(6, -24, 2, 1, '#64586a'); }
    else if (c.job === 'farmer') { rect(3, -25, 9, 6, STRAW); rect(3, -22, 9, 1, '#a88442'); rect(4, -27, 7, 2, LEAF); rect(6, -28, 2, 1, '#dc5a34'); rect(3, -19, 9, 1, INK); }
    else if (c.job === 'fisher') { line(-6, -34, 9, -30, WOOD_DARK); for (const x of [4, 8]) { rect(x, -29, 2, 6, '#8fa8b4'); rect(x, -29, 1, 6, IRON_LIGHT); rect(x, -23, 2, 2, '#64788a'); } }
    else { line(-7, -33, 8, -31, WOOD_DARK); rect(5, -30, 5, 7, '#9a6a44'); rect(5, -30, 5, 1, '#be8f52'); rect(6, -23, 1, 3, '#9a6a44'); rect(8, -23, 1, 3, '#9a6a44'); } // game slung from a pole
    return;
  }
  switch (c.job) {
    case 'lumberjack': case 'mason': { // axe or pick: up, then down
      const pick = c.job === 'mason';
      if (!down) { line(5, -22, 8, -37, WOOD); rect(pick ? 4 : 7, -39, pick ? 9 : 5, pick ? 2 : 4, IRON); rect(pick ? 4 : 7, -39, pick ? 9 : 5, 1, IRON_LIGHT); }
      else { line(5, -21, 15, -14, WOOD); rect(14, pick ? -17 : -16, pick ? 2 : 4, pick ? 8 : 5, IRON); rect(17, -11, 1, 1, pick ? '#ffd96a' : '#be8f52'); rect(19, -15, 1, 1, pick ? IRON_LIGHT : '#be8f52'); rect(13, -9, 1, 1, pick ? STONE : WOOD); }
      break;
    }
    case 'farmer': // hoe: lifted, then into the soil
      if (!down) { line(4, -21, 12, -34, WOOD); rect(11, -36, 5, 2, IRON); }
      else { line(4, -21, 13, -4, WOOD); rect(11, -4, 5, 2, IRON); rect(15, -6, 1, 1, WOOD_DARK); rect(10, -2, 1, 1, WOOD_DARK); }
      break;
    case 'fisher': { // rod out over the water, float bobbing
      line(4, -21, 19, -38, WOOD_DARK); line(19, -38, 19, -6 + down, 'rgba(244,239,226,.75)'); rect(18, -5 + down, 3, 2, '#dc5a34'); rect(18, -6 + down, 3, 1, '#f4efe2');
      if (down) { rect(15, -3, 2, 1, 'rgba(244,239,226,.6)'); rect(22, -3, 2, 1, 'rgba(244,239,226,.6)'); }
      break;
    }
    case 'hunter': // bow drawn, arrow loosed every other beat
      rect(9, -33, 1, 15, WOOD); rect(8, -35, 1, 2, WOOD); rect(8, -18, 1, 2, WOOD); rect(down ? 7 : 5, -34, 1, 16, IRON_LIGHT);
      if (!down) { rect(3, -26, 9, 1, WOOD_DARK); rect(12, -27, 2, 3, IRON); }
      break;
  }
}

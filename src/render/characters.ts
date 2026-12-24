import type { Assets } from '../engine/assets';

export interface CharPose {
  variant: number;
  /** 0–7: S, SE, E, NE, N, NW, W, SW. */
  dir: number;
  moving: boolean;
  phase: number;
  /** 0–1: toppling over (1 = lying on the ground). */
  fall?: number;
  /** Optional soldier gear, drawn as pixel overlays. */
  gear?: { spear?: boolean; shield?: boolean; bow?: boolean; plume?: string };
}

/**
 * Draws one character from the atlas with its feet at (px, py).
 * Atlas layout: one 384×384 block per costume variant; rows are directions, columns are walk frames.
 */
export function drawCharacter(g: CanvasRenderingContext2D, chars: Assets['chars'], px: number, py: number, pose: CharPose): void {
  const { cell, footY, block, cols, image } = chars;
  const ox = (pose.variant % cols) * block, oy = Math.floor(pose.variant / cols) * block;
  const frame = pose.moving ? Math.floor((pose.phase * 8) / (2 * Math.PI)) & 7 : 0;
  const side = pose.dir >= 5 ? -1 : 1, back = pose.dir >= 3 && pose.dir <= 5, gear = pose.gear;
  const rect = (x: number, y: number, w: number, h: number, colour: string) => { g.fillStyle = colour; g.fillRect(px + x, py + y, w, h); };
  if (pose.fall) {
    g.save(); g.translate(px, py - 2 * pose.fall); g.rotate((pose.fall * Math.PI) / 2 * side);
    g.drawImage(image, ox + frame * cell, oy + pose.dir * cell, cell, cell, -cell / 2, -footY, cell, cell);
    g.restore();
    return;
  }
  rect(-8, -1, 17, 3, 'rgba(26,20,32,.4)'); rect(-5, -2, 11, 5, 'rgba(26,20,32,.4)');
  const spear = () => { rect(side * 9, -46, 1, 44, '#3d2a26'); rect(side * 9 - 1, -50, 3, 4, '#d9d6cc'); rect(side * 9, -52, 1, 2, '#f4efe2'); rect(side * 9 - 1, -45, 3, 2, gear?.plume ?? '#dc5a34'); };
  const shield = (colour: string) => { rect(-side * 12, -26, 7, 9, colour); rect(-side * 12 + 1, -27, 5, 11, colour); rect(-side * 12 + 2, -23, 3, 3, '#c9a03a'); };
  if (gear?.spear && back) spear();
  if (gear?.shield && back) shield('#2f3f66');
  g.drawImage(image, ox + frame * cell, oy + pose.dir * cell, cell, cell, px - cell / 2, py - footY, cell, cell);
  if (gear?.spear && !back) spear();
  if (gear?.shield && !back) shield('#4a6494');
  if (gear?.bow) { const bx = side * 10; rect(bx, -31, 1, 13, '#7a5433'); rect(bx - side, -33, 1, 2, '#7a5433'); rect(bx - side, -18, 1, 2, '#7a5433'); rect(bx - 2 * side, -32, 1, 14, '#d9d6cc'); }
}
